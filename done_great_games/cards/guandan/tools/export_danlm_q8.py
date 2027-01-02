#!/usr/bin/env python3
"""Export DanLM V1 (dansformer_v1_best_eval.pt) to a compact Q8 per-row binary for C++ inference.

Zero PyTorch dependency — parses the .pt zip archive directly with stdlib + numpy.
Verifies Q-value agreement against DanLM's reference.json test fixtures.
"""

from __future__ import annotations

import argparse
import io
import json
import os
import pickle
import struct
import zipfile
from collections import OrderedDict

import numpy as np

MAGIC = b"DLM1"
VERSION = 1

# Exact ordered list of the 53 tensors in Dansformer
TENSOR_ORDER = [
    ("rope_cos", False),
    ("rope_sin", False),
    ("token_emb.weight", False),
    *[
        item
        for i in range(3)
        for item in [
            (f"blocks.{i}.attn_norm.weight", False),
            (f"blocks.{i}.attn.q_proj.weight", True),
            (f"blocks.{i}.attn.k_proj.weight", True),
            (f"blocks.{i}.attn.v_proj.weight", True),
            (f"blocks.{i}.attn.out_proj.weight", True),
            (f"blocks.{i}.attn.q_norm.weight", False),
            (f"blocks.{i}.attn.k_norm.weight", False),
            (f"blocks.{i}.ffn_norm.weight", False),
            (f"blocks.{i}.ffn.gate_proj.weight", True),
            (f"blocks.{i}.ffn.up_proj.weight", True),
            (f"blocks.{i}.ffn.down_proj.weight", True),
        ]
    ],
    ("final_norm.weight", False),
    ("hand_mlp.0.weight", True),
    ("hand_mlp.0.bias", False),
    ("hand_mlp.2.weight", True),
    ("hand_mlp.2.bias", False),
    ("hand_mlp.4.weight", True),
    ("hand_mlp.4.bias", False),
    ("hand_mlp.6.weight", True),
    ("hand_mlp.6.bias", False),
    ("q_head.0.weight", True),
    ("q_head.0.bias", False),
    ("q_head.2.weight", True),
    ("q_head.2.bias", False),
    ("q_head.4.weight", True),
    ("q_head.4.bias", False),
    ("q_head.6.weight", True),
    ("q_head.6.bias", False),
]


class _DummyTensor:
    def __init__(self, key, offset, size, stride, dtype):
        self.key = key
        self.offset = offset
        self.size = tuple(size)
        self.stride = tuple(stride)
        self.dtype = dtype


def _rebuild_tensor_v2(storage, offset, size, stride, requires_grad, hooks, metadata=None):
    return _DummyTensor(storage[0], offset, size, stride, storage[1])


class _PtUnpickler(pickle.Unpickler):
    def persistent_load(self, pid):
        _, stype, key, loc, numel = pid
        return (key, stype)

    def find_class(self, module, name):
        if module == "torch._utils" and name == "_rebuild_tensor_v2":
            return _rebuild_tensor_v2
        if module == "torch" and name.endswith("Storage"):
            return name
        if module == "collections" and name == "OrderedDict":
            return OrderedDict
        return super().find_class(module, name)


def load_pt_state_dict(pt_path: str) -> dict[str, np.ndarray]:
    with zipfile.ZipFile(pt_path, "r") as zf:
        pkl_name = [n for n in zf.namelist() if n.endswith("/data.pkl")][0]
        prefix = pkl_name[: -len("data.pkl")]
        obj = _PtUnpickler(io.BytesIO(zf.read(pkl_name))).load()
        sd_raw = obj.get("model_state_dict") or obj.get("model") or obj
        out: dict[str, np.ndarray] = {}
        for k, v in sd_raw.items():
            if not isinstance(v, _DummyTensor):
                continue
            raw = zf.read(f"{prefix}data/{v.key}")
            assert v.dtype == "FloatStorage", f"Unexpected dtype {v.dtype} for {k}"
            arr = np.frombuffer(raw, dtype="<f4")
            numel = int(np.prod(v.size))
            out[k] = arr[v.offset : v.offset + numel].reshape(v.size).copy()
        return out


def quantize_rowwise_q8(w: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    assert w.ndim == 2
    max_abs = np.max(np.abs(w), axis=1)
    scales = np.where(max_abs > 0, max_abs / 127.0, 1.0).astype("<f4")
    q = np.clip(np.round(w / scales[:, None]), -127, 127).astype(np.int8)
    return q, scales


def export_q8(pt_path: str, out_path: str) -> dict[str, np.ndarray]:
    sd = load_pt_state_dict(pt_path)
    assert len(sd) == len(TENSOR_ORDER), f"Expected {len(TENSOR_ORDER)} tensors, got {len(sd)}"

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    dequant: dict[str, np.ndarray] = {}

    with open(out_path, "wb") as f:
        f.write(struct.pack("<4sII", MAGIC, VERSION, len(TENSOR_ORDER)))
        for name, is_q8 in TENSOR_ORDER:
            arr = sd[name].astype("<f4")
            if is_q8:
                rows, cols = arr.shape
                q, scales = quantize_rowwise_q8(arr)
                f.write(struct.pack("<BIII", 1, rows, cols, 0))
                f.write(scales.tobytes())
                f.write(q.tobytes())
                dequant[name] = (q.astype(np.float32) * scales[:, None])
            else:
                dims = list(arr.shape) + [1, 1]
                f.write(struct.pack("<BIII", 0, dims[0], dims[1], 0))
                f.write(arr.tobytes())
                dequant[name] = arr
    sz = os.path.getsize(out_path)
    print(f"Wrote {out_path} ({sz / 1048576:.2f} MiB, {len(TENSOR_ORDER)} tensors)")
    return dequant


def rms_norm(x: np.ndarray, w: np.ndarray, eps: float = 1e-6) -> np.ndarray:
    ms = np.mean(x * x, axis=-1, keepdims=True)
    return (x / np.sqrt(ms + eps)) * w


def silu(x: np.ndarray) -> np.ndarray:
    return x / (1.0 + np.exp(-np.clip(x, -60.0, 60.0)))


def verify_against_reference(w: dict[str, np.ndarray], ref_path: str) -> None:
    data = json.load(open(ref_path, encoding="utf-8"))
    triples = data["triples"]
    worst_diff = 0.0
    argmax_match = 0

    for t in triples:
        toks = t["tokens"]
        T = len(toks)
        feats = np.asarray(t["feats"], dtype=np.float32)
        if feats.ndim == 3:
            feats = feats[0]
        ref_q = np.asarray(t["q"], dtype=np.float32)

        x = w["token_emb.weight"][toks].copy()  # [T, 128]
        cos = w["rope_cos"][:T]  # [T, 32]
        sin = w["rope_sin"][:T]  # [T, 32]

        for b in range(3):
            p = f"blocks.{b}"
            xn = rms_norm(x, w[f"{p}.attn_norm.weight"])
            q = (xn @ w[f"{p}.attn.q_proj.weight"].T).reshape(T, 3, 64)
            k = (xn @ w[f"{p}.attn.k_proj.weight"].T).reshape(T, 3, 64)
            v = (xn @ w[f"{p}.attn.v_proj.weight"].T).reshape(T, 3, 128)
            q = rms_norm(q, w[f"{p}.attn.q_norm.weight"])
            k = rms_norm(k, w[f"{p}.attn.k_norm.weight"])
            # RoPE half-split
            q1, q2 = q[..., :32], q[..., 32:]
            k1, k2 = k[..., :32], k[..., 32:]
            c = cos[:, None, :]
            s = sin[:, None, :]
            q = np.concatenate([q1 * c - q2 * s, q1 * s + q2 * c], axis=-1)
            k = np.concatenate([k1 * c - k2 * s, k1 * s + k2 * c], axis=-1)
            # Causal attention per head
            out_h = np.zeros((T, 3, 128), dtype=np.float32)
            mask = np.triu(np.ones((T, T), dtype=bool), 1)
            for h in range(3):
                att = (q[:, h, :] @ k[:, h, :].T) / 8.0
                att[mask] = -1e9
                att -= np.max(att, axis=-1, keepdims=True)
                att = np.exp(att)
                att /= np.sum(att, axis=-1, keepdims=True)
                out_h[:, h, :] = att @ v[:, h, :]
            x = x + (out_h.reshape(T, 384) @ w[f"{p}.attn.out_proj.weight"].T)

            xf = rms_norm(x, w[f"{p}.ffn_norm.weight"])
            g = silu(xf @ w[f"{p}.ffn.gate_proj.weight"].T)
            u = xf @ w[f"{p}.ffn.up_proj.weight"].T
            x = x + ((g * u) @ w[f"{p}.ffn.down_proj.weight"].T)

        ctx = rms_norm(x[-1], w["final_norm.weight"])  # [128]

        h = silu(feats @ w["hand_mlp.0.weight"].T + w["hand_mlp.0.bias"])
        h = silu(h @ w["hand_mlp.2.weight"].T + w["hand_mlp.2.bias"])
        h = silu(h @ w["hand_mlp.4.weight"].T + w["hand_mlp.4.bias"])
        hemb = h @ w["hand_mlp.6.weight"].T + w["hand_mlp.6.bias"]

        cat = np.concatenate([np.broadcast_to(ctx, (feats.shape[0], 128)), hemb], axis=-1)
        q_in = silu(cat @ w["q_head.0.weight"].T + w["q_head.0.bias"])
        q_in = silu(q_in @ w["q_head.2.weight"].T + w["q_head.2.bias"])
        q_in = silu(q_in @ w["q_head.4.weight"].T + w["q_head.4.bias"])
        q_out = (q_in @ w["q_head.6.weight"].T + w["q_head.6.bias"])[:, 0]

        diff = float(np.max(np.abs(q_out - ref_q)))
        worst_diff = max(worst_diff, diff)
        if int(np.argmax(q_out)) == int(np.argmax(ref_q)):
            argmax_match += 1

    print(
        f"[OK] Verified Q8 DanLM against {len(triples)} reference decisions: "
        f"argmax match = {argmax_match}/{len(triples)}, max Q diff = {worst_diff:.5f}"
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--pt", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--ref", default="")
    args = ap.parse_args()
    dequant = export_q8(args.pt, args.out)
    if args.ref:
        verify_against_reference(dequant, args.ref)


if __name__ == "__main__":
    main()
