# 三国杀 Classic (Standard + 风林火山) — Offline DOS & Linux Edition

Offline Classic Three Kingdoms Kill (**三国杀** — Standard + **风 / 林 / 火 / 山** expansions) built in C++17 for **DOSBox Pure (800×600 SVGA, zero-JIT iPad friendly)** and **Linux native (SDL2)**.

## Features
- **Classic Ruleset:** Standard + 风 / 林 / 火 / 山 generals, standard + EX + military-clash (军争) deck cards (杀/火杀/雷杀/闪/桃/酒, 锦囊, 武器/防具/坐骑).
- **Game Modes:** 5-Player Identity (1主1忠2反1内) and 8-Player Identity (1主2忠4反1内).
- **3-Layer Offline Tactical AI:**
  1. Probabilistic identity deduction (hostility/support tracking).
  2. Exact range/horse/kill-shot/bounty utility scoring & card sequencing.
  3. Per-general skill heuristics (司马懿/张角 retrial, 郭嘉遗计, 刘备仁德, 孙权制衡, 貂蝉离间, 诸葛亮观星, etc.).
- **Bilingual UI:** Simplified Chinese (default) + English toggle.
- **No-JIT DOSBox Pure Optimized:** Locked 800×600 16bpp LFB, dirty-frame rendering, live hardware-feel cursor, PC Speaker SFX, crisp pre-baked CJK+Latin bitmap fonts.

## Building
```bash
# Linux native build + selftest
bash mods_WIP/sanguosha/build.sh --linux

# DOSBox Pure 32-bit DJGPP build (.zip in release/)
bash mods_WIP/sanguosha/build.sh --dos

# Both
bash mods_WIP/sanguosha/build.sh --all
```

## Changelog
### v0.3.41
- **Audit Pass Fixes (Crash Guards, ZuoCi/ZhouTai Cleanup, Rule Precision, Human Prompts & Logging):**
  - **Critical:** Added hand-index bounds checks in `activateSkillInternal()` for all hand-only skills (`RenDe`, `QingNang`, `FanJian`, `JieYin`, `ZhiJian`, `TianYi`) and cleared `selectedHand_` on `activeSkill_` toggle; added `setZuoCiMask()` to discard `周泰` `buquCards` and trigger `handleDying()` when `左慈` switches away from `周泰` at `hp <= 0`.
  - **Officer, Card & Game Rules:** Tightened `贾诩【完杀】` strictly to the dying hero (`s == v`); fixed `姜维【志继】` `maxHp` decrement timing before the human `+1 HP` prompt; fixed `resumePendingResolution()` to resume `runEndPhase()` after `董卓【崩坏】` dying rescue; enabled black equipment cards in `张角【鬼道】` retrial; updated `董卓【暴虐】` to trigger per 1 damage dealt with interactive human Qun prompt (`BaoNueJudge`); allowed 2nd `八卦阵` / `【八阵】` judgment after playing 1 Dodge from hand vs 2-Dodge Slashes (`吕布`/`董卓`); fixed `蔡文姬【悲歌】` Club mixed hand+equip discard double-triggering `邓艾【屯田】`; fixed `鲁肃【缔盟】` human exact-count check and `陆逊【连营】` on non-empty swap; fixed `卧龙诸葛【火计】` self-target highlight with 1 hand card.
  - **Human Interactive Prompts & UI:** Added human prompts for `张合【巧变】` (Draw & Discard) and `鲁肃【好施】` (>5 hand split); upgraded `左慈【化身】` prompt with free-pick `Next` cycling across 3+ incarnations; fixed `丈八蛇矛` + `关羽` equip-chip selection guard in `RespondSlash`; updated 2-step target highlights for `【借刀杀人】` and `【驱虎】`.
  - **Logging:** Logged virtual Slash conversions before mutating `card.kind` (`BladeChase`, `CollateralSlash`, `TiaoXin`, `LuanWu`); added `FireAttack` empty-hand fizzle log and `AmazingGrace` leftover discard + `formatCardShort` pick logs; aligned `涅槃` ZH/EN, added `"thunder"` to EN `Lightning`, added `(HP:X/Y)` to `崩坏`, and eliminated redundant `悲歌` Club equip self-discard logs.

### v0.3.40
- **Audit Pass Fixes (Rules, UI Parity, Human Prompts, Lord Skill & Logging):**
  - **Critical & UI Parity:** Fixed human `二张【固政】` prompt being wiped by `runEndPhase()`; added clickable Equipment-zone card selection (`kEquipIdx*`) with golden highlight in both inline seat strips and expanded drawers; fixed `TiaoXinSlash`/`DuelStep`/`CollateralSlash` `takeCardAtIndex` OOB and added AI `RespondSlash` equip fallback; enabled UI 2nd-target selection for `【借刀杀人】`, `【驱虎】`, and `【丈八蛇矛】+天义` plus self-targeting for `【火攻】`/`【铁索连环】`; added seat status chips for `周泰` `不屈` ranks, `邓艾` `田xN`, and `左慈` `化身:XX`.
  - **Officer, Card & Game Rules:** Fixed `贾诩【完杀】` (allows `贾诩` himself to save allies) and `【帷幕】` skipping black `【闪电】` rotation; fixed human `姜维【志继】` not re-entering `runStartPhase()` for same-turn `观星`; fixed `方天画戟` false trigger on 0-hand equip Slashes; added 2-card `丈八蛇矛` support in `LuanWuSlash`/`TiaoXinSlash`; fixed `邓艾【屯田】` on off-turn Judgment-zone loss and batched Lord-kills-Loyalist equip wipe; added `董卓` Lord skill `【暴虐】`; fixed `小乔【红颜】` in `IronChain`/`SavageAssault` vs `帷幕` and 3 AI heuristics; allowed equips in `鲁肃【缔盟】` and resumed `LiuLiChoice`; prioritized `董卓` junk Spades before `【桃】` on dying self-save; prevented `借刀杀人` card loss on `victim < 0`; fixed `周泰【不屈】` + `蔡文姬【断肠】` 0-HP stuck state; reset skill scratch state in `startNewGame()`; set `离间` virtual Duel suit to `Suit::None`.
  - **Human Interactive Prompts:** Added human prompts for `贯石斧`, `青龙偃月刀`, `雌雄双股剑`, `祝融【烈刃】`, `蔡文姬【悲歌】`, and `左慈【化身】` (Start & End phase switching).
  - **Logging Comprehensiveness:** Logged conversion responses with exact source card + virtual card (`将 X 当【桃】/【酒】/【杀】/【闪】`), added `formatCardShort` suit/rank on public played/discarded cards, added `许褚【裸衣】` draw log, enriched `魂姿`/`志继`/`断肠` logs, and unified EN `Eight Diagrams` naming.

### v0.3.39
- **Game Rules, Card Rules, Officer Rules, Parity & Logging Audit Fixes:**
  - **Game & Card Rules:** Fixed `铁索连环` propagation order (turn order from `currentSeat_`) and prevented unchaining `小乔` before `天香`; cleared `青釭剑` `ignoreArmor` on `天香` redirect; clamped `天香` draw to `max(0, maxHp - hp)`; moved `古锭刀` empty-hand check to `onSlashHit`; enforced `太史慈` `天义` clash loss (`slashLimit == 0`) over `诸葛连弩`; prevented self-targeted last-card `火攻` fizzle; added `丈八蛇矛` support for `RespondSlash` (human + AI); added `朱雀羽扇` ally-safe AI logic + human prompt; unified `小乔` `红颜` (`effectiveSuit`/`effectiveIsRed`/`effectiveIsBlack`) across `帷幕`, `仁王盾`, `丈八蛇矛`, `反间`, `天香`, `火攻`, and all skills.
  - **Officer Rules & Missing Skills:** Added `邓艾` `凿险` awakening at 3 Fields (removed 6-Field cap) + batched off-turn `屯田` loss; added `荀彧` `驱虎`, `董卓` `肉林`, `贾诩` `乱武`, `夏侯渊` `神速` phase-2, and `左慈` `新生` + real 2-card incarnation pool (excluding active/awakening/limited generals); moved `孙策` `激昂` before `刘禅` `享乐`; kept `周泰` `不屈` at `hp <= 0` (0 hand limit); moved `刘禅` `放权` discard to End Phase; added `典韦` `强袭` 1-HP/weapon choice, `董卓` `崩坏` choice, `姜维` `志继` choice, `于吉` `蛊惑` self-cast choice; made `鲁肃` `好施` & `二张` `固政` optional; removed `甄姬` `洛神` 4-card cap; fixed `曹操` `奸雄` to reclaim both physical cards on `丈八蛇矛` & `乱击`; fixed `张角` `雷击` Round-1 blind strike (`bestScore > 0.0f`).
  - **Equipment-Zone Support & Human Parity:** Added `kEquipIdx*` support so equipped cards work in `武圣`, `断粮`, `奇袭`, `国色`, `流离`, `急救`, `制衡`, `离间`, `强袭`, and `神速(2)`; added interactive human prompts for `方天画戟`, `雷击`, `好施`, `固政`, `崩坏`, `志继`, `涅槃`, `朱雀羽扇`, `寒冰剑`, `强袭`, `放权`, `神速(2)`, `蛊惑`, and `乱武`.
  - **Logging & Bilingual Consistency:** Added Draw Phase log, exact discarded cards in `英魂`/`刚烈`/`缔盟`/`制衡`/`巧变`/`悲歌`/`天香`, returned card & player in `固政`, full `不屈` reveal/heal logs, fixed `闪电` target seat, and aligned EN skill names (`[Guicai]`, `[Retaliate]`, `[See Through]`, `[Lament]`, `[Nirvana]`, `[Roar]`, `[Ambush]`, `[Cut Supply]`, `[Rapid Raid]`, `[Arrow Rain]`, `[Fierce Push]`, `[Green Bag]`).

### v0.3.38
- **Bug Fix (`XiaoQiao` `【红颜】` + Human `【火攻】`):**
  - Applied `XiaoQiao` `【红颜】` (Spade treated as Heart) to human `SkillPromptId::FireAttackDiscard` eligibility (`canSelectCardForPrompt`) and pre-prompt match checks in `NullifyAction::FireAttack` and `SkillPromptId::FireAttackShow`, matching AI `aiPickFireAttackDiscard` behavior.

### v0.3.37
- **Interactive Human Prompts (Pass 2 — Unified `PromptKind::SkillChoice`):**
  - Added unified `PromptKind::SkillChoice` + `GameEngine::humanRespondSkillChoice()` covering 15 high-impact triggers previously auto-resolved for human players:
    - **Phase / Turn Triggers:** 孙坚/觉醒孙策 `英魂` (target + dual draw/drop mode), 夏侯渊 `神速` (target), 孟获 `再起`, 颜良文丑 `双雄`, 张辽 `突袭` (1–2 targets), 许褚 `裸衣`, 曹仁 `据守`.
    - **Combat / Victim / Post-Damage Triggers:** 刘禅 `享乐` (discard Basic card or cancel Slash), 小乔 `天香` (discard Heart/Spade + target to redirect damage), 夏侯惇 `刚烈` (discard 2 cards or take 1 damage), 荀彧 `节命` (target per damage point), 曹丕 `放逐` (target to flip & draw), 姜维 `挑衅` (play Slash or lose 1 card), 周瑜 `反间` (4-suit guess), and `火攻` (defender reveals chosen card; attacker chooses matching-suit discard or skips).
  - Synced card dimming (`canSelectCardForPrompt()`), target highlighting (`prompt_.validTargets`), and bilingual action-bar buttons in `ui.cpp`.

### v0.3.36
- **Judge Phase Re-entrancy & ZuoCi Logging Fixes:**
  - Guarded `GameEngine::runJudgePhase()` with `judgeSeat = currentSeat_` and `phase_ == TurnPhase::Judge && currentSeat_ == judgeSeat` so re-entrant `resumePendingResolution()` calls after `lightningPassedToSelf_` + another delayed trick never unwind into a stale outer judge loop.
  - Replaced the last 11 hardcoded general names (`红颜`/`享乐`/`天香`/`狂骨`/`悲歌`/`放逐`/`行殇`/`断肠`) in `engine.cpp` with `actorZh()`/`actorEn()` for accurate `左慈` incarnation logging.

### v0.3.35
- **Rules, Cards & Logging Audit Fixes (7 HIGH + 14 MEDIUM):**
  - **Game Rules:** Fixed 周泰 `不屈` dying rescue (`healPlayer()` pops duplicate `buquCard` and restores `hp = 1` when remaining ranks are unique); fixed 董卓 `崩坏` End-Phase re-entry loop (`endPhaseDone_` + `TurnPhase::End` drain handling); fixed `lightningPassedToSelf_` so remaining `乐不思蜀`/`兵粮寸断` in `judgeZone` still resolve; converted virtual Slash cards (`武圣`/`龙胆`/`蛊惑`) in `CollateralSlash` & `挑衅`; fixed 陆逊 `连营` + `方天画戟` (`wasLastHandCard`) and `天义` + `方天画戟` 4-target cap/log; guarded `青龙偃月刀` chase against 诸葛亮 `空城`; prevented 孙策 `激昂` from drawing per target on multi-target Red Slashes; triggered `连营` on Lord killing Loyalist & `屯田` on `缔盟` swap; fixed AI `双雄` Red Duel suit vs 贾诩, `aiWantsCounterNullify` coverage, and `小乔` `红颜` in `火攻` show-card evaluation.
  - **Card Rules:** Fixed human `借刀杀人` (`Collateral`) unarmed 2nd-target validation & pre-discard victim guard; enabled self-targeting for `铁索连环` & `火攻`; allowed `贯石斧` to discard non-weapon equips; deduplicated `humanDiscardCards` indices; fixed `骅骝` (+1 Horse) deck suit to `♦K`.
  - **Logging Comprehensiveness:** Added Discard Phase logs (AI & human), `英姿`/`反馈`/`猛进` & all 13 conversion skill logs with source cards, target-seat info on `无懈可击` cancellations, card/suit/target details across `反间`/`突袭`/`巧变`/`奸雄`/`再起`/`贯石斧`/`雌雄双股剑`/`悲歌`/`青囊`/`结姻`/`离间`, consistent `Snatch`/`Dismantle` `judgeZone` naming, all-AI battle-start log, and replaced 30+ hardcoded general names with `actorZh()`/`actorEn()` so 左慈 incarnations log accurately.

### v0.3.34
- **Deep Officers & Cards Audit Fixes (CRITICAL/HIGH/MEDIUM/LOW):**
  - **Cards — Critical Fixes:** Fixed 2-player 2-Lightning infinite recursion / stack-overflow crash (`lightningPassedToSelf_`); implemented full **借刀杀人 (`Collateral`)** 2nd-target Slash-or-surrender-weapon flow (`PendingResolution::Type::CollateralSlash`); implemented all 5 missing weapons (**雌雄双股剑**, **寒冰剑**, **贯石斧**, **青龙偃月刀**, **方天画戟**).
  - **Cards — High/Medium Fixes:** Added `Suit::None` colorless virtual cards for **丈八蛇矛** (combined color + `targetSeat2`) & **神速**; added per-seat `无懈可击` check to **五谷丰登**; raised Nullification chain cap from 2 to 8; **朱雀羽扇** now converts against chained targets; **八卦阵** judges up to `dodgesNeeded` times vs 吕布 `无双`; Lord killing Loyalist triggers `onLoseEquip()`; disallowed Black **闪电** self-placement on 贾诩 (`帷幕`).
  - **Officers — Critical/High/Medium Fixes:** Fixed inverted `JudgeReason::Thunder` retrial polarity for 张角/司马懿 + allowed counter-retrials; fixed 颜良文丑 `双雄` vs 贾诩 `帷幕`; fixed 貂蝉 `离间` vs 诸葛亮 `空城` + 孙策 `激昂`; added 太史慈 `天义` clash-loss `slashLimit = 0` penalty; fixed 周泰 `不屈` multi-damage draw count & `healPlayer()` no-double-dip; fixed 黄月英 `集智` on `铁索连环` recast; added 董卓 `酒池` dying self-rescue & `崩坏` 1-HP loss; restricted `反馈`/`猛进`/`挑衅`/`烈刃`/`寒冰剑` from targeting `judgeZone`; gated 刘禅 `放权` on `!playedCardThisTurn`; fixed 于吉 `蛊惑` Heart->Peach, 邓艾 `急袭` suit, 小乔 `红颜` in `火攻`, 吕蒙 `克己` Duel Slash, 陆逊 `连营` after `缔盟`, 左慈 initial mask, 黄忠 `烈弓` own-turn, and 蔡文姬 `悲歌` Club lowest-keep/equip discard.

### v0.3.33
- **Pass 1 QA Fixes (6 bugs resolved):**
  - **夏侯渊 `【神速】`:** Advance `phase_ = TurnPhase::Play` before executing virtual Slash so `resumePendingResolution()` never re-enters `runJudgePhase()` multiple times per turn.
  - **太史慈 `【天义】`:** Queue 2nd Slash target via `PendingResolution::Type::DeferredSlash` underneath target 1 (preserving `wineActive`) so human prompts on target 1 never corrupt `resStack_` or skip target 2.
  - **于吉 `【蛊惑】`:** Validate Slash range & `空城` via `hasValidTarget()` before removing the Heart card.
  - **小乔 `【红颜】`:** Preserve original Spade card for `discardCard()` / 郭嘉 `【天妒】` instead of permanently mutating deck cards to Heart.
  - **周泰 `【不屈】` & 张角 `【雷击】`:** Route `白银狮子` unequip heal through `healPlayer()` to pop `buquCards`; unify Slash `八卦阵` Thunder through `triggerZhangJiaoThunder()`; filter AI 姜维 `【挑衅】` by `distance(i, seat) <= attackRange(i)`.

### v0.3.32
- **All 57 Generals Complete — Pass 1 (12 missing skills implemented + 13 rule bugs fixed):**
  - **Implemented 12 missing skills:** 夏侯渊 `【神速】`, 曹仁 `【据守】`, 于吉 `【蛊惑】` (`ActiveSkillId::GuHuo` + Heart responses), 颜良文丑 `【双雄】` (`ActiveSkillId::ShuangXiong`), 张郃 `【巧变】` (Draw/Discard skip), 刘禅 `【享乐】` + `【放权】` (`ActiveSkillId::FangQuan` + extra turn), 张昭张纮 `【直谏】` (`ActiveSkillId::ZhiJian`) + `【固政】`, 孟获 `【再起】`, 祝融 `【烈刃】`, 蔡文姬 `【悲歌】`.
  - **Fixed 13 rule bugs:** 大乔 `【流离】` excludes empty-handed 诸葛亮 `【空城】`; 姜维 `【挑衅】` range check + Slash-or-discard; 小乔 `【红颜】` Spades=Hearts in all judgments; 张角 `【雷击】` triggers on `【万箭齐发】` Dodge & targets hostile enemy; 周泰 `【不屈】` pops `buquCards` on heal; 庞统 `【涅槃】` discards equips & `judgeZone`; 荀彧 `【节命】` triggers per 1 dmg; 貂蝉 `【离间】` respects 吕布 `【无双】`; 太史慈 `【天义】` `+1` Slash target (engine, AI & UI); 郭嘉 `【遗计】` distributes surplus to allies; 庞德 `【猛进】` triggers on `【八卦阵】` dodge; 孟获 `【祸首】` credited as `【南蛮入侵】` source & 祝融 `【巨象】` claims `【南蛮入侵】`; 董卓 `【崩坏】` `-1 maxHp` at 1 HP.

### v0.3.31
- **大乔 `【流离】` (Exile) implemented (`src/engine.h`, `src/engine.cpp`, `src/ui.cpp`):**
  - Added `PromptKind::RespondLiuLi`, `PendingResolution::Type::LiuLiChoice`, `validLiuLiTargets()`, `humanRespondLiuLi()`, and `resolveSlashAfterLiuLi()` so Da Qiao (human or AI) can discard 1 hand card when targeted by `【杀】` to redirect it to another player in her attack range, with card-pass animation and UI target highlighting (`流 离`/`Exile` + `跳 过`/`Skip`).

### v0.3.30
- **`【铁索连环】` target validation (`src/engine.cpp`):** Validated `targetSeat >= 0` against `validTargetsForCard()` inside `canPlayCard()` for `CardKind::IronChain` (preserving 0-target Recast when `targetSeat < 0`) and rejected malformed `targetSeat < 0 && targetSeat2 >= 0` calls in `humanPlayCard()`.

### v0.3.29
- **Full-Codebase Audit Fixes (8 bugs fixed across Engine, AI, UI, and DOS shim):**
  - **Human `【无懈可击】` prompt (`src/engine.h`, `src/engine.cpp`, `src/ui.cpp`):** Replaced synchronous `checkNullification()` with `PendingResolution::Type::NullifyCheck` and wired `PromptKind::RespondNullify` so human players are prompted to play/skip `【无懈可击】` (and Wolong Zhuge `【看破】`) instead of AI auto-spending their cards.
  - **Jiang Wei `【志继】` / Sun Ce `【魂姿】` HP clamp (`src/engine.cpp`):** Clamped `p.hp = std::min(p.hp, p.maxHp)` on awakening so HP never exceeds `maxHp`.
  - **Loyalist endgame role-counting (`src/ai.cpp`, `src/engine.cpp`):** Counted a living Loyalist toward `knownLoyalists` in `smartHostility()`, `hostilityScore()`, and `isFriendlyGuess()`, eliminating the Renegade-`【仁德】` endgame stall.
  - **DOS `RGB565` color modulation (`src/dos/dos_sdl.cpp`):** Applied `SDL_SetTextureColorMod` on modulated `RGB565` textures so unusable hand cards properly dim on DOS while keeping the unmodulated `memcpy`/copy fast path untouched.
  - **`【铁索连环】` / `【连环】` fixes (`src/engine.cpp`, `src/ai.cpp`, `src/ui.cpp`):** Enforced Jia Xu `【帷幕】` black-trick immunity and non-duplicate targets; enabled the Recast button and 1–2 target selection for human `【铁索连环】`.
  - **Xiao Qiao `【天香】` (`src/engine.cpp`):** Redirects before Xiao Qiao's own armor modifiers and defers the `【天香】` card draw into `PostDamage` so redirected targets who survive dying still draw cards.
  - **UI & `【闪电】` polish (`src/ui.cpp`, `src/engine.cpp`):** Victory/Defeat SFX now plays on human-triggered `GameOver`; hidden `btnLang_`/`btnMute_` are disabled on `PickGeneral`; Zuo Ci's active skill tooltip shows his current `化身` mask skill; `passLightningToNext()` skips seats already holding `【闪电】`.

### v0.3.28
- **QA Bugfix (`src/engine.h`, `src/engine.cpp`, `src/ui.h`, `src/ui.cpp`):**
  - Added explicit `bool isNullify` to `CardPassEvent` / `CardPassAnim` so Wolong Zhuge's `【看破】` black-card Nullification also renders with the cyan-gold Nullification trajectory and arrival ring.

### v0.3.27
- **Multi-Phase `【无懈可击】` Card-Pass Animation (`src/engine.h`, `src/engine.cpp`, `src/ui.h`, `src/ui.cpp`):**
  - Replaced the single-slot `lastPass_` buffer with a FIFO `cardPassQueue_` (`cardPassSeq_`) and sequential UI playback queue (`passQueue_`) so multi-card resolutions animate in order instead of overwriting earlier cards.
  - Updated `checkNullification()` so `【无懈可击】` animates from the nullifier to the trick's caster (A) — and counter-`【无懈可击】` animates to the previous nullifier — after the original trick card (A → B) finishes flying, with a distinct opaque cyan-gold trajectory line and arrival ring.
  - Paced AI stepping to wait for queued multi-phase animations to finish before advancing to the next turn step (never blocking human input or `fastMode`).

### v0.3.26
- **QA Bugfixes (`src/engine.h`, `src/engine.cpp`, `src/ui.h`, `src/ui.cpp`):**
  - Fixed unusable hand cards being painted over by an opaque box: now dims unusable cards cleanly via muted parchment/border + `SDL_SetTextureColorMod` on card artwork (zero alpha-blend, full artwork/text visibility).
  - Added explicit `bool toEquip` flag on `CardPassEvent` / `CardPassAnim` and wired `syncCardPassAnim()` so equipment plays reliably animate to `seatEquipRect` while self-retrial/self-nullify/self-save/self-chain cleanly animate to the common discard area.
  - Replaced full-rect drop shadows in `drawCardWidget()` and `drawCardPassAnim()` with non-overlapping right+bottom L-strips.

### v0.3.25
- **Zero Alpha-Blend Retro DOS UI & Latency Optimization (`src/ui.cpp`, `src/ui.h`, `src/main.cpp`):**
  - Removed all `SDL_BLENDMODE_BLEND` UI fills/lines/veils in favor of crisp opaque retro DOS beveled panels, raised buttons, and 2–3px solid drop-shadow L-strips (keeping all painted card art, general portraits, backgrounds, and emblems untouched).
  - Precomputed and cached `PickGeneral` wrapped text lines and keyword hitboxes (`CachedPickCard`), eliminating per-pixel text wrapping and 120-keyword scans on hover.
  - Coalesced `SDL_MOUSEMOTION` events in `main.cpp` to run hover hit-testing at most once per frame.
- **Equipment Card-Pass Animation (`src/engine.cpp`, `src/ui.cpp`):**
  - Equipping a Weapon/Armor/Horse now animates from the player (human hand bar or AI portrait) directly into that player's equipment area (`seatEquipRect`) instead of the common discard pile.

### v0.3.24
- **QA Bugfixes (`src/engine.cpp`, `src/ai.cpp`):**
  - Fixed Renegade `isFriendlyGuess()` so Renegade still protects/saves the Lord while any Loyalist is alive (`rebelsLeft > 0 || aliveCount() > 2`), only flipping against the Lord in true 1v1; also ensured AOE (`SavageAssault`/`ArcheryAttack`/`LuanJi`) never scores `smartHostility < 0.0f` targets positively.
  - Fixed `aiPickXunYuTarget()` to apply the authentic 5-card `【节命】` cap (`std::min(5, maxHp)`) so Xun Yu never wastes `【节命】` on a 5-hand `maxHp > 5` ally (e.g., Lord Dong Zhuo).

### v0.3.23
- **Audit #1 — Complete Resolution Logging & Clean Card-Pass Animations (`src/engine.h`, `src/engine.cpp`):**
  - Decoupled card-fly animations from `addLog()` into explicit `emitCardPass()` calls so equip swaps, judgments, and non-card logs (`handleDeath`, `【放逐】`, `【天香】`, `【断肠】`, `【英魂】`) never swallow or spoof card animations.
  - Logged `【无懈可击】` target trick, counter-nullification (`反【无懈可击】`), final cancellation, and `【闪电】` pass-on; logged `【铁索连环】` chain-damage propagation.
  - Added missing logs for hero skills (`【强袭】`, `【集智】`, `【狂骨】`, `【激昂】`, `【节命】` + 5-card cap, `【行殇】`, `【好施】`, `【刚烈】` miss/discard, `【反间】` miss + smart suit guess, `【天义】` ranks/loss, `【不屈】` rank/duplicate, `【屯田】` miss, `【志继】`, `【苦肉】`, `【仁德】`, `【青囊】`, `【结姻】`, `【挑衅】`, `【离间】`, `【缔盟】`, `【放逐】`, `【天香】`) and equipment triggers (`【麒麟弓】`, `【古锭刀】`, `【朱雀羽扇】`, `【藤甲】`, `【白银狮子】`).
  - Fixed log ordering (`onLoseEquip()` after steal/equip/Collateral), real card names on human dying save / converted Dodge, EN elemental damage types, and `【青釭剑】` `ignoreArmor` bypass in `dealDamage()`.
- **Audit #2 — Stronger Tactical & Strategic AI (`src/ai.cpp`, `src/engine.cpp`):**
  - Replaced fragile `strcmp("Shortage")` with `JudgeReason` enum so Sima Yi `【鬼才】` and Zhang Jiao `【鬼道】` retrial `【兵粮寸断】` properly.
  - Fixed Renegade endgame (eliminates Loyalists before killing Lord instead of handing victory to dead Rebels) and removed hidden-role peeking (`deadRebels` public counting).
  - Fixed dead/broken AI skills: Dong Zhuo `【酒池】` now fires before `【杀】`, Cao Cao `【奸雄】` sells blood on `【南蛮入侵】`, Pang Tong `【连环】` chains enemies, Sun Quan `【制衡】` preserves immediately playable power cards, Yuan Shao `【乱击】` uses weighted AOE safety, Hua Tuo `【青囊】` won't discard Peach/Nullification, Lu Meng respects `【克己】`, and Xu Chu `【裸衣】` checks target range & safety.
  - Added `【白银狮子】` swap-before-Peach, prevented `【顺手牵羊】`/`【过河拆桥】` from curing enemy judgeZone or wounded Silver Lion, added same-range weapon & fire-aware `【藤甲】` upgrades, upgraded `【无懈可击】`/`【五谷丰登】`/role-belief tracking, and protected unrevealed 1-HP Loyalists from Lord anti-stall.

### v0.3.22
- **Comprehensive Card & Skill Resolution Logging (`src/engine.cpp`):**
  - Logged every previously silent outcome: 【顺手牵羊】/【过河拆桥】 stolen/discarded card, 【八卦阵】 black fail, 马超【铁骑】 miss, 张角【雷击】 miss, 【无中生有】 draw 2, 【桃园结义】 per-hero heal, 【五谷丰登】 per-hero card pick, 【铁索连环】 per-hero chain/unchain, 【火攻】 revealed card & fail, 【借刀杀人】 weapon handover, and 【决斗】 per-Slash exchanges (with card-fly animation).
- **Stronger Tactical AI (`src/ai.cpp`):**
  - Fixed `FireAttack` suit-match probability so AI no longer counts the `FireAttack` card itself as a discardable suit.
  - Prevented blind suicide `Duel` at 1 HP with 0 Slashes and Crossbow range-trap swaps without 2+ Slashes + dist-1 foe.
  - Added `Wine` target-dodge discipline (save Wine when target likely holds Dodge unless lethal/undodgeable) and `Slash`-before-`Duel` sequencing when holding only 1 Slash.
  - Fixed `GuoJia`/`XunYu` sell-blood check to read actual `resStack_.back().damage >= 2` (instead of already-cleared `wineActive`) and stopped AI from wasting 1 Dodge/Slash when unable to meet Lu Bu's 2-card requirement.

### v0.3.21
- **Full Delay-Trick Resolution Logging (`src/engine.cpp`):**
  - Logged both hit and miss/safe outcomes for 【乐不思蜀】 (Heart fails), 【兵粮寸断】 (Club fails), and 【闪电】 (misses & passes to next hero), using full card names so keyword hover works on every log line.
- **Renegade Round-1 Subtlety (`src/ai.cpp`):**
  - Prevented Renegade AI from firing Round-1 AOE (【南蛮入侵】/【万箭齐发】) that hits both Lord and unrevealed seats, keeping Renegade cover authentic in Round 1.

### v0.3.20
- **Fixed Pick-General Keyword Hover & Multi-Line Keyword Matching (`src/ui.h`, `src/ui.cpp`):**
  - Replaced line-by-line keyword scanning with unified `findKeywordInWrappedText()` so keywords split across line wraps in narrow Pick-General cards (e.g., `【万箭齐发】`, `【顺手牵羊】`, `【过河拆桥】`, `【乐不思蜀】`, `【决斗】`) always match on hover.
  - Restored keyword hover on Pick-General skill names (`rc.y + 182`) and removed `excludeGeneralId` filtering so every keyword on the Pick-General screen triggers the unified `PopupHint` consistently (while empty card areas/portraits still never repeat the whole card).

### v0.3.19
- **Per-Hero Pacing & Full Logging for 【万箭齐发】 / 【南蛮入侵】 (`src/engine.cpp`):**
  - Stepped `AoeNextTarget` one alive hero per beat instead of resolving all AI targets instantaneously in a single loop, so every hero's response animates and logs clearly in turn order.
  - Added Battle Log entries (and automatic discard-area card animations) for every AI/human 【闪】/【杀】 response and immunity (【藤甲】, 【八卦阵】, 【帷幕】, 【祸首】/【巨象】).
  - Returned `true` from `stepAiOrPhase()` when transitioning into human `Play`/`Discard` prompts so the UI immediately repaints after an AOE finishes.
- **Hover Drawer & Window-Leave Edge-Case Fixes (`src/ui.h`, `src/ui.cpp`):**
  - Added `allowAutoExpand` flag to `updateHover()` so clicking `+N` or pressing `Escape` while hovering `+N` cleanly closes the drawer without immediately re-opening it.
  - Reset `lastMouseX_`/`lastMouseY_` to `-1` on `SDL_WINDOWEVENT_LEAVE` so keyboard presses cannot resurrect phantom hover popups while the cursor is outside the window.

### v0.3.18
- **Popup Hint Lifecycle & Canonical Font Cleanup (`src/ui.cpp`):**
  - Re-synced `updateHover()` immediately after every mouse click, keyboard action (`Space`/`Escape`/`H`/arrows), and mouse wheel scroll in `GameUI::handleEvent()` so hovering a hand card, Amazing Grace card, target seat, or prompt strip never leaves a stale or offset popup.
  - Revalidated active `popupHint_`/`expandedAreaId_` on any `stepAiOrPhase()` transition (including silent phase/prompt changes without a new log entry), explicitly cleared popup/drawer state on `Playing → GameOver`, and guarded `drawPopupHint()` to `Playing`/`PickGeneral` states only.
  - Normalized expanded drawer row text from `14px` to canonical DOS font size `13px`.

### v0.3.17
- **Single Unified Popup Hint Component (Keywords & Cards Only) (`src/ui.h`, `src/ui.cpp`):**
  - Refactored 9 fragmented `HoverKind` variants and screen-specific tooltip branches into one unified `PopupHint` (`HintKind::{Card, Skill, Status}`) + `drawPopupHint()` rendered once at the top level of `GameUI::render()` across all screens (`PickGeneral`, `Playing`, `LogOverlay`, `ExpandedDrawer`).
  - Removed redundant whole-card/whole-panel popups (`HoverKind::Seat` and PickGeneral full-card repeat): the popup now reacts strictly to **cards** (hand, last-played, Amazing Grace, equipment, judge) and **keywords** (general/skill names on seat panels via shared `computeSeatTextRects()`, active skill buttons, status chips, and inline keywords scanned by `findKeywordInText()` including `翻面`/`Face-Down`).
  - Expanded Pick-General scroll cards (`144×382`) to display every general's complete concise skill description directly on the card (0 truncation across all 57 generals ZH/EN), while hovering keywords inside the skill text opens the unified popup hint.

### v0.3.16
- **Pick-General Hover Popup, Cleaner Seat Tooltips & Concise Info-Dense Descriptions (`src/ui.h`, `src/ui.cpp`, `src/cards.cpp`, `src/generals.cpp`):**
  - Removed the redundant `"提示：点右上角「?」标记推测身份"` / `"Tip: Click '?' badge to mark role"` footer line from opponent seat hover tooltips.
  - Added unified hover popup support to the **Pick General (`点将台`)** screen via `computePickGeneralRects()` + `drawHoverTooltip()`: hovering any general scroll highlights its border and opens a spacious `460px` wide popup (`15px` body text) right below the cards without covering portraits or pick buttons (including effective Lord `+1 HP`).
  - Tightened all 38 card descriptions (`src/cards.cpp`) and all 57 general skill descriptions (`src/generals.cpp`) in ZH and EN to be **detailed in info yet concise** — keeping full unabbreviated card names and all exact numbers/suits/limits while cutting verbose filler.

### v0.3.15
- **Self-Play → Common Discard Card Animation & Slower Card Flight (`src/engine.cpp`, `src/ui.h`, `src/ui.cpp`):**
  - Playing self-targeted or table-wide cards (Peach, Wine, Equipment, Ex Nihilo, Lightning, AoE tricks, Dodge, self-Nullification, Iron Chain recast) now emits a `CardPassEvent` (`toSeat = -1`) that animates the played card gliding from the actor's seat into the center common discard/last-card area (`lastCardRect_`) with a subtle jade-gold trail and arrival highlight.
  - Slowed card flight duration for both self-play→discard and Player A→Player B from `450ms` to `850ms` (with a `40ms` / ~25 FPS redraw throttle), fitting comfortably inside the `1150ms` normal-mode AI cadence with a `300ms` settle pause and zero idle overhead on DOSBox Pure; toggling `>>` fast mode immediately cancels any active flight.

### v0.3.14
- **QA Fixes for Expandable Drawer & Hover Refresh (`src/ui.cpp`):**
  - Blocked seat-panel hover fallthrough while the cursor is inside an open expanded drawer (`insideDrawer` guard), preventing drawer header/padding gaps from hijacking or flashing underlying seats.
  - Added `HoverKind::StatusFlipped` to the live AI-step hover refresh check and closed any open expanded drawer on language toggle (`btnLang_`).

### v0.3.13
- **Universal Expandable Inspectable Area & Context-Sensitive Character Hover (`src/ui.h`, `src/ui.cpp`):**
  - Built a reusable `ExpandableArea` component used for each character's **Equipment** and **Judge/Status** strips: renders full unabbreviated card names (`白银狮子`, `青釭剑`, `-1进攻马`, `乐不思蜀`, etc.) with 12×12 pixel-art icons, automatically shows a gilded `+N` expand chip when items overflow, and opens a floating scrollable/hoverable drawer listing every item in full.
  - Made character seat hover context-sensitive: hovering a specific equipment card or judge/status badge (inline or inside an expanded drawer) shows **only that item's full detailed tooltip** (including exact suit/rank and complete unabbreviated description); hovering the portrait/name/skill area shows the focused general skill tooltip without clutter.

### v0.3.12
- **Crisp 12×12 Pixel-Art Equipment Icons:** Replaced the crude line/rectangle micro-icons in `drawEquipIcon()` (`src/ui.cpp`) with hand-crafted, shaded 12×12 Three Kingdoms pixel-art sprites for Weapons (gleaming steel & gold jian sword), Armor (jade-and-gold bordered shield), `-1` Offensive Horse (crimson warhorse), and `+1` Defensive Horse (silver-white warhorse), rendered with run-length batching and per-slot icons + color-coded labels on each seat panel.

### v0.3.11
- **Full, Unabbreviated Card & General Explanations:** Rewrote all 38 card descriptions (`src/cards.cpp`) and all 57 general skill descriptions (`src/generals.cpp`) in full, clear ZH and EN wording with zero shorthand (e.g., `南蛮入侵`, `万箭齐发`, `无懈可击`, `顺手牵羊`, `乐不思蜀`, `兵粮寸断`, `八卦阵`, `Savage Assault`, `Nullification`), updated `formatCardShort()` so battle logs print complete card names (making every card in the log hover-inspectable), and widened hover tooltips (`336px`, up to 7 wrapped lines).

### v0.3.10
- **Hover Inspection for Message & Battle History Keywords:** Hovering over any card name, general name, or skill name inside the live Battle Log, the expanded Battle History overlay, or the command/prompt message strip highlights the keyword with a gold underline and shows its floating tooltip (works in both ZH and EN; refreshes automatically as live log lines advance).

### v0.3.9
- **Human-Paced Game Speed:** Slowed default (`>`) AI action cadence from `380ms` to `1150ms` per visible action (`220ms` for silent empty Start/Judge transitions) and `>>` fast mode from `80ms` to `280ms` (`60ms` silent), stretched card-pass flight to `450ms`, and added a natural post-human-action beat before AI responds.

### v0.3.8
- **Last-Card Hint Cleanup (from Independent QA):** Updated the stale `"点击看说明"` / `"Click info"` label under Last Card to `"悬停看说明"` / `"Hover info"` and cleaned up obsolete inspector-bar comments in `src/ui.cpp`.

### v0.3.7
- **Removed Redundant Click-to-Inspect Card Bar:** Removed `inspectedCard_`, the bottom card description bar, and click-to-inspect handlers now that floating hover tooltips cover all cards, skills, and generals; re-centered the hand card tray cleanly in the freed bottom space.

### v0.3.6
- **Response-Card `CardPassEvent` Polish (from Independent QA):**
  - Consumed `lastPassTableSeq_` on `AoeNextTarget`, `DuelStep`, and `humanRespondCard()` response cards so an intermediate responder's `Dodge`/`Slash` never leaks onto a later AOE/Duel victim's damage animation.
  - Added battle-log & flying `Peach` rescue animation parity for human `DyingNextSaver` saves (matching AI saves).

### v0.3.5
- **Card-Pass & Tooltip Edge-Case Fixes (from Independent QA):**
  - Consumed non-targeted table cards (`Dodge`, equips, self-`Peach`, judgments) in `GameEngine::addLog()` so stale card faces never attach to subsequent unrelated skill/damage flying-card passes.
  - Cleared `hoverTarget_` and guarded `drawHoverTooltip()` on `eng.state() == GameState::Playing` so tooltips never remain frozen over the `GameOver` screen.

### v0.3.4
- **Floating Hover Tooltips for Cards, Generals, Equipment & Skills:** Hovering over any hand card, last played card, Amazing Grace card, active skill button, or general seat displays a classical scroll tooltip clamped inside 800×600 with full descriptions, equipped gear, and delay tricks (zero-lag DOS dirty-frame redraws only when hovered target changes; tapping cards still updates the bottom bar for touchscreens).
- **Clickable Opponent Role-Suspicion Markers:** Clicking an unrevealed opponent's `?` badge cycles personal role reminders (`?` → `忠?` → `反?` → `内?` → `?` / `?` → `L?` → `R?` → `N?` → `?`) with dashed borders visually distinct from confirmed Lord/dead reveals, clickable even during AI turns.
- **Lightweight Flying Card-Pass Animation (Player A → Player B):** Targeted card plays and skills glide a compact arced card (showing the actual played card face or sealed card-back) with a subtle golden-cinnabar trail and arrival ring from actor to target over ~300ms (~6 frames, skipped in `>>` fast mode).
- **Fixed Round-1 AI Blind-Snipe (`盲狙`):** Removed blind positive hostility (`+1.5` / `+3.0`) against unrevealed unknown seats (`lordAffinity == 0`) for Lord, Loyalist, and Renegade in `hostilityScore()`, with post-Round-1 anti-stall/excess-hand probing in `smartHostility()` so early rounds play authentic QSanguosha identity tempo while Rebels still pressure the Lord.

### v0.3.3
- **Fixed DOS Font Symbol Rendering (Zero `.notdef` Blocks):** Updated `tools/pack_dos_assets.py` to route glyphs by actual TrueType `cmap` coverage (`DejaVuSans-Bold.ttf` first, matching Linux FreeType) instead of `cp < 128`, fixing missing-glyph boxes for poker suits (`♠ ♥ ♣ ♦`), middle dot (`·`), em-dash (`—`), and arrows (`▲ ▼`) in `ASSETS.PAK`.
- **Pause Button & Expandable Full Battle History:**
  - Added top-bar **Pause / Resume** (`暂停`/`继续`, `Space` shortcut) to freeze AI turns at any moment.
  - Replaced the oversized 4-card middle row with a compact **Last Played Card** slot on the left (clickable to inspect) + **8-line live Battle Chronicle** on the right.
  - Clicking the log area or **展开 / More** (or pressing `H`) opens an auto-pausing, scrollable **Full Battle History** overlay (`▲ Up` / `▼ Down` / `Latest`, mouse wheel on Linux, `Esc` to close) backed by a 200-entry log buffer.

### v0.3.2
- **SmartAI `观星` (`GuanXing`) Slot Alignment & Full 9-Judgment Coverage:**
  - Fixed `aiRunGuanXing` so unsatisfied `judgeZone` slots are padded with the lowest-keep filler card instead of shifting ZhugeLiang's best draw card (or subsequent judge cards) into a failed judgment.
  - Added `"Garrison"` (DengAi `屯田`) to `aiChooseRetrialCard`, completing 9/9 judgment coverage for `SimaYi` (`鬼才`) and `ZhangJiao` (`鬼道`).

### v0.3.1
- **Deep QSanguosha SmartAI Engine Modules ([ai.cpp](src/ai.cpp), [engine.cpp](src/engine.cpp)):**
  - **160-Card Public Deck Tracker (`DeckStats`):** Tracks unseen suits, red/black ratio, remaining Dodge/Peach/Nullify/Slash counts, and Lightning (`♠2–9`) density to guide Slash target dodge-odds, `FireAttack` suit-match probability, `MaChao` `铁骑` odds, and `Lightning` placement.
  - **Authentic `观星` (`GuanXing`) for ZhugeLiang & Awakened JiangWei:** Inspects top `min(5, alive)` cards, satisfies own `judgeZone` (LIFO), stacks top 2 draws, stacks saving/harmful judgment cards onto the next alive player (`Lightning`/`Indulgence`/`Shortage`), and buries/feeds remaining cards by alliance.
  - **Full 8-Judgment Retrial (`鬼才` SimaYi / `鬼道` ZhangJiao):** Evaluates `Lightning`, `Indulgence`, `Shortage`, `8 Diagrams`, `Iron Cav`, `Unyielding`, `Goddess`, and `Thunder` with lowest-keep cost ceilings and `ZhangJiao` card-swap value.
  - **Ally Synergy & Trigger-Skill SmartAI:** Upgraded `RenDe` & `HaoShi` with per-general ally card-value matching (`aiEvaluateAllyCardValue`), `stealOrDiscardFrom` with SmartAI zone scoring (never healing wounded enemies via `SilverLion`), `XiaoQiao` `天香` (lowest-keep card + lethal/masochist redirect), `XiahouDun` `刚烈` (2 lowest-keep discards vs 1 dmg), `SunJian` `英魂` (draw-ally vs discard-enemy), `CaoPi` `放逐` (unflip allies or flip high-hand enemies), `ZhangLiao` `突袭`, `XunYu` `节命`, `ZuoCi` `化身`, `FireAttack` rarest-suit show + lowest-keep match, and ally counter-`Nullification`.

### v0.3.0
- **QSanguosha SmartAI-Architecture C++17 Port ([ai.cpp](src/ai.cpp)):**
  - **Defense, Masochist & Exact Damage Engine:** Added `aiDefenseScore()`, `expectedSlashDamage()` (accounting for Wine, XuChu, Guding Blade, Feather Fan, Vine Armor, Renwang Shield, Silver Lion, Empty Fort, and Iron Chain propagation), and sell-blood (`卖血`) awareness (avoiding 1-dmg pokes on GuoJia/CaoCao/SimaYi/XunYu; CaoCao intentionally taking AOE to 奸雄 steal it).
  - **Dynamic General-Aware Keep Values:** `aiCardKeepValue()` now weights cards per-general (HuaTuo red, ZhenJi black, DaQiao diamond, ZhangJiao Dodge+♠, WolongZhuge black+red, SunShangxiang equips, HuangYueying tricks, XuHuang black, ZhangFei slashes, redundant equip cycling).
  - **Public-Info Role & Bounty Deduction:** Tracks dead revealed roles, 3-card Rebel kill bounty, Lord Loyalist-protection, and Renegade endgame balancing.
  - **All 22 Active & Conversion Skills Unified:** Extracted shared `GameEngine::activateSkillInternal()` so AI now plays `RenDe`, `JieYin`, `DiMeng`, `TianYi`, `TiaoXin`, `FanJian`, `JiXi`, `GuoSe`, `DuanLiang`, `HuoJi`, `LianHuan`, `JiuChi`, `LongDan`, `LuanJi`, `SpearSlash`, `Collateral`, and 2-target elemental `IronChain` combos cleanly at zero-JIT speed.

### v0.2.3
- **Full-Bleed Card Art + Translucent Suit/Rank Corner Pill:** Restored Suit (`♠♥♣♦`) & Rank (`A..K`) in a compact translucent parchment corner pill (plus jade weapon-range pill for weapons) over full-bleed card art so skills checking color/suit/rank are always clear without shrinking the artwork.
- **Complete 1–2 Line Card Names:** Replaced abbreviated card titles with complete ZH & EN card names that automatically wrap cleanly to 2 lines in the gilded cartouche when needed.
- **Dedicated Bottom Card Effect Bar (Click Any Card):** Added a 600px bottom lacquer info bar (`y=566..596`) showing full name, suit/rank, weapon range, and exact card effect when clicking any hand card (even during AI turns), any played battlefield card, or any Amazing Grace card.

### v0.2.2
- **Cleaner Illustrated Cards:** Removed rank numbers (`7`, `9`, etc.) and top corner badges from card faces so cards focus cleanly on expanded painted artwork (`+31%` taller) and the gilded name cartouche.
- **Selected-Card Effect Inspector:** Selecting any card in hand now displays its full name, suit, and exact effect description in the command strip (both ZH and EN).

### v0.2.1
- **Title screen EN layout polish:** Widened the imperial title plaque (`552px -> 592px`) and tuned the English subtitle size (`18px -> 15px`) so `"Standard + Wind / Forest / Fire / Mountain"` sits with generous horizontal padding between the War Drum and Imperial Jade Seal emblems.

### v0.2.0
- **Full Illustrated Card Art & General Portraits (1:1, Zero Duplicates):** Added 38 unique gongbi ink-wash & gold-leaf card illustrations (one per `CardKind`), 57 unique Three Kingdoms general portraits (one per `GeneralId`), plus custom card back, 4 kingdom heraldic crests, war drum, and imperial jade seal—all pre-baked as fast RGB565 `G565` textures in `ASSETS.PAK` for zero-JIT DOSBox Pure.
- **Non-Officeware Classical Wuxia Tabletop UI:** Replaced all flat rectangular boxes with chamfered lacquer-and-bronze scroll panels with Chinese corner fret ornaments, cinnabar wax-seal & sandalwood plaques, sculpted jade magatama (勾玉) HP gems, card-fan/equipment/speaker iconography, parchment cards with gilded name cartouches, and illustrated general scroll cards on the Pick General screen.

### v0.1.3
- **Rules accuracy (`judgeZone` & Iron Chain):** Restored `Card::origKind` when stealing skill-converted delay tricks (`GuoSe` / `DuanLiang`) from a player's `judgeZone` into hand via `stealOrDiscardFrom`; unchained downstream targets in `IronChainNext` before `dealDamage` so intermediate Vine Armor / Silver Lion modifiers no longer cascade to subsequent chained seats.

### v0.1.2
- **Continuation stack hardening:** Moved Iron Chain propagation to a dedicated `IronChainNext` stack frame queued underneath any post-damage `XiahouDun` (刚烈) dying rescue, and pushed `SlashTarget` before `ZhangJiao` Eight Diagrams Thunder Strike so dying prompts are always strictly LIFO on top of `resStack_`.
- **Deck conservation:** Preserved `Card::origKind` so skill-converted cards (`WuSheng`, `LongDan`, `QiXi`, `GuoSe`, `DuanLiang`, `HuoJi`, `LianHuan`, `LuanJi`, `JiXi`, `SpearSlash`, `JiuChi`) restore their true `CardKind` on discard; discarded `tianCards` (邓艾) and `buquCards` (周泰) on death.
- **Linux asset discovery & Pick General EN layout:** Resolved `assets/` via `SDL_GetBasePath()` so launching from any working directory loads fonts & ink-wash backdrops; added width clamping for EN general/skill names and pixel-exact word-boundary wrapping for skill descriptions on the Pick General screen.

### v0.1.1
- **Engine stability (continuation stack):** Replaced single `PendingResolution` slot with a LIFO `resStack_` so `Lightning` judge dying prompts, AOE (`SavageAssault`/`ArcheryAttack`) dying rescues, `KuRou`/`QiangXi` self-dying, post-damage triggers, and Iron Chain propagation never clobber state or drop remaining targets.
- **Rules & card conservation:** Fixed card duplication in `ZhenJi` (洛神), `DengAi` (屯田), and `CaoCao` (奸雄); hardened `humanActivateSkill` with index bounds/deduplication, color/range/valid-target checks, and 2-target UI support for `LiJian` (离间) and `DiMeng` (缔盟).
- **UI & EN layout polish:** Added pixel-exact UTF-8 truncation (`truncateToWidth`), concise `shortEn` card/equip labels, compact EN kingdom/role badges, 6px clearance between 8P side seats and prompt bar, 2-row Amazing Grace picker for 6–8P, compact `♥HP/Max` for >5 HP generals (e.g., Dong Zhuo), 1:1 engine-synced response/skill highlighting, mute toggle visual state, and `assetRoot` backdrop loading on Linux.

### v0.1.0
- Initial playable release: Standard + 风林火山 general roster, full classic + military-clash deck, deterministic turn/combat/judgment engine, 3-layer tactical AI, 800×600 classical ink-wash UI, Chinese/English toggle, Linux native + DOSBox Pure builds.
