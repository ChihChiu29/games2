# Honkaku AI Tousai Daifugou (Switch) — Spade 3 First-Turn Mod

Mod for **Honkaku AI Tousai Daifugou** (`本格AI搭載 大富豪`, Nintendo Switch, Title ID `0100DF200B690000`, v0 JP).

## What It Changes

In the unmodded game, Round 1 of every match (when all players start as `HEIMIN`) always hardcodes **Player 0 (the human player)** to go first (`m_nTurn = 0`, `m_nIniTurn = 0`, `m_nOya = 0`).

This mod patches the native C++ Daifugou engine inside `main` (NSO0) so that on **Round 1**:
- After shuffling and dealing hands to all players (4-player or 5-player), the engine scans every dealt hand for **Spade 3 (`♠3`, `CardType.Spades3 = 0x81`)**.
- Whichever player holds **Spade 3** starts Round 1 (`m_nTurn`, `m_nIniTurn`, and `m_nOya` are all set to that player's index `0..m_nPlayerCount-1`), with a defensive fallback to Player `0` if `0x81` is ever absent or player count is out of bounds.
- **Round 2+** (after ranks are assigned and a `DAIHINMIN` exists) is completely untouched and continues to start with `DAIHINMIN` after card exchange as normal.

## Technical Details

- **Target binary:** Program NCA (`106820bbfacbbe8719bf49da525f6ef6.nca`) → ExeFS `main` (64-bit ARM64 Unity IL2CPP + statically linked C++ Daifugou engine, NSO0 flags `0x3f`).
- **Original `.text` size:** `0x010f8fb8` → extended to page boundary `0x010f9000` (`.rodata` starts at `0x010f9000`; zero section overlap, zero page count change).
- **Card encoding (`GlobalInfo.CardType` / `sub_10f2f9c`):** `(CardSign << 4) | CARD` where `SPADE = 8`, `CARD_3 = 1` → `Spades3 = 0x81` (always included in the deck).
- **C++ Engine struct offsets (`this` in `x19`):**
  - `+0x2c`: `int32_t m_nPlayerCount` (`4` or `5`)
  - `+0x30`: `int32_t m_nPlayerKind[5]` (`2 = HEIMIN`, `4 = DAIHINMIN`)
  - `+0xc0`: `int32_t m_nIniTurn` (saved/restored in `FUGOU_CONTEXT` and used for Kifu/replay)
  - `+0xe0`: `std::vector<int32_t> m_vHandCards[5]` (stride `0x18`: `{begin, end, cap}`)
  - `+0x188`: `int32_t m_nTurn` (returned by `Engine::GetTurn` → drives C# `GameLogic.SS_IsWhoAction` / `WndGame`)
  - `+0x1a8`: `int32_t m_nOya` (current table lead; prevents passing on an empty table in `IsValidDiscard` / `GetDiscardCandi`)
- **Patch sites (`main.text`):**
  - `0x010f1b4c..0x010f1b58` (inside `sub_10f1ac8`, the no-`DAIHINMIN` Round 1 branch): replaces `mov w9, wzr; mov w8, wzr; str wzr, [x19, #0x1a8]` with `b #0x010f8fb8; mov w9, w8; str w8, [x19, #0x1a8]`.
  - `0x010f8fb8..0x010f9000` (72-byte / 18-instruction leaf code cave): `FindSpade3Owner` scans hands `m_nPlayerCount-1 .. 1` for `0x81` with range/null guards and returns `w8` (`1..4` if found, `0` if Player 0 holds it or fallback) to `0x010f1b50`.

## Build & Verify

Place the original NSP at `original/daifugou_orig.nsp` and run:

```bash
chmod +x build.sh
./build.sh
```

Output is packed as a portable Eden bundle at `release/EdenDaifugou<VERSION>.zip` (containing `EdenDaifugou/game/daifugou_switch_mod<VERSION>.nsp`), after automatically verifying the patched NSP with `src/verify_daifugou.py` (NSP/NCA/CNMT/XML/ExeFS/NSO0 hash checks, exact byte diff, full `.text` branch scan, disassembly, and 34 concrete ARM64 simulation tests).

## Changelog

- **v1.2**: Defaulted bundled Eden `qt-config.ini` to Handheld mode (`use_docked_mode=false`) so mouse/touch coordinates align 1:1 with Switch 720p touchscreen input on Windows.
- **v1.1**: Packaged as portable Eden bundle `release/EdenDaifugou1.1.zip` (with `daifugou_switch_mod1.1.nsp` inside `EdenDaifugou/game/`), added `prod.keys` template fallback in `build.sh`, and kept `release/` `.zip`-only.
- **v1.0**: Initial release — Round 1 starts with the player holding Spade 3 (`♠3`) instead of always Player 0.
