# MyUnciv (Unciv 5.0.1 Custom Build)

Custom desktop build of **Unciv** based on upstream release **`5.0.1`** (`82edba7216ae98319be36f09acc3661ede23c6c4`).

## Project Structure
- `VERSION` — current mod build version
- `build.sh` — runs unit tests, builds `:desktop:dist`, copies `release/unciv_mod_<VERSION>.jar`, and verifies the JAR
- `src/unciv/` — Unciv 5.0.1 Kotlin/Gradle source tree
- `release/` — final built `unciv_mod_<VERSION>.jar` (gitignored)

## Included Mods
### 1. XP + Hero Ascension System (ported from `myciv`)
- **Core logic:** `src/unciv/core/src/com/unciv/logic/map/mapunit/UnitHeroData.kt`
- **Every 3 combat wins:** `+1 Level` and `+1` random stat (`Atk`, `Def`, or `Mov`; `Mov` capped at `+3`, `Atk`/`Def` capped at `+20`).
- **Every 3 Levels (Lv3, Lv6, Lv9… — Hero Ascension):** Grants **Hero (Veteran)** (`+50%` combat modifier) plus 1 random Hero perk:
  1. **No Upkeep** (maintenance-free)
  2. **Aura:** `+1` random stat to self and all friendly units within 1 tile
  3. **+3 Stats:** `+1` random stat on self ×3
  4. **+1 Extra Life:** survives a lethal melee or ranged blow at `50 HP`
- Persisted in saves, preserved across unit upgrades, applies to both human and AI units, and displayed in the unit panel (`★` prefix + compact stat badge).

## Building & Running
Requires JDK 21 (auto-detected at `/home/chih/.jdks/jdk-21.0.13.1+2`):

```bash
cd myunciv
./build.sh
/home/chih/.jdks/jdk-21.0.13.1+2/bin/java -jar release/unciv_mod_$(cat VERSION).jar
```

## Changelog
- **1.4** — Added 4 dedicated Hero unit icons from `ravignir/RekMOD` packed into `ConstructionIcons.atlas` (`Hero Vanguard` = Crusader, `Hero Striker` = Cataphract, `Hero Scholar` = Great Writer, `Hero Statesman` = Dalai Lama wheel) and wired `TileSetStrings.kt` so heroes also display Era-aware pixel-unit sprites on map hexes.
- **1.3** — Rebalanced all 24 War Hero active skills and 6 Civic Hero passive skills for **Era + Level scaling**: Lv 1 skills now feel like **~1–3 units of their era** (strength-relative `calcSkillDamage`, Era-scaled city siege/gold/summons through Information Era, level-scaled Execute threshold / heals / Swift Leap range / Warhorn ally cap, and Era + Level scaled Civic garrison bonuses).
- **1.2** — Overhauled Historical Civ Heroes to **1 signature skill per hero**: all **68 War Heroes** across 34 civs have **unique named active skills** drawn from **24 wild combat mechanics** (AoE Cleave, Colossal Strike, Swift Leap, Meteor Barrage, Second Wind, Rally, Iron Bastion, Siege Shatter, Vampiric Siphon, Execute, Earthshaker knockback, Call Vanguard summon, Raider's Spoils, Scorched Earth, Warhorn Charge, Piercing Shot, Tactical Cascade chain, Blood Frenzy, Field Hospital, Ambush Strike, Broadside pin, Giantkiller, Crushing Wave, Immortal Surge); all **68 Civic Heroes** have pure **passive city-garrison skills** across 6 yield types (Science, Production, Gold, Culture, Food, Faith) scaling with unlimited Hero Level.
- **1.1** — Added **Historical Civ Heroes** (`HistoricalHeroRegistry.kt`): 4 unique real-history Heroes per civilization (**2 War + 2 Civic**, all 34 major civs covered = 136 heroes), Wonder-like build cost from Turn 1, permanent uniqueness & permadeath, Era-scaling combat strength, unlimited RPG level-ups, passive city-garrison & combat auras, and active cooldown skills (`Rally`, `Swift Leap`, `Eureka`, `Grand Decree`).
- **1.0** — Standardized `myunciv/` project layout (`VERSION`, `build.sh`, `src/unciv/`, `release/`, `README.md`, `.gitignore`) on top of Unciv `5.0.1` + XP & Hero Ascension system.
