#include "cards.h"

namespace sgs {

static const CardInfo kCardTable[static_cast<int>(CardKind::COUNT)] = {
    // Basic
    {CardKind::Slash,         CardCat::Basic,      0, "杀",         "Slash",           "杀",   "Slash",   "攻击范围内选1目标：须出【闪】，否则受1点伤害（每回合限1次）。", "1 target in range: must play Dodge or take 1 dmg (1/turn)."},
    {CardKind::FireSlash,     CardCat::Basic,      0, "火杀",       "Fire Slash",      "火杀", "FireSlsh","属性【杀】：1点火焰伤害，传导【铁索连环】，对【藤甲】+1伤。", "Fire Slash: 1 fire dmg; spreads via Iron Chain, +1 dmg vs Vine Armor."},
    {CardKind::ThunderSlash,  CardCat::Basic,      0, "雷杀",       "Thunder Slash",   "雷杀", "ThdrSlsh","属性【杀】：1点雷电伤害，传导【铁索连环】。", "Thunder Slash: 1 thunder dmg; spreads via Iron Chain."},
    {CardKind::Dodge,         CardCat::Basic,      0, "闪",         "Dodge",           "闪",   "Dodge",   "响应【杀】或【万箭齐发】，抵消其效果。", "Cancel an incoming Slash or Archery Attack."},
    {CardKind::Peach,         CardCat::Basic,      0, "桃",         "Peach",           "桃",   "Peach",   "出牌阶段自回1血；任意角色濒死时可救回1血。", "Play phase: heal 1 HP. Dying: heal any hero 1 HP."},
    {CardKind::Wine,          CardCat::Basic,      0, "酒",         "Wine",            "酒",   "Wine",    "出牌阶段限1次：下张【杀】伤害+1；濒死时可自回1血。", "1/turn: next Slash +1 dmg; or self-heal 1 HP when dying."},
    // Immediate Tricks
    {CardKind::Dismantle,     CardCat::Trick,      0, "过河拆桥",   "Dismantle",       "拆桥", "Dismantl","任意距离，弃目标手牌、装备或判定区1张牌。", "Any range: discard 1 card from target's hand, equip, or judge zone."},
    {CardKind::Snatch,        CardCat::Trick,      0, "顺手牵羊",   "Snatch",          "顺羊", "Snatch",  "距离1以内，获目标手牌、装备或判定区1张牌。", "Distance 1: steal 1 card from target's hand, equip, or judge zone."},
    {CardKind::ExNihilo,      CardCat::Trick,      0, "无中生有",   "Ex Nihilo",       "无中", "ExNihilo","对自己使用，摸2张牌。", "Draw 2 cards."},
    {CardKind::Duel,          CardCat::Trick,      0, "决斗",       "Duel",            "决斗", "Duel",    "与目标轮流打【杀】（目标先出），先不出者受1点伤害。", "Alternate playing Slash (target first); first unable takes 1 dmg."},
    {CardKind::SavageAssault, CardCat::Trick,      0, "南蛮入侵",   "Savage Assault",  "南蛮", "Savages", "所有其他角色须出【杀】，否则受1点伤害。", "All other heroes must play Slash or take 1 dmg."},
    {CardKind::ArcheryAttack, CardCat::Trick,      0, "万箭齐发",   "Archery Attack",  "万箭", "Archery", "所有其他角色须出【闪】，否则受1点伤害。", "All other heroes must play Dodge or take 1 dmg."},
    {CardKind::PeachGarden,   CardCat::Trick,      0, "桃园结义",   "Peach Garden",    "桃园", "Garden",  "所有受伤角色依次回复1点体力。", "All wounded heroes recover 1 HP in turn order."},
    {CardKind::AmazingGrace,  CardCat::Trick,      0, "五谷丰登",   "Amazing Grace",   "五谷", "Grace",   "亮出存活人数张牌，从你开始每人依次挑1张。", "Reveal cards = alive heroes; each picks 1 in turn order."},
    {CardKind::Collateral,    CardCat::Trick,      0, "借刀杀人",   "Collateral",      "借刀", "Collatrl","令持武器目标对指定角色出【杀】，否则交出武器。", "Armed target must Slash chosen foe or hand over their weapon."},
    {CardKind::Nullification, CardCat::Trick,      0, "无懈可击",   "Nullification",   "无懈", "Nullify", "锦囊生效前打出，抵消对1名目标的效果（可被反无懈）。", "Cancel a Trick's effect on 1 target (can be counter-nullified)."},
    {CardKind::IronChain,     CardCat::Trick,      0, "铁索连环",   "Iron Chain",      "铁索", "Chain",   "横置/重置1-2名角色（属性伤害传导），或重铸摸1牌。", "Chain/unchain 1-2 heroes (elemental dmg spreads), or recast (+1 card)."},
    {CardKind::FireAttack,    CardCat::Trick,      0, "火攻",       "Fire Attack",     "火攻", "FireAtk", "目标展示1张手牌，弃同花色手牌造成1点火焰伤害。", "Target reveals 1 hand card; discard matching suit for 1 fire dmg."},
    // Delay Tricks
    {CardKind::Indulgence,    CardCat::DelayTrick, 0, "乐不思蜀",   "Indulgence",      "乐",   "Indulge", "置入目标判定区：判定非红桃则跳过出牌阶段。", "Target's judge zone: non-Heart skips their Play phase."},
    {CardKind::SupplyShortage,CardCat::DelayTrick, 0, "兵粮寸断",   "Supply Shortage", "兵",   "Shortge", "距离1，置入目标判定区：判定非梅花则跳过摸牌阶段。", "Distance 1, target's judge zone: non-Club skips their Draw phase."},
    {CardKind::Lightning,     CardCat::DelayTrick, 0, "闪电",       "Lightning",       "闪电", "Lightng", "置入己方判定区：判黑桃2-9受3点雷伤，否则移给下家。", "Own judge zone: Spade 2-9 deals 3 thunder dmg; else passes on."},
    // Weapons
    {CardKind::Crossbow,      CardCat::Weapon,     1, "诸葛连弩",   "Crossbow",        "连弩", "X-Bow",   "出牌阶段可用任意张【杀】。", "Play any number of Slash cards per turn."},
    {CardKind::Qinggang,      CardCat::Weapon,     2, "青釭剑",     "Qinggang Sword",  "青釭", "Qingg",   "【杀】无视目标防具。", "Your Slash ignores target's Armor."},
    {CardKind::DoubleSwords,  CardCat::Weapon,     2, "雌雄双股剑", "Twin Swords",     "双股", "TwinSwd", "【杀】异性目标时，其须弃1张手牌或令你摸1牌。", "Slash vs opposite gender: target discards 1 or you draw 1."},
    {CardKind::IceSword,      CardCat::Weapon,     2, "寒冰剑",     "Ice Sword",       "寒冰", "IceSwd",  "【杀】将造成伤害时，可改弃目标至多2张牌。", "Prevent your Slash dmg to discard up to 2 cards from target."},
    {CardKind::GudingBlade,   CardCat::Weapon,     2, "古锭刀",     "Guding Blade",    "古锭", "Guding",  "【杀】对无手牌目标伤害+1。", "Slash deals +1 dmg to targets with 0 hand cards."},
    {CardKind::Axe,           CardCat::Weapon,     3, "贯石斧",     "Rock-Cleaving Axe","贯石","Axe",     "【杀】被【闪】后，可弃2张牌强制命中。", "If Slash is Dodged, discard 2 cards to force the hit."},
    {CardKind::Blade,         CardCat::Weapon,     3, "青龙偃月刀", "Green Dragon Blade","青龙","Guandao", "【杀】被【闪】后，可对其再出1张【杀】。", "If Slash is Dodged, immediately play another Slash on them."},
    {CardKind::Spear,         CardCat::Weapon,     3, "丈八蛇矛",   "Serpent Spear",   "蛇矛", "Spear",   "任意2张手牌可当普通【杀】使用或打出。", "Use/play any 2 hand cards as a normal Slash."},
    {CardKind::Halberd,       CardCat::Weapon,     4, "方天画戟",   "Sky Piercer",     "画戟", "Halberd", "最后1张手牌为【杀】时，可指定至多3名目标。", "Last hand card as Slash can target up to 3 heroes."},
    {CardKind::FeatherFan,    CardCat::Weapon,     4, "朱雀羽扇",   "Phoenix Feather Fan","羽扇","FireFan","普通【杀】可当【火杀】使用。", "Treat any normal Slash as Fire Slash."},
    {CardKind::KylinBow,      CardCat::Weapon,     5, "麒麟弓",     "Kylin Bow",       "麒麟", "KylinBw", "【杀】造成伤害时，可弃目标装备区1张坐骑。", "On Slash dmg, discard 1 equipped horse from target."},
    // Armors
    {CardKind::EightDiagrams, CardCat::Armor,      0, "八卦阵",     "Eight Diagrams",  "八卦", "8Diagrm", "需出【闪】时可判定：红桃/方块视为出【闪】。", "When needing Dodge, judge: Red counts as Dodge."},
    {CardKind::RenwangShield, CardCat::Armor,      0, "仁王盾",     "Renwang Shield",  "仁王", "Renwang", "黑色【杀】（黑桃/梅花）对你无效。", "Black Slash (Spade/Club) has no effect on you."},
    {CardKind::VineArmor,     CardCat::Armor,      0, "藤甲",       "Vine Armor",      "藤甲", "Vine",    "【南蛮入侵】【万箭齐发】与普通【杀】无效；火焰伤害+1。", "Immune to Savage Assault, Archery Attack, normal Slash; Fire dmg +1."},
    {CardKind::SilverLion,    CardCat::Armor,      0, "白银狮子",   "Silver Lion",     "狮子", "SLion",   "单次伤害至多受1点；失去此装备时回1血。", "Cap incoming dmg at 1; heal 1 HP when losing this armor."},
    // Horses
    {CardKind::HorseMinus1,   CardCat::HorseMinus, 0, "-1进攻马",   "-1 Horse",        "-1马", "-1Horse", "你计算与他人距离-1（便于出【杀】与【顺手牵羊】）。", "Your distance to others is -1 (easier Slash & Snatch)."},
    {CardKind::HorsePlus1,    CardCat::HorsePlus,  0, "+1防御马",   "+1 Horse",        "+1马", "+1Horse", "他人计算与你距离+1（更难对你出【杀】与【顺手牵羊】）。", "Others' distance to you is +1 (harder to Slash & Snatch)."},
};

const CardInfo& cardInfo(CardKind k) {
    return kCardTable[static_cast<int>(k)];
}

CardCat Card::category() const {
    return cardInfo(kind).cat;
}

int Card::weaponRange() const {
    return cardInfo(kind).weaponRange;
}

const char* suitSymbol(Suit s) {
    switch (s) {
        case Suit::Spade:   return "♠";
        case Suit::Heart:   return "♥";
        case Suit::Club:    return "♣";
        case Suit::Diamond: return "♦";
        case Suit::None:    return "";
    }
    return "?";
}

const char* rankLabel(uint8_t rank) {
    static const char* kRanks[14] = {
        "?", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"
    };
    return (rank >= 1 && rank <= 13) ? kRanks[rank] : "?";
}

std::string formatCardShort(const Card& c, Lang lang) {
    std::string s = suitSymbol(c.suit);
    s += rankLabel(c.rank);
    s += " ";
    s += (lang == Lang::ZH) ? cardInfo(c.kind).nameZh : cardInfo(c.kind).nameEn;
    return s;
}

std::vector<Card> buildStandardMilitaryDeck() {
    std::vector<Card> deck;
    deck.reserve(160);
    uint16_t nextId = 1;
    auto add = [&](CardKind k, Suit s, uint8_t r) {
        deck.push_back(Card{nextId++, k, s, r, k});
    };

    // === Standard + EX + Military Clash (160 cards, classic distribution) ===
    // Slash (30 standard)
    for (uint8_t r : {7, 8, 8, 9, 9, 10, 10}) add(CardKind::Slash, Suit::Spade, r);
    for (uint8_t r : {10, 10, 11}) add(CardKind::Slash, Suit::Heart, r);
    for (uint8_t r : {2, 3, 4, 5, 6, 7, 8, 8, 9, 9, 10, 10, 11, 11}) add(CardKind::Slash, Suit::Club, r);
    for (uint8_t r : {6, 7, 8, 9, 10, 13}) add(CardKind::Slash, Suit::Diamond, r);
    // Fire Slash (5) & Thunder Slash (9)
    for (uint8_t r : {4, 7, 10}) add(CardKind::FireSlash, Suit::Heart, r);
    for (uint8_t r : {4, 5}) add(CardKind::FireSlash, Suit::Diamond, r);
    for (uint8_t r : {4, 5, 6, 7, 8}) add(CardKind::ThunderSlash, Suit::Spade, r);
    for (uint8_t r : {5, 6, 7, 8}) add(CardKind::ThunderSlash, Suit::Club, r);

    // Dodge (24)
    for (uint8_t r : {2, 2, 8, 9, 11, 12, 13}) add(CardKind::Dodge, Suit::Heart, r);
    for (uint8_t r : {2, 2, 3, 4, 5, 6, 6, 7, 7, 8, 8, 9, 10, 10, 11, 11, 11}) add(CardKind::Dodge, Suit::Diamond, r);

    // Peach (12)
    for (uint8_t r : {3, 4, 5, 6, 6, 7, 8, 9, 12}) add(CardKind::Peach, Suit::Heart, r);
    for (uint8_t r : {2, 3, 12}) add(CardKind::Peach, Suit::Diamond, r);

    // Wine (5)
    for (uint8_t r : {3, 9}) add(CardKind::Wine, Suit::Spade, r);
    for (uint8_t r : {3, 9}) add(CardKind::Wine, Suit::Club, r);
    add(CardKind::Wine, Suit::Diamond, 9);

    // Immediate Tricks
    for (uint8_t r : {3, 4, 12}) add(CardKind::Dismantle, Suit::Spade, r);
    add(CardKind::Dismantle, Suit::Heart, 12);
    for (uint8_t r : {3, 4}) add(CardKind::Dismantle, Suit::Club, r);

    for (uint8_t r : {3, 4, 11}) add(CardKind::Snatch, Suit::Spade, r);
    for (uint8_t r : {3, 4}) add(CardKind::Snatch, Suit::Diamond, r);

    for (uint8_t r : {7, 8, 9, 11}) add(CardKind::ExNihilo, Suit::Heart, r);

    add(CardKind::Duel, Suit::Spade, 1);
    add(CardKind::Duel, Suit::Club, 1);
    add(CardKind::Duel, Suit::Diamond, 1);

    for (uint8_t r : {7, 13}) add(CardKind::SavageAssault, Suit::Spade, r);
    add(CardKind::SavageAssault, Suit::Club, 7);

    add(CardKind::ArcheryAttack, Suit::Heart, 1);
    add(CardKind::PeachGarden, Suit::Heart, 1);
    for (uint8_t r : {3, 4}) add(CardKind::AmazingGrace, Suit::Heart, r);
    for (uint8_t r : {12, 13}) add(CardKind::Collateral, Suit::Club, r);

    // Nullification (7)
    for (uint8_t r : {11, 13}) add(CardKind::Nullification, Suit::Spade, r);
    for (uint8_t r : {1, 13}) add(CardKind::Nullification, Suit::Heart, r);
    for (uint8_t r : {12, 13}) add(CardKind::Nullification, Suit::Club, r);
    add(CardKind::Nullification, Suit::Diamond, 12);

    // Iron Chain (6) & Fire Attack (3)
    for (uint8_t r : {11, 12}) add(CardKind::IronChain, Suit::Spade, r);
    for (uint8_t r : {10, 11, 12, 13}) add(CardKind::IronChain, Suit::Club, r);
    for (uint8_t r : {2, 3}) add(CardKind::FireAttack, Suit::Heart, r);
    add(CardKind::FireAttack, Suit::Diamond, 12);

    // Delay Tricks
    add(CardKind::Indulgence, Suit::Spade, 6);
    add(CardKind::Indulgence, Suit::Heart, 6);
    add(CardKind::Indulgence, Suit::Club, 6);
    add(CardKind::SupplyShortage, Suit::Spade, 10);
    add(CardKind::SupplyShortage, Suit::Club, 4);
    add(CardKind::Lightning, Suit::Spade, 1);
    add(CardKind::Lightning, Suit::Heart, 12);

    // Weapons (12)
    add(CardKind::Crossbow, Suit::Club, 1);
    add(CardKind::Crossbow, Suit::Diamond, 1);
    add(CardKind::Qinggang, Suit::Spade, 6);
    add(CardKind::DoubleSwords, Suit::Spade, 2);
    add(CardKind::IceSword, Suit::Spade, 2);
    add(CardKind::GudingBlade, Suit::Spade, 1);
    add(CardKind::Axe, Suit::Diamond, 5);
    add(CardKind::Blade, Suit::Spade, 5);
    add(CardKind::Spear, Suit::Spade, 12);
    add(CardKind::Halberd, Suit::Diamond, 12);
    add(CardKind::FeatherFan, Suit::Diamond, 1);
    add(CardKind::KylinBow, Suit::Heart, 5);

    // Armors (6)
    add(CardKind::EightDiagrams, Suit::Spade, 2);
    add(CardKind::EightDiagrams, Suit::Club, 2);
    add(CardKind::RenwangShield, Suit::Club, 2);
    add(CardKind::VineArmor, Suit::Spade, 2);
    add(CardKind::VineArmor, Suit::Club, 2);
    add(CardKind::SilverLion, Suit::Club, 1);

    // Horses (7)
    add(CardKind::HorseMinus1, Suit::Heart, 5);   // 赤兔
    add(CardKind::HorseMinus1, Suit::Spade, 13);  // 大宛
    add(CardKind::HorseMinus1, Suit::Diamond, 13);// 紫骍
    add(CardKind::HorsePlus1, Suit::Heart, 13);   // 爪黄飞电
    add(CardKind::HorsePlus1, Suit::Club, 5);     // 的卢
    add(CardKind::HorsePlus1, Suit::Spade, 5);    // 绝影
    add(CardKind::HorsePlus1, Suit::Diamond, 13); // 骅骝

    return deck;
}

} // namespace sgs
