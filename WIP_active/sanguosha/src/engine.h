#pragma once

#include "cards.h"
#include "generals.h"
#include "i18n.h"
#include <array>
#include <cstdint>
#include <optional>
#include <random>
#include <string>
#include <vector>

namespace sgs {

enum class Role : uint8_t {
    Lord = 0,     // 主公
    Loyalist = 1, // 忠臣
    Rebel = 2,    // 反贼
    Renegade = 3  // 内奸
};

enum class DamageType : uint8_t {
    Normal = 0,
    Fire = 1,
    Thunder = 2
};

enum class JudgeReason : uint8_t {
    Indulgence = 0,
    SupplyShortage,
    Lightning,
    EightDiagrams,
    IronCav,
    Unyielding,
    Goddess,
    Thunder,
    Garrison,
    ShuangXiong,
    BeiGe,
    BaoNue
};

enum class TurnPhase : uint8_t {
    Start = 0,
    Judge,
    Draw,
    Play,
    Discard,
    End
};

enum class GameMode : uint8_t {
    Identity5 = 0, // 1 Lord, 1 Loyalist, 2 Rebels, 1 Renegade
    Identity8 = 1  // 1 Lord, 2 Loyalists, 4 Rebels, 1 Renegade
};

enum class GameState : uint8_t {
    Title = 0,
    PickGeneral,
    Playing,
    GameOver
};

enum class WinnerSide : uint8_t {
    None = 0,
    LordAndLoyalist,
    Rebels,
    Renegade
};

enum class PromptKind : uint8_t {
    None = 0,
    PlayPhase,       // Human's main play phase
    DiscardPhase,    // Human discards down to hp
    RespondDodge,    // Need Dodge against Slash/Archery
    RespondSlash,    // Need Slash against Savages/Duel/Collateral
    RespondPeach,    // Dying rescue (Peach or self Wine)
    RespondNullify,  // Optional Nullification against a Trick
    RespondLiuLi,    // Da Qiao 流离: discard 1 card + pick target in range to redirect Slash
    PickGraceCard,   // Pick 1 card from Amazing Grace pool
    SkillChoice      // Unified interactive skill/card choice (Yes/No, card, target, or suit)
};

static constexpr int kEquipIdxWeapon     = 1000;
static constexpr int kEquipIdxArmor      = 1001;
static constexpr int kEquipIdxHorseMinus = 1002;
static constexpr int kEquipIdxHorsePlus  = 1003;

enum class SkillPromptId : uint8_t {
    None = 0,
    YingHun,          // 孙坚/觉醒孙策 英魂
    ShenSu,           // 夏侯渊 神速(1)
    ShenSu2,          // 夏侯渊 神速(2): 跳过出牌弃1装备出无距离杀
    ZaiQi,            // 孟获 再起
    ShuangXiong,      // 颜良文丑 双雄
    TuXi,             // 张辽 突袭
    LuoYi,            // 许褚 裸衣
    JuShou,           // 曹仁 据守
    XiangLe,          // 刘禅 享乐 (attacker discards Basic or Slash cancelled)
    TianXiang,        // 小乔 天香 (redirect damage)
    GangLie,          // 夏侯惇 刚烈 (victim discards 2 cards or takes 1 dmg)
    JieMing,          // 荀彧 节命 (pick target to draw up to min(5, maxHp))
    FangZhu,          // 曹丕 放逐 (pick target to flip & draw lost HP)
    TiaoXinSlash,     // 姜维 挑衅 (victim plays Slash or loses 1 card)
    FanJianGuess,     // 周瑜 反间 (victim guesses suit)
    FireAttackShow,   // 火攻 (defender picks 1 hand card to reveal)
    FireAttackDiscard,// 火攻 (attacker discards matching suit card or skips)
    ZhiJi,            // 姜维 志继 (回1血 / 摸2牌)
    HaoShi,           // 鲁肃 好施 (可选多摸2牌)
    GuZheng,          // 张昭张纮 固政 (可选发动)
    BengHuai,         // 董卓 崩坏 (失1血 / 减1上限)
    LeiJi,            // 张角 雷击 (选目标判定)
    Nirvana,          // 庞统 涅槃 (可选发动)
    FeatherFan,       // 朱雀羽扇 (可选转为火杀)
    IceSword,         // 寒冰剑 (可选防止伤害弃2牌)
    HalberdExtra,     // 方天画戟 (可选追加至多2名目标)
    FangQuanDrop,     // 刘禅 放权 (结束阶段弃1手牌)
    QiangXiCost,      // 典韦 强袭 (弃装备武器 / 自损1血)
    GuHuoSelf,        // 于吉 蛊惑 (桃 / 无中生有)
    LuanWuSlash,      // 贾诩 乱武 (出杀或失1血)
    AxeForce,         // 贯石斧 (弃2牌强制命中)
    BladeChase,       // 青龙偃月刀 (追击出杀)
    DoubleSwordsDrop, // 雌雄双股剑 (弃1手牌或令对方摸1牌)
    BeiGeDrop,        // 蔡文姬 悲歌 (弃1牌判定)
    LieRenClash,      // 祝融 烈刃 (拼点抢牌)
    HuaShenPick,      // 左慈 化身 (切换化身武将)
    BaoNueJudge,      // 董卓 暴虐 (群雄主公技判定)
    QiaoBianDraw,     // 张合 巧变 (跳过摸牌偷1-2人手牌)
    QiaoBianDiscard,  // 张合 巧变 (弃1手牌跳过弃牌阶段)
    HaoShiSplit       // 鲁肃 好施 (手牌>5分一半给最少手牌角色)
};

struct ActiveSkillId {
    enum Type : uint8_t {
        None = 0,
        ZhiHeng,    // 孙权 制衡
        RenDe,      // 刘备 仁德
        KuRou,      // 黄盖 苦肉
        LiJian,     // 貂蝉 离间
        FanJian,    // 周瑜 反间
        QingNang,   // 华佗 青囊
        JieYin,     // 孙尚香 结姻
        QiangXi,    // 典韦 强袭
        TiaoXin,    // 姜维 挑衅
        DiMeng,     // 鲁肃 缔盟
        TianYi,     // 太史慈 天义
        QiXi,       // 甘宁 奇袭 (black = Dismantle)
        GuoSe,      // 大乔 国色 (diamond = Indulgence)
        DuanLiang,  // 徐晃 断粮 (black basic/equip = SupplyShortage)
        HuoJi,      // 卧龙 火计 (red = FireAttack)
        LianHuan,   // 庞统 连环 (club = IronChain)
        LuanJi,     // 袁绍 乱击 (2 same-suit = Archery)
        JiXi,       // 邓艾 急袭 (field = Snatch)
        SpearSlash, // 丈八蛇矛 (2 cards = Slash)
        WuSheng,    // 关羽 武圣 (red = Slash)
        LongDan,    // 赵云 龙胆 (Dodge = Slash)
        JiuChi,     // 董卓 酒池 (Spade = Wine)
        GuHuo,      // 于吉 蛊惑 (Heart = Slash / Peach / ExNihilo)
        ShuangXiong,// 颜良文丑 双雄 (opposite-color = Duel)
        FangQuan,   // 刘禅 放权 (skip Play, End Phase discard 1 for ally extra turn)
        ZhiJian,    // 张昭张纮 直谏 (equip ally & draw 1)
        QuHu,       // 荀彧 驱虎 (1/turn clash higher-HP foe -> dmg in their range)
        LuanWu      // 贾诩 乱武 (1/game: all others Slash nearest or lose 1 HP)
    };
};

struct Player {
    int seat = 0;
    bool isHuman = false;
    bool alive = true;
    Role role = Role::Rebel;
    bool roleRevealed = false;

    GeneralId general = GeneralId::CaoCao;
    GeneralId zuociMask = GeneralId::CaoCao; // Active incarnation for ZuoCi
    std::vector<GeneralId> zuociPool;        // ZuoCi 化身 pool (starts with 2, +1 per dmg via 新生)
    int hp = 4;
    int maxHp = 4;

    std::vector<Card> hand;
    std::optional<Card> weapon;
    std::optional<Card> armor;
    std::optional<Card> horseMinus;
    std::optional<Card> horsePlus;

    std::vector<Card> judgeZone;   // Indulgence / SupplyShortage / Lightning
    std::vector<Card> buquCards;   // ZhouTai 不屈
    std::vector<Card> tianCards;   // DengAi 屯田

    bool chained = false;
    bool flipped = false;          // CaoRen / CaoPi flip skips next turn
    bool skillDisabled = false;    // CaiWenji 断肠
    bool awakened = false;         // SunCe / JiangWei / DengAi
    bool nirvanaUsed = false;      // PangTong 涅槃
    bool luanwuUsed = false;       // JiaXu 乱武 (1/game)

    // Per-turn state
    int slashesUsed = 0;
    int slashLimit = 1;
    bool wineActive = false;
    bool wineUsedThisTurn = false;
    bool luoyiActive = false;
    bool tianyiWon = false;
    bool shuangxiongActive = false;
    bool shuangxiongRed = false;
    int rendeGiven = 0;
    bool zhihengUsed = false;
    bool qingnangUsed = false;
    bool lijianUsed = false;
    bool fanjianUsed = false;
    bool jieyinUsed = false;
    bool qiangxiUsed = false;
    bool tiaoxinUsed = false;
    bool dimengUsed = false;
    bool tianyiUsed = false;
    bool quhuUsed = false;
    bool slashPlayedThisTurn = false;
    bool playedCardThisTurn = false;

    GeneralId effectiveGeneral() const {
        if (skillDisabled) return GeneralId::COUNT;
        if (general == GeneralId::ZuoCi) return zuociMask;
        return general;
    }
    bool hasGeneral(GeneralId g) const {
        if (skillDisabled) return false;
        return general == g || (general == GeneralId::ZuoCi && zuociMask == g);
    }
    bool isMale() const { return generalDef(general).isMale; }
    int totalEquips() const {
        return (weapon ? 1 : 0) + (armor ? 1 : 0) + (horseMinus ? 1 : 0) + (horsePlus ? 1 : 0);
    }
};

struct ActionLogEntry {
    std::string zh;
    std::string en;
    int actorSeat = -1;
    int targetSeat = -1;
};

struct CardPassEvent {
    uint32_t seq = 0;
    int fromSeat = -1;
    int toSeat = -1;
    Card card{};
    bool hasCard = false;
    bool toEquip = false;
    bool isNullify = false;
};

struct PendingPrompt {
    PromptKind kind = PromptKind::None;
    SkillPromptId skillPrompt = SkillPromptId::None;
    int playerSeat = -1;
    int sourceSeat = -1;
    int dyingSeat = -1;
    int neededCount = 1;
    int minCards = 0;
    int maxCards = 0;
    int minTargets = 0;
    int maxTargets = 0;
    bool canSkip = true;
    bool isSuitChoice = false;
    Suit requiredSuit = Suit::None;
    CardKind triggerCard = CardKind::Slash;
    std::vector<int> validTargets;
    std::string okLabelZh;
    std::string okLabelEn;
    std::string altLabelZh;
    std::string altLabelEn;
    std::string msgZh;
    std::string msgEn;
};

struct PendingResolution {
    enum class Type : uint8_t {
        None = 0,
        SlashTarget,
        AoeNextTarget,
        DuelStep,
        DyingNextSaver,
        GraceNextPicker,
        PostDamage,
        IronChainNext,
        KuRouDraw,
        QiangXiDamage,
        NullifyCheck,
        LiuLiChoice,
        DeferredSlash,
        CollateralSlash,
        XiangLeResume,
        TianXiangResume,
        GangLieChoice,
        JieMingChoice,
        FangZhuChoice,
        TiaoXinChoice,
        FanJianChoice,
        FireAttackShowChoice,
        FireAttackDiscardChoice,
        LeiJiChoice,
        LuanWuNext,
        NirvanaChoice,
        FeatherFanChoice,
        IceSwordChoice,
        HalberdChoice,
        AxeChoice,
        BladeChoice,
        DoubleSwordsChoice,
        BeiGeChoice,
        LieRenChoice,
        BaoNueChoice
    };
    enum class NullifyAction : uint8_t {
        None = 0,
        JudgeDelayed,
        ExNihilo,
        Dismantle,
        Snatch,
        Duel,
        FireAttack,
        Collateral,
        PeachGardenSeat,
        IronChainSeat,
        AoeSeat,
        AmazingGraceSeat
    };
    Type type = Type::None;
    NullifyAction nullifyAction = NullifyAction::None;
    int sourceSeat = -1;
    int targetSeat = -1;
    int targetSeat2 = -1;
    int damage = 1;
    DamageType dmgType = DamageType::Normal;
    Card card{};
    Card card2{};
    bool hasCauseCard = false;
    bool hasCauseCard2 = false;
    bool wasChained = false;
    bool isIronChainProp = false;
    bool fromSlash = false;
    bool ignoreArmor = false;
    bool isFreeSlash = false;
    bool tianXiangDraw = false;
    int dodgesNeeded = 1;
    int aoeCursor = 0;       // Next seat offset for AOE / Grace / Dying
    int aoeOriginSeat = -1;  // Original AOE caster for seat iteration (when MengHuo overrides sourceSeat)
    int duelAttacker = -1;   // Who currently must play Slash in Duel
    int duelDefender = -1;
    int duelSlashesNeed = 1;
    int dyingVictim = -1;
    int dyingKiller = -1;
    int nullifyRound = 0;
    int nullifyCursor = 0;
    int nullifyLastSeat = -1;
    bool nullifyCancelled = false;
    bool nullifyPlayedThisRound = false;
};

// AI belief state for identity deduction
struct AiBelief {
    // Score > 0 leans Loyalist/Lord-friendly, < 0 leans Rebel-hostile
    std::array<float, 8> lordAffinity{};
    std::array<int, 8> damageToLord{};
    std::array<int, 8> healToLord{};
    std::array<int, 8> attacksOnKnownRebels{};
    void reset() {
        lordAffinity.fill(0.0f);
        damageToLord.fill(0);
        healToLord.fill(0);
        attacksOnKnownRebels.fill(0);
    }
};

class GameEngine {
public:
    GameEngine();

    void startNewGame(GameMode mode, uint32_t seed = 0, bool allAi = false);
    void selectHumanGeneral(GeneralId id);

    // Advance one atomic AI / phase step; returns true if state changed
    bool stepAiOrPhase();

    // Human actions during PlayPhase / DiscardPhase / Prompts
    bool humanPlayCard(int handIdx, int targetSeat = -1, int targetSeat2 = -1);
    bool humanActivateSkill(ActiveSkillId::Type skill, const std::vector<int>& handIdxs, int targetSeat = -1, int targetSeat2 = -1);
    bool humanEndPlayPhase();
    bool humanDiscardCards(const std::vector<int>& handIdxs);
    bool humanRespondCard(int handIdx); // -1 = decline/skip (also supports kEquipIdx*)
    bool humanRespondSpearSlash(int idx1, int idx2); // 丈八蛇矛 2 hand cards for RespondSlash
    bool humanRespondLiuLi(int handIdx, int targetSeat); // handIdx < 0 = decline/skip
    bool humanRespondSkillChoice(int mode, const std::vector<int>& handIdxs = {}, int targetSeat = -1, int targetSeat2 = -1);
    bool humanPickGraceCard(int poolIdx);

    // Queries
    GameState state() const { return state_; }
    GameMode mode() const { return mode_; }
    WinnerSide winner() const { return winner_; }
    int numPlayers() const { return static_cast<int>(players_.size()); }
    int humanSeat() const { return humanSeat_; }
    int currentSeat() const { return currentSeat_; }
    TurnPhase phase() const { return phase_; }
    int turnCount() const { return turnCount_; }
    int deckSize() const { return static_cast<int>(drawPile_.size()); }
    int discardSize() const { return static_cast<int>(discardPile_.size()); }

    const Player& player(int seat) const { return players_[seat]; }
    Player& playerMut(int seat) { return players_[seat]; }
    const PendingPrompt& prompt() const { return prompt_; }
    const std::vector<GeneralId>& generalChoices() const { return generalChoices_; }
    const std::vector<Card>& gracePool() const { return gracePool_; }
    const std::vector<Card>& recentTableCards() const { return recentTableCards_; }
    const std::vector<Card>& discardPile() const { return discardPile_; }
    const std::vector<ActionLogEntry>& actionLog() const { return log_; }
    uint32_t actionLogSeq() const { return logSeq_; }
    uint32_t cardPassSeq() const { return cardPassSeq_; }
    const std::vector<CardPassEvent>& cardPassQueue() const { return cardPassQueue_; }
    const AiBelief& belief() const { return belief_; }

    // Rules queries (shared 1:1 between UI previews, execution, and AI!)
    int distance(int fromSeat, int toSeat) const;
    int attackRange(int seat) const;
    Suit effectiveSuit(int seat, const Card& c) const;
    bool effectiveIsRed(int seat, const Card& c) const;
    bool effectiveIsBlack(int seat, const Card& c) const;
    const Card* cardAtIndex(int seat, int idx) const;
    bool canPlayCard(int seat, int handIdx, int targetSeat = -1) const;
    bool canPlayCardAsResponse(int seat, int handIdx, PromptKind kind) const;
    bool canSelectCardForPrompt(int handIdx) const;
    bool cardNeedsTarget(CardKind k) const;
    std::vector<int> validTargetsForCard(int seat, const Card& c) const;
    std::vector<int> validLiuLiTargets(int defSeat, int atkSeat) const;
    bool canUseSkill(int seat, ActiveSkillId::Type skill) const;
    bool skillNeedsTwoTargets(ActiveSkillId::Type skill) const;
    std::vector<int> validTargetsForSkill(int seat, ActiveSkillId::Type skill) const;
    std::vector<ActiveSkillId::Type> availableSkills(int seat) const;

    // Helpers used by AI
    bool isFriendlyGuess(int observerSeat, int targetSeat) const;
    float hostilityScore(int observerSeat, int targetSeat) const;
    int aliveCount() const;
    int lordSeat() const { return lordSeat_; }

    // Headless self-test runner
    static bool runSelftest(int numGames = 30);

private:
    Card drawOneCard();
    void drawCards(int seat, int count);
    void discardCard(const Card& c);
    Card removeHandCard(int seat, int handIdx, bool deferOffTurn = false);
    Card takeCardAtIndex(int seat, int idx, bool deferOffTurn = false);
    bool isValidZuoCiIncarnation(GeneralId g, int zuociSeat) const;
    void addZuoCiIncarnations(int seat, int count);
    void setZuoCiMask(int seat, GeneralId newMask);
    void pushTableCard(const Card& c);
    void emitCardPass(int fromSeat, int toSeat, const Card& card, bool toEquip = false, bool isNullify = false);
    void addLog(const std::string& zh, const std::string& en, int actor = -1, int target = -1);
    std::string actorZh(int seat) const;
    std::string actorEn(int seat) const;

    void beginTurn(int seat);
    void runStartPhase();
    void runJudgePhase();
    void runDrawPhase();
    void enterPlayPhase();
    void enterDiscardPhase();
    void runEndPhase();
    void advanceToNextAliveTurn();

    // Resolution primitives
    Card performJudgment(int seat, JudgeReason reason, const char* reasonZh, const char* reasonEn, bool discardResult = true);
    void pushNullifyCheck(PendingResolution::NullifyAction action, int targetSeat, const Card& trickCard, int sourceSeat, int targetSeat2 = -1);
    void applyNullificationPlay(int seat, int handIdx, PendingResolution& nr);
    void passLightningToNext(int fromSeat, const Card& dc);
    void healPlayer(int seat, int amount);
    void triggerZhangJiaoThunder(int zjSeat, int preferredTarget);
    void triggerGuZheng(int discardSeat);
    void onSlashDodged(int src, int targetSeat, int dmg, DamageType dt, bool ignArmor, const Card& card, const Card* card2 = nullptr);
    void onSlashHit(int src, int targetSeat, int dmg, DamageType dt, bool ignArmor, const Card& card, const Card* card2 = nullptr);
    int findBestCollateralVictim(int actorSeat, int armedSeat) const;
    bool askResponseCard(int seat, PromptKind kind, int sourceSeat, CardKind triggerCard, int needed = 1);
    bool executeCard(int seat, Card card, int targetSeat, int targetSeat2 = -1, bool wasLastHandCard = false, const Card* card2 = nullptr);
    bool executeSlash(int seat, Card card, int targetSeat, bool isFreeSlash = false, bool isDeferredExtra = false, const Card* card2 = nullptr);
    void executeSlashAfterXiangLe(int seat, Card card, int targetSeat, int dmg, DamageType dtype, bool ignoreArmor, bool isDeferredExtra = false, const Card* card2 = nullptr);
    void executeSlashAfterFeatherFan(int seat, Card card, int targetSeat, int dmg, DamageType dtype, bool ignoreArmor, bool isDeferredExtra = false, const Card* card2 = nullptr);
    void resolveSlashAfterLiuLi(int seat, Card card, int targetSeat, int dmg, DamageType dtype, bool ignoreArmor, bool isDeferredExtra = false, const Card* card2 = nullptr);
    void dealDamage(int fromSeat, int toSeat, int amount, DamageType type, const Card* causeCard = nullptr, bool fromSlash = false, bool ignoreArmor = false, bool tianXiangDraw = false, bool fromIronChain = false, const Card* causeCard2 = nullptr);
    void dealDamageAfterTianXiang(int fromSeat, int toSeat, int amount, DamageType type, const Card* causeCard = nullptr, bool fromSlash = false, bool ignoreArmor = false, bool tianXiangDraw = false, bool fromIronChain = false, const Card* causeCard2 = nullptr);
    void runPostDamageEffects(int fromSeat, int toSeat, int amount, DamageType type, const Card* causeCard, bool wasChained, bool fromSlash, bool tianXiangDraw = false, const Card* causeCard2 = nullptr);
    void handleDying(int victimSeat, int killerSeat);
    void handleDeath(int victimSeat, int killerSeat);
    void checkVictory();
    void onLoseLastHandCard(int seat);
    void onLoseEquip(int seat, const Card& eq, bool deferOffTurn = false);
    void onLoseCardOffTurn(int seat);
    bool stealOrDiscardFrom(int actorSeat, int targetSeat, bool steal, bool allowJudge = true);
    void recordActionBelief(int actorSeat, int targetSeat, bool hostile, int weight);

    bool playerHasAnyResponse(int seat, PromptKind kind) const;
    void resumePendingResolution();
    bool activateSkillInternal(int seat, ActiveSkillId::Type skill, const std::vector<int>& handIdxs, int targetSeat = -1, int targetSeat2 = -1);

    // AI hooks (implemented in ai.cpp)
    void aiTakePlayStep(int seat);
    void aiDiscard(int seat);
    int aiChooseResponseCard(int seat, PromptKind kind, int sourceSeat, CardKind triggerCard);
    bool aiWantsNullify(int seat, int targetSeat, CardKind trick, int sourceSeat);
    bool aiWantsCounterNullify(int seat, int targetSeat, CardKind trick, int sourceSeat);
    int aiPickGraceCard(int seat);
    int aiChooseRetrialCard(int retrialSeat, int judgedSeat, JudgeReason reason, const Card& currentJudge);
    void aiRunGuanXing(int seat);
    int aiPickSunJianTarget(int seat, int lost, bool& outDrawMode);
    GeneralId aiPickZuoCiMask(int seat);
    std::vector<int> aiPickZhangLiaoTargets(int seat);
    int aiPickHaoShiAlly(int seat);
    std::vector<int> aiPickHaoShiCards(int seat, int allySeat, int giveN);
    int aiPickStealZone(int actorSeat, int targetSeat, bool steal, bool allowJudge = true);
    int aiPickTianXiangCard(int seat);
    int aiPickTianXiangTarget(int seat, int fromSeat, int amount);
    bool aiShouldDiscardForGangLie(int victimSeat, std::vector<int>& outIndices);
    int aiPickXunYuTarget(int seat);
    int aiPickCaoPiExileTarget(int seat, int fromSeat);
    int aiPickFireAttackShowCard(int targetSeat, int attackerSeat);
    int aiPickFireAttackDiscard(int attackerSeat, int targetSeat, Suit suit);

    GameState state_ = GameState::Title;
    GameMode mode_ = GameMode::Identity5;
    WinnerSide winner_ = WinnerSide::None;
    bool allAi_ = false;
    std::mt19937 rng_{0x53475331u};

    std::vector<Player> players_;
    std::vector<Card> drawPile_;
    std::vector<Card> discardPile_;
    std::vector<Card> recentTableCards_;
    std::vector<Card> gracePool_;
    std::vector<GeneralId> generalChoices_;
    std::vector<ActionLogEntry> log_;
    uint32_t logSeq_ = 0;
    uint32_t cardPassSeq_ = 0;
    std::vector<CardPassEvent> cardPassQueue_;

    int humanSeat_ = 0;
    int lordSeat_ = 0;
    int currentSeat_ = 0;
    int extraTurnSeat_ = -1;
    int normalNextSeat_ = -1;
    TurnPhase phase_ = TurnPhase::Start;
    int turnCount_ = 0;
    std::vector<Card> turnDiscards_;

    PendingPrompt prompt_;
    std::vector<PendingResolution> resStack_;
    bool judgeSkipDraw_ = false;
    bool judgeSkipPlay_ = false;
    bool lightningPassedToSelf_ = false;
    bool endPhaseDone_ = false;
    bool shensuAsked_ = false;
    bool shensu2Asked_ = false;
    uint8_t drawSkillAskedMask_ = 0; // bit0=ZaiQi, bit1=ShuangXiong, bit2=TuXi, bit3=LuoYi, bit4=HaoShi
    bool haoshiActiveThisTurn_ = false;
    bool jushouAsked_ = false;
    bool benghuaiAsked_ = false;
    bool huashenStartAsked_ = false;
    bool huashenEndAsked_ = false;
    int huashenPreviewIdx_ = 0;
    bool qiaobianDiscardAsked_ = false;
    int fangquanTarget_ = -1;
    bool fangquanDropAsked_ = false;
    int qiangxiPendingTarget_ = -1;
    int guhuoPendingIdx_ = -1;
    std::vector<Card> guzhengPendingCards_;
    int guzhengDiscardSeat_ = -1;
    int guzhengZzSeat_ = -1;
    bool promptResolved_ = false;
    int promptSelectedIdx_ = -1;

    AiBelief belief_;
};

const char* roleNameZh(Role r);
const char* roleNameEn(Role r);
const char* phaseNameZh(TurnPhase p);
const char* phaseNameEn(TurnPhase p);
const char* skillButtonNameZh(ActiveSkillId::Type s);
const char* skillButtonNameEn(ActiveSkillId::Type s);

} // namespace sgs
