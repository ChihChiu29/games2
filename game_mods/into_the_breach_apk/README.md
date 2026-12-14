# Into the Breach — Android APK Vanilla+ Mod

A balanced "Vanilla+" binary mod for **Into the Breach (Android `v1.2.100`, `arm64-v8a`)** with exact feature parity to the Switch mod.

## Features
- **+1 Mech Movement (Player Mechs Only):** Player mechs receive `+1` base movement speed (Vek enemies, non-mech allies, and webbed/frozen mechs are unaffected).
- **No "Wrong Class" Weapon Penalty:** Removes the `+1` Reactor Core tax and red "Wrong Class" warning when equipping off-class weapons on any mech.
- **+1 Reputation Star per Mission:** Missions that award Reputation Stars grant `+1` extra Reputation Star upon completion (roughly +2–3 extra stars / ~1 extra Reactor Core per island; Corporate Store buying/selling is unaffected).
- **Tutorials Disabled by Default:** Defaults `hide_tutorials` to `true` (still toggleable in Options).

## Build
```bash
chmod +x build.sh
./build.sh
```
Produces a zipaligned, v1/v2/v3 signed, and verified APK in `release/IntoTheBreach_v1.2.100_mod<VERSION>.apk`.

## Binary Patch Details (`lib/arm64-v8a/libmain.so`)
- **No Wrong Class (`Skill::IsClassPenalty()` @ `0x004c3768`):**
  - Replaced with `mov w0, wzr; ret`.
  - Frees `0x004c3770..0x004c37c0` (verified zero external branch targets) as a `.text` code cave.
- **+1 Mech Movement (`Pawn::GetBaseMove()` @ `0x005d9fa4`):**
  - Hooked `ldr w22, [x0, #0xb78]` → `bl 0x004c3770` (`helper_mech_move_bonus`).
  - Helper loads `[x0, #0xb78]`, checks `Pawn::IsMech` (`ldrb [x0, #0xbd4] != 0`) and `Pawn::GetTeam` (`ldr [x0, #0xe0] == 1` / `TEAM_PLAYER`), and adds `+1` to `w22`.
- **+1 Reputation per Mission (`GameMap::ApplyEffect(Effect)` @ `0x0041852c`):**
  - Hooked `bl 0x0079cb20` (`SquadControl::ModifyMoney@plt`) → `bl 0x004c3790` (`helper_mission_rep_bonus`).
  - Helper checks `cmp w1, #0; b.le +8; add w1, w1, #1; b 0x0079cb20`.
- **Disable Tutorials (`GameProfile::LoadProfile()` @ `0x0042b7cc`):**
  - Changed `"hide_tutorials"` default from `mov w2, wzr` (`e2031f2a`) to `mov w2, #1` (`22008052`).

## Changelog
- **v1.0:** Initial Vanilla+ Android APK build (+1 player mech movement, no wrong class penalty, +1 reputation star per mission, tutorials disabled by default).
