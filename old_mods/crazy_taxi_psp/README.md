# Crazy Taxi: Fare Wars (PSP) — Real Taxi Simulator / Randomizer Mod

Randomizer & Taxi-Simulator mod for **Crazy Taxi: Fare Wars (PSP, USA v2.01)** (`CT1.PRX` — covers **Crazy Taxi 1** in both **Arcade** and **Original** modes, including **Another Day**, while leaving Crazy Box and 2P Fare Wars untouched).

## Features (v1.0)
- **True Randomized Customers & Destinations (Every Run):**
  - Seeds the PRNG (`seg1+0x71dfc`) with live hardware entropy (`sceKernelGetSystemTimeLow` @ `0xdce84`) on every run start.
  - Fisher-Yates shuffles customer models across the active map table (Arcade Normal: 246 entries, Arcade Another Day: 202 entries, Original Normal/Another Day: 246 entries).
  - Assigns fresh random valid destinations (`0..32` on Arcade, `0..28` on Original) to all 3 slots of every customer, filtering out too-close fares (`< 3000` Manhattan units) and recalculating accurate road distances (`|dx| + |dz|`) so fare colors and time rewards match the real drive.
- **Randomized Starting Point (Every Run):**
  - **Arcade Mode:** Spawns your cab at a random road location from Sega's curated 137-point spawn table (`0x146d6c`) and aligns your cab along the road using the game's own yaw helper (`0x6c350`).
  - **Original Mode:** Spawns your cab at a random road waypoint from `seg1+0x826f0` and aligns your cab along the road toward the next waypoint.
- **Modern Arcade Controls & Smooth Steering (`ModernControlsHook`):**
  - **`Cross` (`X`)** (or `R`): Auto-shift into **Drive (`D`) + Accelerate forward**!
  - **`Circle` (`O`)**: Auto-shift into **Reverse (`R`) + Drive backward**!
  - **`Square` (`[]`)** (or `L`): **Brake**!
  - Smooth 50%-per-frame steering filter eliminates twitchy 1-frame snap steering on D-pad/analog.
  - Menu buttons (`Cross` = confirm, `Circle`/`Triangle` = back) are completely untouched.
- **Generous Real-Taxi Time Rewards:**
  - **110s Default Arcade Start** (`70..45s` → `150..100s` across all 6 tiers at `0xe65b0`).
  - **+6.0s Base Pickup Time** (`+360` frames across all tiers at `0xecee8`).
  - **2.0x Distance-to-Time Multiplier** (`0.11f` → `0.22f` at `0x3285c` — doubles both main timer reward & customer patience!).
  - **Big Dropoff Bonuses:** Normal `+2s` → `+8s` (`0x32bb0`), Speedy `+5s` → `+15s` (`0x32be0`).
  - **Flat 1.0x Time Decay** (`0xeceb8`) — no late-run time starvation!
- **Easy Taxi Bike Unlock:**
  - Hold **`L`** and press **`Cross`** on Character Select to immediately pick the **Taxi Bike** (replaces the 6-step `L+R, R, release, L+R, release, Cross` secret code at `0x4fe98`).
  - *Tip:* The original **Another Day** (`R`, release, hold `R` + `Cross`), **No Arrow** (`L + Start`), and **No Destination Mark** (`R + Start`) codes still work!

## Key Offsets (`CT1.PRX`, VA = file offset − `0x74`)
| Hook / Data | VA | Purpose |
|---|---|---|
| `InitCustomers` → `InitDestinations` | `0x3593c` | Redirected to `RandomizeCustomersHook` (`0x3d928`) |
| `StartGameRun` / Retry / Menu → `InitPlayerCar` | `0x1a0d0`, `0x1a2a8`, `0x1b010` | Redirected to `RandomizeStartPosHook` (`0x3e80c`) |
| Dead code caves | `0x3d928..0x3db80`, `0x3e80c..0x3eb24` | Unreachable Dreamcast VMU screens (`.rel.text` slots repurposed in-place) |
| Easy Taxi Bike | `0x4fe98..0x4ffd4` | Replaced with `L + Cross` instant Taxi Bike toggle |
| Initial Time Table | `0xe65b0` | 6 `int32` seconds (`95, 90, 85, 80, 75, 70`) |
| Base Pickup Time Table | `0xecee8` | 6 `int32` frames (`390, 360, 270, 180, 90, 0`) |
| Pickup Distance Multiplier | `0x3285c` | `0.11f` → `0.15f` (`0x3e19999a`) |
| Dropoff Time Bonuses | `0x32bb0` / `0x32be0` | Normal `0x78` → `0xf0` (+4s); Speedy `0x12c` → `0x1e0` (+8s) |
| Time Decay Curve | `0xeceb8` | 11 `float32` multipliers |

## Building
```bash
chmod +x build.sh
./build.sh
```
Requires retail `original/crazy_taxi.iso` (USA v2.01), `7z`, `mkisofs`, and `python3` (with `capstone`).

## Changelog
- **v1.4** — Added `ModernControlsHook` (`0x4d160` → `0x3e9e0`): `Cross` = auto-Drive + Accelerate, `Circle` = auto-Reverse + Go Back, `Square` = Brake, plus 50%-per-frame steering smoothing; dramatically increased time generosity (110s default Arcade start, 2.0x distance-to-time multiplier, +6s base pickup time, +8s/+15s dropoff bonuses, flat 1.0x decay).
- **v1.3** — Hooked all 3 Player-1 `InitPlayerCar` call sites (`0x1a0d0`, `0x1a2a8`, `0x1b010`) so randomized starting points trigger reliably on every Arcade & Original start and Retry.
- **v1.2** — Fixed CT1 boot crash: moved code caves out of `.cplinit` C++ static constructor `0xa8d58` into unreachable Dreamcast VMU functions (`0x3d928..0x3db80` and `0x3e80c..0x3eb24`); switched `build.sh` to in-place ISO injection to preserve 100% of original UMD sector layout.
- **v1.1** — Fixed vanilla Sega data typo in Arcade spawn table entry #52 (`0x1470b0`: `X=114384.8` → `14384.8`) that could cause a 1-in-137 void spawn; switched `RandomizeCustomersHook` distance threshold register to callee-saved `$f20` for strict MIPS ABI compliance.
- **v1.0** — Initial release: hardware-seeded customer/destination randomizer & model shuffle, randomized starting positions (Arcade 137-point road table + Original road waypoints), generous Real-Taxi time rewards, and one-button `L + Cross` Taxi Bike unlock.
