# Gordian Quest (Android APK v1.0.1 b72) Mod

Version is tracked in `VERSION` (currently `1.3`).

Patches `lib/arm64-v8a/libil2cpp.so` (Unity IL2CPP v31, ARM64-only) with StS-style QoL/boost mods (without modifying AP or Skill/Talent points), repacks with streaming low-RAM I/O, aligns with `zipalign -p -f 4`, and signs with `apksigner` (v1/v2/v3).

## Changelog
- **1.0:** Initial Android APK release (5x Gold, 3x Renown, +1 Card Draw, Non-Consuming Consumables, Free Camp Draws, Free Skill Grid Rerolls, Disable Tutorials).
- **1.1:** First audit fixes: moved Supply/Fate Capacity boost into `CampaignEntity::RefreshResourceCaps` (`0x021523C4`), removed the 0-Fate UI hide gate on Skill Grid Reroll (`0x01D218A0` → `nop`), and guarded `DrawToMaxHand` extra draw against `<= 0` base draw.
- **1.2:** Independent audit fixes:
  - **Out-of-battle consumables also not consumed:** Patched `HeroEquipView::UseConsumableOutOfBattle` (`0x01D5CDF0`: `bl GameData::ConsumeItem` → `nop`), which previously bypassed `GQ_ItemEffect_OnConsumableUse`.
  - **Camp Draw cost label stays `"0"` after drawing:** Patched `CampView::ButtonEvent_Draw` (`0x01E4EBA0`: `mov w8, #1` → `mov w8, #0`) so the cost text no longer flips back to `"1"`.

- **1.3:** Removed PDALIFE self-advertisement logo, browser redirect (`https://msu2.me/78c4790c`), and startup `DexClassLoader` / SHA-256 overhead: patched `libPDALIFE.so` `init_913dc` (`0x000913DC`) and `init_82a1c` (`0x00082A1C`) → `ret`, and stripped `assets/PDALIFE.conf` and `assets/PDALIFE.bin` (while keeping `init_8287c`'s 4 runtime unlock patches intact).

## Technical Notes
- **Code Cave:** `0x01D22C28..0x01D22CA4` (124 / 168 bytes) inside the unreachable body of `TutorialManager::ShowHeroSelectTutorial` (`0x01D22C24` → `ret`), statically verified to have 0 relocations and 0 external branches targeting it.
- **Anti-tamper & Security Audit:** The source APK (`Gordian-Quest-v1-0-1-b72-patched.apk`) uses PDALIFE's `libpdaprotect.so` (Dex2C on `UnityPlayerActivity` & `LicenseClient`) + `libPDALIFE.so`. Full audit of `classes.dex`, `libpdaprotect.so`, `libPDALIFE.so`, and decrypted `assets/PDALIFE.conf` (`com.daniel.protection.*`) found no spyware/malware; PDALIFE's startup logo/redirect (`https://msu2.me/78c4790c`) and integrity-check thread are disabled and stripped in v1.3+.

## Output
- `release/GordianQuest_v1.0.1_mod1.3.apk`

## Rebuild with Custom Values
```bash
./build.sh --gold-mult 5 --renown-mult 3 --extra-draw 1 --extra-supply 10 --extra-fate 5
```

## Installing on Android
Uninstall any existing Gordian Quest app signed with a different key first (back up your save if needed), then install `release/GordianQuest_v1.0.1_mod1.3.apk`.
