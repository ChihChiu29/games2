# Pirates Outlaws (Nintendo Switch) Mod & SuperXCI Builder

Version is tracked in `VERSION` (currently `1.2`).

Merges Base (`0100E46015634000` v0) + Patched Update (`0100E46015634800` v131072) into a single standalone trimmed **SuperXCI** (tickets stripped into NCA key areas, all NCAs converted to `distribution_type=1`, both `.cnmt.nca`s rebuilt).

## Changelog
- **1.0:** Initial Switch SuperXCI release with:
  1. **3x In-Run Coins** (gains only; shop/tavern/reroll spending untouched)
  2. **+1 Card Draw per turn** (cap raised from 6 → 7)
  3. **Always-On "Skip" button** on reward screens
  4. **+2 Relic Slots** (vanilla 5 → 7, matching the native 7-slot UI maximum)
  5. **No Sailing AP Drain** (0 AP cost when moving between map nodes)
- **1.1:** Added **Disable Tutorial** — skips the forced launch tutorial battle (`0x0286445C` → `nop`, marking tutorial finished) and silences all 7 in-game tutorial popup methods (`ret`).
- **1.2:** Shifted the Reward screen **Skip** button down by `110` UI units (`y -= 110.0f`, idempotent via `z = 1.0f` sentinel in `Transform.localPosition`) so it no longer overlaps the coin counter.

## Output
- `release/PiratesOutlaws_Switch_v131072_mod1.2.xci`

## Rebuild
```bash
./build.sh --mult 3
```
