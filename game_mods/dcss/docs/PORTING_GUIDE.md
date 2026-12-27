# DCSS Chaos Edition — Architecture & Porting Guide (0.34.1 → 0.35.1+)

This document explains how **DCSS Chaos Edition** is structured as a minimal, surgical delta on top of upstream Dungeon Crawl Stone Soup (`0.34.1`), and how to cleanly port it to a future release such as **`0.35.1`**.

## 1. Extracted Delta Patch

The complete mod delta (all 15 surgical hooks + both new source files) is saved in:

- [chaos-mod-0.34.1-v1.40.patch](chaos-mod-0.34.1-v1.40.patch)

To apply it to a fresh upstream `0.34.1` (or attempt a 3-way apply on `0.35.1`):

```bash
cd crawl-src-0.35.1
git apply --check /path/to/chaos-mod-0.34.1-v1.40.patch
# Or for a newer upstream version with minor context shifts:
git apply --3way --reject /path/to/chaos-mod-0.34.1-v1.40.patch
```

---

## 2. Architecture Overview

The mod is intentionally split into **two self-contained core files** plus **15 small, surgical hooks** in upstream DCSS files:

### Core Mod Files (New)
1. `crawl-ref/source/chaos-mod.h` — Public structs and APIs:
   - `ChaosSpellMod` (18 spell-aware modifier categories, up to 3 chained side-effect spells).
   - Loot lottery & rarity helpers (`chaos_roll_loot_tier`, `chaos_boost_randart_budget`, `chaos_maybe_mutate_item`, `chaos_get_item_tier`, `chaos_item_rarity_colour`, `chaos_item_rarity_banner`).
   - Spell helpers (`chaos_get_spell_mod`, `chaos_pick_wild_spell`, `chaos_is_echo_safe`, `chaos_spell_description`, `chaos_in_chain_cast`, `chaos_set_in_chain_cast`).
2. `crawl-ref/source/chaos-mod.cc` — All RNG logic and formatting:
   - Uses a deterministic `SplitMix64` seeded by `(you.game_seed, spell_type)` for per-run spell modifiers so they persist across save/reload with **zero save-format changes** and never perturb DCSS's main RNG.
   - Uses `item.props["chaos_tier"]` (automatically serialized in DCSS's `CrawlHashTable`) for item rarity colors/banners, again with **zero save-format changes**.

### Build System Registration (2 files)
| File | Hook | Purpose |
|---|---|---|
| `crawl-ref/source/Makefile.obj` | Add `chaos-mod.o` | Links `chaos-mod.cc` in Linux & Windows builds |
| `crawl-ref/source/android-project/jni/src/Android.mk` | Add `chaos-mod.cc` | Links `chaos-mod.cc` in Android NDK builds |

### Core QoL & Pacing Hooks (4 files)
| File | Function | What Changed |
|---|---|---|
| `crawl-ref/source/player.cc` | `player::player()` | `gold = 10000;` (+10,000 initial gold) |
| `crawl-ref/source/player.cc` | `level_change()` | `manual_stat_level = (new_exp % 2 == 0);` (attribute choice every 2 levels: XL 2, 4, 6, …, 26) |
| `crawl-ref/source/player.cc` | `_player_armour_adjusted_dodge_bonus()`, `adjusted_body_armour_penalty()`, `adjusted_shield_penalty()` | Divide armour & shield burden by `5` for both EV/dodging and spellcasting |
| `crawl-ref/source/end.h`, `crawl-ref/source/end.cc` | `delete_files(bool keep_save)`, `end_game()` | On death (`KILLED_BY_*`), call `you.save->abort()` instead of unlinking so the last living checkpoint survives and can be resumed |
| `crawl-ref/source/spl-util.cc` | `spell_mana()` | Apply `cost = cost / 3;` (1/3 MP rounded down, so L1–L2 spells are 0 MP) + `free_cast` / `mp_delta` |

### All-Item Randomizer & Rarity Color Hooks (6 files)
| File | Function | What Changed |
|---|---|---|
| `crawl-ref/source/makeitem.cc` | `items()` | Call `chaos_maybe_mutate_item(item, item_level);` right before `item_colour(item)` |
| `crawl-ref/source/items.cc` | `_merge_wand_charges()` | Call `chaos_merge_wand_props(you.inv[inv_slot], it);` so merging wands preserves the highest Chaos rarity & On-Evoke Magic |
| `crawl-ref/source/artefact.cc` | `_get_randart_properties()` | Call `chaos_boost_randart_budget(item, quality, max_properties, chaos_dup_bonus)` to allow 5–12+ properties unified with `chaos_tier`; restrict `chaos_dup_bonus` to non-boolean stackable props (`value_types != ARTP_VAL_BOOL && max_dup >= 3`) + `chaos_safety = 200` loop guard |
| `crawl-ref/source/evoke.cc` | `evoke_item()` | For Chaos/Jackpot/Mythic XP evokers (`is_xp_evoker(item)`), roll 25%/50%/75% chance to refund `evoker_charge_xp_debt` (`evoker_debt` clamped `>= 0`) |
| `crawl-ref/source/invent.cc` | `InvEntry::highlight_colour()` | Return `chaos_item_rarity_colour(*item)` if `!= -1` (colors inventory, pickup, shop, wield, wear, drop menus) |
| `crawl-ref/source/item-name.cc` | `menu_colour_item_name()` | Return `chaos_item_rarity_colour(item)` if `!= -1` (colors floor & pickup text) |
| `crawl-ref/source/describe.cc` | `get_item_description()` | Prepend `chaos_item_rarity_banner(item)` when `mode == IDM_DEFAULT` (never leaks color tags into `IDM_DUMP` morgues) |
| `crawl-ref/source/mon-place.cc` | `_place_monster_aux()` | Call `chaos_maybe_make_champion(*mon);` (`D:2+`, 4% chance to spawn a Chaos Champion with +30% HP and permanent buff) |
| `crawl-ref/source/mon-death.cc` | `monster_die()` | Call `chaos_on_monster_killed(mons, mwhere, YOU_KILL(killer));` for Weapon On-Kill Magic & Chaos Champion guaranteed Magic/Rare/Unique drop |

### Wild Spell Randomizer Hooks (4 files)
| File | Function | What Changed |
|---|---|---|
| `crawl-ref/source/spl-util.h`, `crawl-ref/source/spl-util.cc` | `spell_base_power_cap()`, `spell_power_cap()`, `calc_spell_range()`, `spell_noise()` | Expose non-recursive `spell_base_power_cap()`; scale `spell_power_cap()` up to `300` for high-power Chaos spells; apply `range_bonus` (`-2..+3`, clamped `>= 1`); apply `silent` (0) vs `booming` (2×) noise |
| `crawl-ref/source/spl-cast.cc` | `raw_spell_fail()`, `calc_spell_power()`, `your_spells()` | Apply `fail_ease` (`-3..+3`, clamped inside `difficulty_by_level` bounds), `power_pct`, `Chaos Overdrive` (`powc *= 2`), `speed_pct` (`you.time_taken`), `duration_pct` (snapshot & scale beneficial `kChaosBuffDurs`), `vampiric_hp` (heal or non-lethal Blood Price), `Mana Siphon`, `Chaotic Boon`, `Echo`, `Wild Magic Surge`, and 3-spell Chain Cascade (`Side-Effect`, `Chain Surge`, `Chaos Cascade`) wrapped in an exception-safe RAII `ChaosChainGuard` |
| `crawl-ref/source/beam.cc` | `bolt::fire()`, `bolt::is_bouncy()`, `bolt::refine_for_explosion()` | Apply `damage_pct`, `aoe_bonus` (with self-blast distance & `special_explosion` guards), and `pierce` via `unwind_var` (so tracer previews and real casts match without double-applying); enable wall bounces when `bouncy == true`; provide a clean `"explodes in a burst of chaotic energy!"` message instead of DCSS's `"cloud of software bugs"` fallback |
| `crawl-ref/source/describe.cc` | `_get_spell_description()` | Append `chaos_spell_description(spell)` to each player spell's inspect screen |

---

## 3. Porting Checklist for DCSS `0.35.1`

When rebasing onto `0.35.1`, verify these 6 upstream-sensitive areas after applying the patch:

1. **Removed / Renamed Spells in `chaos-mod.cc`:**
   - Check every spell in `kChainSpellPool[]` against `spl-data.h` to confirm none became `AXED_SPELL` or gained `spflag::monster`.
   - Check every spell in `chaos_is_echo_safe()` — also run `grep -rn "start_channelling_spell" *.cc` and `grep -rn "beam\.target - you\.pos()" spl-cast.cc` to catch any newly added channelled, charge-decrementing, or direction-vector spells in `0.35.1`.
2. **Buff Durations in `spl-cast.cc` (`kChaosBuffDurs[]`):**
   - Confirm all enum entries still exist in `duration-type.h` and add any exciting new `0.35` player buff durations.
3. **XP Evokers & Stackability (`chaos-mod.cc`, `evoke.cc`):**
   - Verify `is_xp_evoker()`, `is_stackable_item()`, `evoker_debt()`, and `evoker_charge_xp_debt()` signatures in `item-prop.h` / `items.h`.
4. **Keep-Save-on-Death (`end.cc`):**
   - Verify `you.save->abort()` still skips `package::commit()` and preserves the `.cs` checkpoint without unlinking on `KILLED_BY_*` deaths.
5. **Android `Android.mk` & `build.gradle.in`:**
   - Ensure `chaos-mod.cc` is listed in `Android.mk`, and keep `build.sh`'s RAM-capped `JOBS`, `--no-daemon`, and isolated `tools/build-{android,windows,linux}/` directories so builds stay fast and OOM-free.
6. **Live Verification:**
   - Build Linux native (`./build.sh --linux`) with `-DWIZARD -DASSERTS` and run a live playtest script covering item generation across all classes, combat spellcasts across all modified categories, XL 2/4/6 stat prompts, XP evokers, and real non-wizard death + checkpoint reload before shipping Windows & Android releases.
