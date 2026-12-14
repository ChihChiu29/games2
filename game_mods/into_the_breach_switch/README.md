# Into the Breach — Nintendo Switch Vanilla+ Mod

A balanced "Vanilla+" binary mod for **Into the Breach (Advanced Edition)** on Nintendo Switch (`010057D00B612000` Base + `010057D00B612800` Update `v262144`, SuperXCI).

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
Produces a single verified SuperXCI in `release/IntoTheBreach_Switch_v262144_mod<VERSION>.xci`.

## Binary Patch Details (Update `main` NSO0)
- **Target BuildID:** `F136F02B44E36C798DC98E215B5A0C6E2A5E6220`
- **No Wrong Class (`Skill::IsWrongClass` @ `0x005be080`):**
  - Replaced with `mov w0, wzr; ret`.
  - Frees `0x005be088..0x005be1d0` (verified zero external branch targets) as a `.text` code cave.
- **+1 Mech Movement (`Pawn::GetMoveSpeed` inner @ `0x005649dc`):**
  - Hooked `ldr w8, [x0, #0xb54]` → `bl 0x005be090` (`helper_mech_move_bonus`).
  - Helper loads `[x0, #0xb54]`, checks `Pawn::IsMech` (`ldrb [x0, #0xbac] != 0`) and `Pawn::GetTeam` (`ldr [x0, #0xe0] == 1` / `TEAM_PLAYER`), and adds `+1` to `w8`.
- **+1 Reputation per Mission (`ApplyMissionReward` @ `0x0048efbc`):**
  - Hooked `bl 0x00478bc0` (`AddReputation`) → `bl 0x005be0b0` (`helper_mission_rep_bonus`).
  - Helper checks `cmp w1, #0; b.le +8; add w1, w1, #1; b 0x00478bc0`.
- **Disable Tutorials (`LoadSettings` @ `0x004fae70`):**
  - Changed `"hide_tutorials"` default from `mov w2, wzr` (`e2031f2a`) to `mov w2, #1` (`22008052`).

## Changelog
- **v1.0:** Initial Vanilla+ SuperXCI build (+1 player mech movement, no wrong class penalty, +1 reputation star per mission, tutorials disabled by default).
