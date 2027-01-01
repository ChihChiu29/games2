# Soulslay — Commercial IP Renaming Plan & Lore Glossary

> **Goal:** Replace all distinctive Slay the Spire 1 & 2 (and Dark Souls `"Estus"`) names, subtitles, and flavor text with 100% original **Soulslay** dark-gothic / paperverse lore before commercial release.
> **Compatibility Rule:** Keep all internal `id` fields and asset filenames (`hero_*.webp`, `enemy_*.webp`, `card_*.webp`, `relics/*.webp`) **unchanged** so existing `localStorage` saves, tests, and art paths never break. Only player-facing `name`, `title`, `subtitle`, `description`, enemy move labels, and map node labels change.
> **Retention Rule:** Keep generic English / universal RPG terms (*Strike, Defend, Bash, Cleave, Anchor, Lantern, Shuriken, Kunai, Poison, Weak, Vulnerable, Thorns, Strength, Dexterity*, etc.) and already-original Soulslay names (*Ashen Ring, Hollowing, Shrine of Embers*, etc.).

---

## 1. Playable Classes (`src/data/classes.ts`)

| ID | Old Name | New Name | Lore Identity (Subtitle) |
|---|---|---|---|
| `ironclad` | The Ironclad | **The Ashen Knight** | Ember-forged vanguard of blood, steel, and burnt oaths. |
| `silent` | The Silent | **The Hollow Thief** | Shrouded cutthroat of venoms, throwing blades, and sleight of hand. |
| `defect` | The Defect | **The Clockwork Relic** | Cracked reliquary automaton channeling tempest, frost, and void orbs. |
| `watcher` | The Watcher | **The Blind Cantor** | Cloistered ascetic shifting stances between calm, wrath, and grace. |
| `necrobinder` | The Necrobinder | **The Ossuary Binder** | Grave-warden commanding **Marrow** (replaces *Osty*) and the toll of Doom. |
| `regent` | The Regent | **The Gilded Sovereign** | Crowned heir of fallen stars forging the **Sunforged Blade** (replaces *Sovereign Blade*). |

*(Also scrub all `"StS 1"`, `"StS 2"`, `"Osty"`, and `"Sovereign Blade"` references from `classes.ts`, `events.ts`, `glossary.ts`, and `cards/*.ts`.)*

---

## 2. Biomes / Macro-Areas (`src/data/enemies.ts`, `src/engine/mapGen.ts`)

| ID | Old Name | New Name |
|---|---|---|
| `exordium_outskirts` | I. Exordium Outskirts | **I. Ashen Outskirts** |
| `overgrown_undercroft` | II. Overgrown Undercroft | **II. Bramble Catacombs** |
| `sunken_city` | III. The Sunken City | **III. Drowned Belfry** |
| `hive_and_gloam` | IV. The Hive & Gloam | **IV. The Mires & Chitin** |
| `beyond_citadel` | V. The Beyond Citadel | **V. Pale Citadel** |
| `glory_abyssal_heart` | VI. Glory & Abyssal Heart | **VI. The Crimson Sanctum** |

---

## 3. Enemies & Bosses (`src/data/enemies.ts`, `src/engine/mapGen.ts`)

| ID | Old Name | New Name |
|---|---|---|
| `jaw_worm` | Jaw Worm | **Maw Grub** |
| `red_louse` | Red Louse | **Cinder Mite** |
| `acid_slime` | Acid Slime | **Bile Ooze** |
| `blue_slaver` | Blue Slaver | **Chain Warden** |
| `gremlin_nob` | Gremlin Nob | **Ash Brute** |
| `lagavulin` | Lagavulin | **Slumbering Husk** |
| `boss_guardian` | The Guardian | **The Iron Bastion** |
| `boss_hexaghost` | Hexaghost | **Sixfold Pyre** |
| `boss_slime_boss` | Slime Boss | **Mire Sovereign** |
| `shrinker_beetle` | Shrinker Beetle | **Wither Scarab** |
| `frog_knight` | Frog Knight | **Marsh Paladin** |
| `living_fog` | Living Fog | **Grave Mist** |
| `phantasmal_gardener` | Phantasmal Gardener | **Wraith Tender** |
| `skulking_colony` | Skulking Colony | **Chitin Brood** |
| `boss_vantom` | Vantom | **The Hollow Shade** |
| `boss_ceremonial_beast` | Ceremonial Beast | **Censer Beast** |
| `boss_the_kin` | The Kin | **The Ashborn Pair** |
| `byrd` | Byrd | **Carrion Crow** |
| `snake_plant` | Snake Plant | **Viper Bramble** |
| `snecko` | Snecko | **Gaze Basilisk** |
| `book_of_stabbing` | Book of Stabbing | **Grimoire of Thorns** |
| `taskmaster` | Taskmaster | **Scourge Overseer** |
| `boss_bronze_automaton` | Bronze Automaton | **Brass Colossus** |
| `boss_the_champ` | The Champ | **The Arena Tyrant** |
| `boss_the_collector` | The Collector | **The Reliquary Lord** |
| `spiny_toad` | Spiny Toad | **Thorn Toad** |
| `decimillipede` | Decimillipede | **Myriad Crawler** |
| `soul_nexus` | Soul Nexus | **Vessel of Souls** |
| `terror_eel` | Terror Eel | **Abyssal Lamprey** |
| `boss_insatiable` | The Insatiable | **The Starved Maw** |
| `boss_knowledge_demon` | Knowledge Demon | **Archive Fiend** |
| `boss_kaiser_crab` | Kaiser Crab | **Ironclad Carapace** |
| `orb_walker` | Orb Walker | **Cinder Strider** |
| `spire_growth` | Spire Growth | **Spindle Tendril** |
| `giant_head` | Giant Head | **Stone Effigy** |
| `nemesis` | Nemesis | **Veiled Reaper** |
| `boss_awakened_one` | Awakened One | **The Risen Crow** |
| `boss_time_eater` | Time Eater | **Hourglass Devourer** |
| `boss_donu_and_deca` | Donu & Deca | **Ring & Obelisk** |
| `devoted_sculptor` | Devoted Sculptor | **Chisel Zealot** |
| `axebot` | Axebot | **Cleaver Automaton** |
| `spire_shield_spear` | Spire Shield & Spear | **Sanctum Aegis & Lance** |
| `boss_queen` | The Queen | **The Pale Matriarch** |
| `boss_test_subject` | Test Subject | **Alchemical Vessel** |
| `boss_doormaker` | Doormaker | **The Threshold Weaver** |
| `boss_corrupt_heart` | Corrupt Heart | **The Pulsing Core** |

*(Enemy move names in `enemies.ts` also scrubbed: e.g., `HYPER BEAM` → `Solar Beam`, `Beat of Death` → `Crimson Pulse`, `Blood Shots` → `Ichor Volley`, `Goop Spray` → `Bile Spray`, `It Is Time` → `Final Toll`.)*

---

## 4. Relics (`src/data/relics.ts`) — 94 Renamed

### Starter & Boss Upgrades
| ID | Old Name | New Name |
|---|---|---|
| `burning_blood` | Burning Blood | **Ember Heart** |
| `ring_of_the_snake` | Ring of the Snake | **Viper Signet** |
| `cracked_core` | Cracked Core | **Fractured Dynamo** |
| `pure_water` | Pure Water | **Vesper Vial** |
| `bound_phylactery` | Bound Phylactery | **Chained Ossuary** |
| `divine_right` | Divine Right | **Gilded Charter** |
| `black_blood` | Black Blood | **Charred Heart** |
| `ring_of_the_serpent` | Ring of the Serpent | **Ouroboros Signet** |
| `frozen_core` | Frozen Core | **Rime Dynamo** |
| `phylactery_unbound` | Phylactery Unbound | **Unsealed Ossuary** |
| `divine_destiny` | Divine Destiny | **Sovereign Mandate** |

### Common, Uncommon, Rare, Shop & Event Relics
| ID | Old Name | New Name |
|---|---|---|
| `ceramic_fish` | Ceramic Fish | **Porcelain Carp** |
| `vajra` | Vajra | **Iron Thunderbolt** |
| `oddly_smooth_stone` | Oddly Smooth Stone | **River-Worn Pebble** |
| `bag_of_preparation` | Bag of Preparation | **Pilgrim's Satchel** |
| `bag_of_marbles` | Bag of Marbles | **Pouch of Glass Orbs** |
| `red_mask` | Red Mask | **Crimson Visor** |
| `clockwork_souvenir` | Clockwork Souvenir | **Brass Escapement** |
| `ornamental_fan` | Ornamental Fan | **Lacquered Fan** |
| `bronze_scales` | Bronze Scales | **Barbed Plates** |
| `cursed_key` | Cursed Key | **Hexed Skeleton Key** |
| `coffee_dripper` | Coffee Dripper | **Bitter Alembic** |
| `fusion_hammer` | Fusion Hammer | **Sealed Mallet** |
| `runic_dome` | Runic Dome | **Blindfold Helm** |
| `velvet_choker` | Velvet Choker | **Iron Collar** |
| `busted_crown` | Busted Crown | **Shattered Diadem** |
| `snecko_eye` | Snecko Eye | **Basilisk Lens** |
| `runic_pyramid` | Runic Pyramid | **Obsidian Tetrahedron** |
| `empty_cage` | Empty Cage | **Broken Birdcage** |
| `black_star` | Black Star | **Eclipsed Star** |
| `paels_blood` | Pael's Blood | **Ashen Ichor** |
| `archaic_tooth` | Archaic Tooth | **Fossil Fang** |
| `slavers_collar` | Slaver's Collar | **Warden's Shackle** |
| `meat_on_the_bone` | Meat on the Bone | **Traveler's Ration** |
| `mercury_hourglass` | Mercury Hourglass | **Quicksilver Glass** |
| `akabeko` | Akabeko | **Crimson Effigy** |
| `centennial_puzzle` | Centennial Puzzle | **Ivory Labyrinth** |
| `red_skull` | Red Skull | **Bloodstained Cranium** |
| `preserved_insect` | Preserved Insect | **Amber Cicada** |
| `regal_pillow` | Regal Pillow | **Velvet Bolster** |
| `smiling_mask` | Smiling Mask | **Gilded Grin** |
| `meal_ticket` | Meal Ticket | **Innkeeper's Chit** |
| `eternal_feather` | Eternal Feather | **Undying Plume** |
| `pen_nib` | Pen Nib | **Iron Quill** |
| `happy_flower` | Happy Flower | **Sunlit Bloom** |
| `paper_phrog` | Paper Phrog | **Folded Toad** |
| `paper_krane` | Paper Krane | **Folded Crane** |
| `self_forming_clay` | Self-Forming Clay | **Living Loam** |
| `charons_ashes` | Charon's Ashes | **Ferryman's Cinders** |
| `champion_belt` | Champion Belt | **Gladiator's Sash** |
| `magic_flower` | Magic Flower | **Crimson Lotus** |
| `runic_cube` | Runic Cube | **Etched Die** |
| `mark_of_pain` | Mark of Pain | **Brand of Torment** |
| `blue_candle` | Blue Candle | **Wraith Tallow** |
| `chemical_x` | Chemical X | **Alchemist's Reagent** |
| `the_boot` | The Boot | **Iron Sabaton** |
| `gremlin_horn` | Gremlin Horn | **Imp's Trumpet** |
| `horn_cleat` | Horn Cleat | **Brass Bollard** |
| `captains_wheel` | Captain's Wheel | **Helmsman's Wheel** |
| `ink_bottle` | Ink Bottle | **Scribe's Inkwell** |
| `letter_opener` | Letter Opener | **Silver Paperknife** |
| `mummified_hand` | Mummified Hand | **Embalmed Claw** |
| `strike_dummy` | Strike Dummy | **Straw Pell** |
| `question_card` | Question Card | **Riddler's Folio** |
| `molten_egg` | Molten Egg | **Cinder Ovum** |
| `toxic_egg` | Toxic Egg | **Blight Ovum** |
| `frozen_egg` | Frozen Egg | **Rime Ovum** |
| `dead_branch` | Dead Branch | **Withered Bough** |
| `fossilized_helix` | Fossilized Helix | **Petrified Spiral** |
| `ice_cream` | Ice Cream | **Frost Chalice** |
| `incense_burner` | Incense Burner | **Thurible Censer** |
| `lizard_tail` | Lizard Tail | **Shedded Tail** |
| `tungsten_rod` | Tungsten Rod | **Leadened Rod** |
| `unceasing_top` | Unceasing Top | **Perpetual Spindle** |
| `bird_faced_urn` | Bird-Faced Urn | **Raven-Beak Urn** |
| `du_vu_doll` | Du-Vu Doll | **Hexed Poppet** |
| `stone_calendar` | Stone Calendar | **Carved Sundisk** |
| `the_abacus` | The Abacus | **Bone Tally** |
| `orange_pellets` | Orange Pellets | **Saffron Pastilles** |
| `membership_card` | Membership Card | **Guild Seal** |
| `lees_waffle` | Lee's Waffle | **Honeyed Griddlecake** |
| `strange_spoon` | Strange Spoon | **Warped Ladle** |
| `sling_of_courage` | Sling of Courage | **Vanguard's Sling** |
| `bottled_flame` | Bottled Flame | **Sealed Ember** |
| `bottled_lightning` | Bottled Lightning | **Sealed Spark** |
| `bottled_tornado` | Bottled Tornado | **Sealed Gale** |
| `gold_plated_cables` | Gold-Plated Cables | **Gilded Filaments** |
| `regalite` | Regalite | **Crownstone** |
| `tough_bandages` | Tough Bandages | **Linen Wrappings** |
| `gambling_chip` | Gambling Chip | **Ivory Wager** |
| `beating_remnant` | Beating Remnant | **Throbbing Shard** |
| `necronomicon` | Necronomicon | **Grimoire of Ash** |
| `mutagenic_strength` | Mutagenic Strength | **Alchemical Tonic** |
| `odd_mushroom` | Odd Mushroom | **Pale Cap** |

---

## 5. Events (`src/data/events.ts`) — 13 Renamed (incl. Dark Souls `"Estus"`)

| ID | Old Name | New Name |
|---|---|---|
| `neows_whisper` | Neow's Whisper | **Whisper of the First Ash** |
| `living_wall` | Living Wall | **The Whispering Masonry** |
| `golden_idol` | The Golden Idol | **The Gilded Reliquary** |
| `shining_light` | Shining Light | **Pillar of Pale Fire** |
| `scrap_ooze` | Scrap Ooze | **The Rusting Mire** |
| `sssserpent` | The Sssserpent | **The Coiled Broker** |
| `forgotten_altar` | Forgotten Altar | **Desecrated Chancel** |
| `cursed_tome` | Cursed Tome | **The Chained Folio** |
| `mind_bloom` | Mind Bloom | **The Waking Dream** *(choices: "Awaken the Past", "Claim the Hoard", "Mend the Flesh")* |
| `sensory_stone` | Sensory Stone | **The Memory Monolith** *(scrub class names in text)* |
| `winding_halls` | Winding Halls | **The Paper Labyrinth** |
| `tomb_red_mask` | Tomb of Lord Red Mask | **Crypt of the Crimson Visor** |
| `estus_well` | Sunlit Estus Well | **Sunlit Ember Well** *(also rename `estus_sip` card → **Cinder Draught**)* |

---

## 6. Statuses, Keywords & Companions (`src/ui/glossary.ts`, `src/ui/screens/CombatScreen.tsx`)

| ID | Old Name | New Name |
|---|---|---|
| `metallicize` | Metallicize | **Ironclad Skin** |
| `mantra` | Mantra | **Canticle** |
| `noxious` | Noxious Fumes | **Miasma** |
| `bone_armor` | Osty Companion HP | **Marrow Companion HP** |
| `osty` | Osty | **Marrow** |
| `forge` | Sovereign Forge | **Sunforged Power** |
| `after_image` | After Image | **Phantom Veil** |
| `feel_no_pain` | Feel No Pain | **Numb to Ash** |
| `dark_embrace` | Dark Embrace | **Cinder Pact** |
| `corpse_explosion` | Corpse Explosion | **Blight Detonation** |
| `double_tap` | Double Tap | **Twin Strike Stance** |
| `echo_form` | Echo Form | **Resonant Aspect** |
| `talk_to_the_hand` | Talk to the Hand | **Open Palm** |
| `beat_of_death` | Beat of Death | **Crimson Pulse** |
| `deva` | Deva Form | **Seraphic Aspect** |
| `flame_barrier` | Flame Barrier | **Cinder Ward** |
| `bias` | Biased Cognition | **Overdrawn Mind** |
| `wraith_form` | Wraith Form | **Spectral Aspect** |
| `electro` | Electrodynamics | **Storm Conduit** |
| `mental_fortress` | Mental Fortress | **Bastion of Calm** |
| `like_water` | Like Water | **Stillness Flow** |
| `self_repair` | Self Repair | **Clockwork Mend** |
| `fan_of_knives` | Fan of Knives | **Spray of Blades** |
| `tesla_coil` | Tesla Coil | **Arc Spire** |
| `crimson_mantle` | Crimson Mantle | **Blood Shroud** |
| `crimson_mantle_stacks` | Crimson Mantle (HP Loss) | **Blood Shroud (HP Loss)** |
| `fire_breathing` | Fire Breathing | **Cinder Breath** |
| `well_laid_plans` | Well-Laid Plans | **Careful Scheme** |
| `phantasmal` | Phantasmal | **Lethal Shadow** |
| `a_thousand_cuts` | A Thousand Cuts | **Paper Cuts** |
| `infinite_blades` | Infinite Blades | **Endless Knives** |
| `tools_of_the_trade` | Tools of the Trade | **Thief's Kit** |
| `Sly` (keyword) | Sly | **Sleight** |

---

## 7. Cards (`src/data/cards.ts` & `src/data/cards/*.ts`)

### 7A. Core Prototype (`src/data/cards.ts`)
| ID | Old Name | New Name |
|---|---|---|
| `estus_sip` | Estus Sip | **Cinder Draught** |

### 7B. Ashen Knight (`src/data/cards/ironclad.ts`) — 34 Renamed
| ID | Old Name | New Name |
|---|---|---|
| `ic_body_slam` | Body Slam | **Shield Crash** |
| `ic_clothesline` | Clothesline | **Iron Lariat** |
| `ic_heavy_blade` | Heavy Blade | **Greatsword Hew** |
| `ic_iron_wave` | Iron Wave | **Steel Tide** |
| `ic_perfected_strike` | Perfected Strike | **Mastered Strike** |
| `ic_pommel_strike` | Pommel Strike | **Hilt Strike** |
| `ic_shrug_it_off` | Shrug It Off | **Brace & Draw** |
| `ic_sword_boomerang` | Sword Boomerang | **Whirling Edge** |
| `ic_true_grit` | True Grit | **Ashen Resolve** |
| `ic_twin_strike` | Twin Strike | **Double Strike** |
| `ic_wild_strike` | Wild Strike | **Reckless Strike** |
| `ic_battle_trance` | Battle Trance | **Blood Frenzy** |
| `ic_blood_for_blood` | Blood for Blood | **Vengeance Toll** |
| `ic_burning_pact` | Burning Pact | **Ember Bargain** |
| `ic_dark_embrace` | Dark Embrace | **Cinder Pact** |
| `ic_feel_no_pain` | Feel No Pain | **Numb to Ash** |
| `ic_fire_breathing` | Fire Breathing | **Cinder Breath** |
| `ic_flame_barrier` | Flame Barrier | **Cinder Ward** |
| `ic_ghostly_armor` | Ghostly Armor | **Wraith Plate** |
| `ic_hemokinesis` | Hemokinesis | **Crimson Lash** |
| `ic_infernal_blade` | Infernal Blade | **Brimstone Edge** *(scrub "Ironclad" in desc)* |
| `ic_metallicize` | Metallicize | **Ironclad Skin** |
| `ic_power_through` | Power Through | **Endure the Cut** |
| `ic_reckless_charge` | Reckless Charge | **Frenzied Lunge** |
| `ic_searing_blow` | Searing Blow | **Kindled Blow** |
| `ic_second_wind` | Second Wind | **Purging Breath** |
| `ic_seeing_red` | Seeing Red | **Crimson Surge** |
| `ic_sever_soul` | Sever Soul | **Soul Cleave** |
| `ic_spot_weakness` | Spot Weakness | **Read the Guard** |
| `ic_double_tap` | Double Tap | **Twin Strike Stance** |
| `ic_bludgeon` | Bludgeon | **Shattermaul** |
| `ic_demon_form` | Demon Form | **Fiend Aspect** |
| `ic_fiend_fire` | Fiend Fire | **Pyre Consumed** |
| `ic_limit_break` | Limit Break | **Shatter the Seal** |
| `ic_molten_fist` | Molten Fist | **Cinder Gauntlet** |
| `ic_crimson_mantle` | Crimson Mantle | **Blood Shroud** |
| `ic_tear_asunder` | Tear Asunder | **Rend Apart** |

### 7C. Hollow Thief (`src/data/cards/silent.ts`) — 40 Renamed
| ID | Old Name | New Name |
|---|---|---|
| `si_neutralize` | Neutralize | **Hamstring** |
| `si_blade_dance` | Blade Dance | **Dagger Waltz** |
| `si_cloak_and_dagger` | Cloak and Dagger | **Mantle & Knife** |
| `si_dagger_spray` | Dagger Spray | **Needle Volley** |
| `si_dagger_throw` | Dagger Throw | **Hurl Knife** |
| `si_deadly_poison` | Deadly Poison | **Viper Venom** |
| `si_dodge_and_roll` | Dodge and Roll | **Tumble Aside** |
| `si_flying_knee` | Flying Knee | **Vaulting Strike** |
| `si_piercing_wail` | Piercing Wail | **Banshee Shriek** |
| `si_poisoned_stab` | Poisoned Stab | **Blighted Thrust** |
| `si_quick_slash` | Quick Slash | **Swift Cut** |
| `si_sneaky_strike` | Sneaky Strike | **Cutthroat Strike** |
| `si_sucker_punch` | Sucker Punch | **Cheap Shot** |
| `si_leading_strike` | Leading Strike | **Opening Strike** |
| `si_flick_flack` | Flick-Flack | **Feint & Slash** |
| `si_all_out_attack` | All-Out Attack | **Reckless Flurry** |
| `si_bouncing_flask` | Bouncing Flask | **Shattering Phial** |
| `si_calculated_gamble` | Calculated Gamble | **Loaded Deal** |
| `si_crippling_cloud` | Crippling Cloud | **Blight Mist** |
| `si_endless_agony` | Endless Agony | **Lingering Sting** |
| `si_escape_plan` | Escape Plan | **Slip Away** |
| `si_eviscerate` | Eviscerate | **Gutting Flurry** |
| `si_heel_hook` | Heel Hook | **Ankle Sweep** |
| `si_infinite_blades` | Infinite Blades | **Endless Knives** |
| `si_leg_sweep` | Leg Sweep | **Low Trip** |
| `si_masterful_stab` | Masterful Stab | **Unscathed Thrust** |
| `si_noxious_fumes` | Noxious Fumes | **Miasma** |
| `si_riddle_with_holes` | Riddle with Holes | **Fivefold Puncture** |
| `si_well_laid_plans` | Well-Laid Plans | **Careful Scheme** |
| `si_a_thousand_cuts` | A Thousand Cuts | **Paper Cuts** |
| `si_after_image` | After Image | **Phantom Veil** |
| `si_bullet_time` | Bullet Time | **Stopped Heartbeat** |
| `si_corpse_explosion` | Corpse Explosion | **Blight Detonation** |
| `si_die_die_die` | Die Die Die | **Final Slaughter** |
| `si_glass_knife` | Glass Knife | **Obsidian Shard** |
| `si_grand_finale` | Grand Finale | **Curtain Call** |
| `si_malaise` | Malaise | **Withering Hex** |
| `si_phantasmal_killer` | Phantasmal Killer | **Lethal Shadow** |
| `si_storm_of_steel` | Storm of Steel | **Hail of Blades** |
| `si_tools_of_the_trade` | Tools of the Trade | **Thief's Kit** |
| `si_wraith_form` | Wraith Form | **Spectral Aspect** |
| `si_fan_of_knives` | Fan of Knives | **Spray of Blades** |

*(Also scrub `"Silent"` in `si_distraction` description.)*

### 7D. Clockwork Relic (`src/data/cards/defect.ts`) — 28 Renamed
| ID | Old Name | New Name |
|---|---|---|
| `df_dualcast` | Dualcast | **Twin Discharge** |
| `df_ball_lightning` | Ball Lightning | **Arc Sphere** |
| `df_beam_cell` | Beam Cell | **Lens Flare** |
| `df_charge_battery` | Charge Battery | **Wind the Spring** |
| `df_cold_snap` | Cold Snap | **Rime Bite** |
| `df_compile_driver` | Compile Driver | **Catalog Pulse** |
| `df_go_for_the_eyes` | Go for the Eyes | **Blinding Spark** |
| `df_hologram` | Hologram | **Mirage Recall** |
| `df_steam_barrier` | Steam Barrier | **Venting Shield** |
| `df_sweeping_beam` | Sweeping Beam | **Arcing Ray** |
| `df_turbo` | TURBO | **Overwind** |
| `df_auto_shields` | Auto-Shields | **Clockwork Ward** |
| `df_boot_sequence` | Boot Sequence | **First Chime** |
| `df_capacitor` | Capacitor | **Relic Vessel** |
| `df_defragment` | Defragment | **Align the Gears** |
| `df_doom_and_gloom` | Doom and Gloom | **Umbral Surge** |
| `df_ftl` | FTL | **Flash Step** |
| `df_rip_and_tear` | Rip and Tear | **Rending Claws** |
| `df_self_repair` | Self Repair | **Clockwork Mend** |
| `df_reinforced_body` | Reinforced Body | **Riveted Hull** |
| `df_all_for_one` | All for One | **Converge All** |
| `df_biased_cognition` | Biased Cognition | **Overdrawn Mind** |
| `df_core_surge` | Core Surge | **Dynamo Pulse** |
| `df_electrodynamics` | Electrodynamics | **Storm Conduit** |
| `df_hyperbeam` | Hyperbeam | **Solar Discharge** |
| `df_meteor_strike` | Meteor Strike | **Starfall Strike** |
| `df_echo_form` | Echo Form | **Resonant Aspect** |
| `df_thunder_strike` | Thunder Strike | **Tempest Strike** |
| `df_tesla_coil` | Tesla Coil | **Arc Spire** |
| `df_cryo_lock` | Cryo Lock | **Permafrost Seal** |

### 7E. Blind Cantor (`src/data/cards/watcher.ts`) — 25 Renamed
| ID | Old Name | New Name |
|---|---|---|
| `wa_bowling_bash` | Bowling Bash | **Sweeping Blow** |
| `wa_crush_joints` | Crush Joints | **Shatter Knees** |
| `wa_cut_through_fate` | Cut Through Fate | **Sever the Thread** |
| `wa_empty_body` | Empty Body | **Still Form** |
| `wa_empty_fist` | Empty Fist | **Still Strike** |
| `wa_flurry_of_blows` | Flurry of Blows | **Cadence Strikes** |
| `wa_flying_sleeves` | Flying Sleeves | **Censer Whip** |
| `wa_just_lucky` | Just Lucky | **Charmed Glance** |
| `wa_pressure_points` | Pressure Points | **Nerve Seal** |
| `wa_sash_whip` | Sash Whip | **Ribbon Lash** |
| `wa_carve_reality` | Carve Reality | **Etch the World** |
| `wa_deceive_reality` | Deceive Reality | **Veil the World** |
| `wa_empty_mind` | Empty Mind | **Still Thought** |
| `wa_fear_no_evil` | Fear No Evil | **Unflinching Gaze** |
| `wa_inner_peace` | Inner Peace | **Quiet Cloister** |
| `wa_like_water` | Like Water | **Stillness Flow** |
| `wa_mental_fortress` | Mental Fortress | **Bastion of Calm** |
| `wa_sands_of_time` | Sands of Time | **Ebbing Hourglass** |
| `wa_signature_move` | Signature Move | **Solemn Rite** |
| `wa_wheel_kick` | Wheel Kick | **Crescent Kick** |
| `wa_spirit_shield` | Spirit Shield | **Choir Aegis** |
| `wa_talk_to_the_hand` | Talk to the Hand | **Open Palm** |
| `wa_deva_form` | Deva Form | **Seraphic Aspect** |
| `wish_plated_armor` | Live Forever | **Oath of Stone** |
| `wish_strength` | Become Almighty | **Oath of Iron** |
| `wish_souls` | Fame & Fortune | **Oath of Gold** |

### 7F. Ossuary Binder (`src/data/cards/necrobinder.ts`) — 10 Renamed
| ID | Old Name | New Name |
|---|---|---|
| `nb_blight_strike` | Blight Strike | **Rot Strike** |
| `nb_bone_shards` | Bone Shards | **Marrow Splinters** |
| `nb_grave_warden` | Grave Warden | **Crypt Keeper** |
| `nb_soul_storm` | Soul Storm | **Wraith Tempest** |
| `nb_osty_bite` | Osty's Bite | **Marrow's Bite** |
| `nb_graveblast` | Graveblast | **Tomb Burst** |
| `nb_grim_toll` | Grim Toll | **Knell of Ash** |
| `nb_osty_rampage` | Osty's Rampage | **Marrow's Rampage** |
| `nb_plague_bell` | Plague Bell | **Blight Tolling** |
| `nb_end_of_days` | End of Days | **Final Vespers** |
| `nb_times_up` | Time's Up | **Toll Paid** |

*(Also replace `"Osty"` → `"Marrow"` in `nb_bodyguard` and `nb_unleash` descriptions.)*

### 7G. Gilded Sovereign (`src/data/cards/regent.ts`) — 4 Renamed + Flavor Scrub
| ID | Old Name | New Name |
|---|---|---|
| `rg_falling_star` | Falling Star | **Cinder Comet** |
| `rg_gathering_light` | Gathering Light | **Kindling Aura** |
| `rg_royal_decree` | Royal Decree | **Gilded Edict** |
| `rg_imperial_march` | Imperial March | **Sovereign Advance** |

*(Also replace `"Sovereign Blade"` → `"Sunforged Blade"` in `regent.ts` & `colorless.ts` descriptions.)*

### 7H. Special, Colorless & Curses (`src/data/cards/colorless.ts`) — 13 Renamed
| ID | Old Name | New Name |
|---|---|---|
| `sovereign_blade` | Sovereign Blade | **Sunforged Blade** |
| `cl_apotheosis` | Apotheosis | **Gilded Ascension** |
| `cl_bandage_up` | Bandage Up | **Bind Wounds** |
| `cl_dark_shackles` | Dark Shackles | **Shadow Fetters** |
| `cl_dramatic_entrance` | Dramatic Entrance | **Sudden Ambush** |
| `cl_flash_of_steel` | Flash of Steel | **Glint of Iron** |
| `cl_good_instincts` | Good Instincts | **Wary Guard** |
| `cl_hand_of_greed` | Hand of Greed | **Gilded Grasp** |
| `cl_master_of_strategy` | Master of Strategy | **Tactician's Folio** |
| `cl_swift_strike` | Swift Strike | **Fleet Strike** |
| `ascenders_bane` | Ascender's Bane | **Pilgrim's Burden** |
| `necronomicurse` | Necronomicurse | **Ashbound Curse** |
