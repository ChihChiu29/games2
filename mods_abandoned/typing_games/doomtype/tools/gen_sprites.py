#!/usr/bin/env python3
"""Generate DoomType pixel-art sprites via local ComfyUI server (192.168.1.245:8188)."""
import json
import os
import time
import urllib.request
import urllib.parse
from collections import deque
import numpy as np
from PIL import Image

COMFY_URL = "http://192.168.1.245:8188"
CKPT = r"pony_new\waiIllustriousSDXL_v160.safetensors"
OUT_DIR = "/home/chih/Workspace/git/games2/typing_games/doomtype/web/assets/sprites"
PREVIEW_PATH = "/home/chih/.gemini/antigravity-cli/brain/a082637b-0a8d-4656-bfd6-b1fafa47437b/scratch/doomtype_sprites_preview.png"

SPRITES = [
    ("slayer", 36, 201,
     "solo, single character, armored green space marine soldier with orange visor helmet holding a shotgun, standing heroic pose, full body, centered, bold outlines, simple background, pure white background"),
    ("imp", 32, 202,
     "solo, single monster, spiky brown horned hell demon imp with glowing red eyes and sharp claws, full body, centered, bold outlines, simple background, pure white background"),
    ("pinky", 34, 203,
     "solo, single monster, muscular pink horned bull demon beast monster, full body, centered, bold outlines, simple background, pure white background"),
    ("shield_trooper", 34, 204,
     "solo, single character, futuristic dark armored soldier holding a glowing cyan blue energy shield and laser rifle, full body, centered, bold outlines, simple background, pure white background"),
    ("cacodemon", 36, 205,
     "solo, single monster, floating round bright red horned spherical demon with one giant glowing green eye and wide toothed mouth, centered, bold outlines, simple background, pure white background"),
    ("revenant", 36, 206,
     "solo, single monster, tall armored skeleton cyborg demon with twin shoulder rocket launchers, full body, centered, bold outlines, simple background, pure white background"),
    ("mancubus", 40, 207,
     "solo, single monster, huge bulky fat armored cyborg demon ogre with twin heavy flamethrower arm cannons, full body, centered, bold outlines, simple background, pure white background"),
    ("shambler", 44, 208,
     "solo, single monster, massive hulking white furry yeti monster with huge claws crackling with blue lightning, full body, centered, bold outlines, simple background, pure white background"),
    ("cyberdemon", 48, 209,
     "solo, single monster, towering red horned cybernetic demon boss with robotic metal leg and giant arm rocket launcher, full body, centered, bold outlines, simple background, pure white background"),
    ("medkit", 24, 210,
     "single object, classic white metal first aid box with a bold bright red cross symbol in the center, centered, bold outlines, simple background, pure white background")
]

NEG = "sprite sheet, multiple views, multiple characters, 2girls, 2boys, grid, collage, panels, ui, hud, health bar, menu, frame, border, text, watermark, signature, shadow, drop shadow, floor, ground, scenery, dark background, grey background"


def post_json(path, payload):
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"{COMFY_URL}{path}",
        data=data,
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def get_json(path):
    with urllib.request.urlopen(f"{COMFY_URL}{path}", timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def make_workflow(prompt, seed):
    return {
        "3": {
            "class_type": "KSampler",
            "inputs": {
                "cfg": 6.5,
                "denoise": 1.0,
                "latent_image": ["5", 0],
                "model": ["4", 0],
                "negative": ["7", 0],
                "positive": ["6", 0],
                "sampler_name": "euler_ancestral",
                "scheduler": "normal",
                "seed": seed,
                "steps": 18,
            },
        },
        "4": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": CKPT}},
        "5": {"class_type": "EmptyLatentImage", "inputs": {"batch_size": 1, "height": 768, "width": 768}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 1], "text": prompt}},
        "7": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["4", 1], "text": NEG}},
        "8": {"class_type": "VAEDecode", "inputs": {"samples": ["3", 0], "vae": ["4", 2]}},
        "9": {"class_type": "SaveImage", "inputs": {"filename_prefix": "doomtype_sprite", "images": ["8", 0]}},
    }


def remove_bg_and_pixelize(img, target_size):
    """Flood-fill background removal from all 4 corners, crop to subject, pixel-downscale."""
    rgba = img.convert("RGBA")
    arr = np.array(rgba)
    h, w, _ = arr.shape

    # Sample corner background color
    corners = [arr[0, 0, :3], arr[0, w - 1, :3], arr[h - 1, 0, :3], arr[h - 1, w - 1, :3]]
    bg = np.median(np.array(corners, dtype=np.float32), axis=0)

    rgb = arr[:, :, :3].astype(np.float32)
    dist = np.sqrt(np.sum((rgb - bg) ** 2, axis=2))
    bg_mask = np.zeros((h, w), dtype=bool)
    q = deque()
    thresh = 42.0

    for x in range(w):
        for y in (0, h - 1):
            if dist[y, x] < thresh and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))
    for y in range(h):
        for x in (0, w - 1):
            if dist[y, x] < thresh and not bg_mask[y, x]:
                bg_mask[y, x] = True
                q.append((y, x))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not bg_mask[ny, nx]:
                if dist[ny, nx] < thresh:
                    bg_mask[ny, nx] = True
                    q.append((ny, nx))

    arr[bg_mask, 3] = 0

    # Trim transparent bounding box
    ys, xs = np.where(arr[:, :, 3] > 16)
    if len(xs) == 0:
        return Image.fromarray(arr).resize((target_size, target_size), Image.NEAREST)
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    crop = Image.fromarray(arr[y0:y1, x0:x1])

    # Fit into square canvas preserving aspect ratio
    cw, ch = crop.size
    side = max(cw, ch)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(crop, ((side - cw) // 2, (side - ch) // 2))

    # Downscale with LANCZOS then harden alpha for crisp pixel-art edges
    small = sq.resize((target_size, target_size), Image.LANCZOS)
    sarr = np.array(small)
    sarr[:, :, 3] = np.where(sarr[:, :, 3] >= 120, 255, 0)
    return Image.fromarray(sarr)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    generated = []

    for name, size, seed, prompt in SPRITES:
        print(f"Generating {name} ({size}x{size})...", flush=True)
        res = post_json("/prompt", {"prompt": make_workflow(prompt, seed)})
        pid = res["prompt_id"]

        # Poll history until complete
        img_info = None
        for _ in range(120):
            hist = get_json(f"/history/{pid}")
            if pid in hist and "outputs" in hist[pid]:
                outs = hist[pid]["outputs"]
                if "9" in outs and outs["9"]["images"]:
                    img_info = outs["9"]["images"][0]
                    break
            time.sleep(0.5)

        if not img_info:
            raise RuntimeError(f"Timeout generating {name}")

        qs = urllib.parse.urlencode({
            "filename": img_info["filename"],
            "subfolder": img_info.get("subfolder", ""),
            "type": img_info.get("type", "output"),
        })
        with urllib.request.urlopen(f"{COMFY_URL}/view?{qs}", timeout=30) as resp:
            raw_img = Image.open(resp)
            raw_img.load()

        sprite = remove_bg_and_pixelize(raw_img, size)
        out_path = os.path.join(OUT_DIR, f"{name}.png")
        sprite.save(out_path)
        generated.append((name, sprite))
        print(f"  Saved {out_path}", flush=True)

    # Render composite 4x-zoomed preview sheet on dark grid so we can inspect cutouts
    cols = 5
    cell = 200
    rows = (len(generated) + cols - 1) // cols
    sheet = Image.new("RGBA", (cols * cell, rows * cell), (28, 22, 26, 255))
    for idx, (name, spr) in enumerate(generated):
        r, c = divmod(idx, cols)
        zoom = spr.resize((spr.width * 3, spr.height * 3), Image.NEAREST)
        ox = c * cell + (cell - zoom.width) // 2
        oy = r * cell + (cell - zoom.height) // 2
        sheet.alpha_composite(zoom, (ox, oy))
    sheet.save(PREVIEW_PATH)
    print(f"Saved preview sheet: {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
