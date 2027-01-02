#include "generals.h"

namespace sgs {

static const GeneralDef kGenerals[static_cast<int>(GeneralId::COUNT)] = {
    // === Standard (25) ===
    {GeneralId::CaoCao,        Kingdom::Wei, Expansion::Std, 4, true,  "曹操",     "Cao Cao",    "奸雄",      "Treachery",    "【奸雄】受伤后，获得造成伤害的牌。", "Treachery: After taking dmg, claim the card that dealt it."},
    {GeneralId::SimaYi,        Kingdom::Wei, Expansion::Std, 3, true,  "司马懿",   "Sima Yi",    "反馈/鬼才", "Retaliate",    "【反馈】受伤后拿来源1张牌。【鬼才】任意判定生效前，打1张手牌替换之。", "Retaliate: Take 1 card from attacker. Guicai: Swap any judge card with a hand card."},
    {GeneralId::XiahouDun,     Kingdom::Wei, Expansion::Std, 4, true,  "夏侯惇",   "Xiahou Dun", "刚烈",      "Unyielding",   "【刚烈】受伤后判定：非红桃则来源须弃2手牌或受1点伤害。", "Unyielding: After dmg, judge; non-Heart forces attacker to discard 2 or take 1 dmg."},
    {GeneralId::ZhangLiao,     Kingdom::Wei, Expansion::Std, 4, true,  "张辽",     "Zhang Liao", "突袭",      "Raid",         "【突袭】放弃摸牌，改为从至多2名角色各抽1张手牌。", "Raid: Skip Draw to steal 1 hand card each from up to 2 heroes."},
    {GeneralId::XuChu,         Kingdom::Wei, Expansion::Std, 4, true,  "许褚",     "Xu Chu",     "裸衣",      "Bare Chest",   "【裸衣】少摸1张牌，本回合【杀】与【决斗】伤害+1。", "Bare Chest: Draw 1 less; your Slash and Duel deal +1 dmg this turn."},
    {GeneralId::GuoJia,        Kingdom::Wei, Expansion::Std, 3, true,  "郭嘉",     "Guo Jia",    "天妒/遗计", "Legacy",       "【天妒】获得自己的判定牌。【遗计】每受1伤摸2牌并任意分配。", "Envy: Keep judge cards. Legacy: Per 1 dmg taken, draw 2 and distribute."},
    {GeneralId::ZhenJi,        Kingdom::Wei, Expansion::Std, 3, false, "甄姬",     "Zhen Ji",    "倾国/洛神", "Goddess",      "【倾国】黑色手牌当【闪】。【洛神】准备阶段连续判定，黑牌全收。", "Beauty: Black hand card = Dodge. Goddess: Turn start, judge repeatedly and keep Blacks."},
    {GeneralId::LiuBei,        Kingdom::Shu, Expansion::Std, 4, true,  "刘备",     "Liu Bei",    "仁德",      "Benevolence",  "【仁德】出牌阶段任意交出手牌；本回合累计给满2张回1血。", "Benevolence: Give hand cards to allies; heal 1 HP once you give >=2 this turn."},
    {GeneralId::GuanYu,        Kingdom::Shu, Expansion::Std, 4, true,  "关羽",     "Guan Yu",    "武圣",      "War Saint",    "【武圣】任意红色手牌或装备牌可当【杀】使用或打出。", "War Saint: Use/play any Red card (hand or equip) as Slash."},
    {GeneralId::ZhangFei,      Kingdom::Shu, Expansion::Std, 4, true,  "张飞",     "Zhang Fei",  "咆哮",      "Roar",         "【咆哮】锁定技，出牌阶段可用任意张【杀】。", "Roar: Play any number of Slash cards per turn."},
    {GeneralId::ZhugeLiang,    Kingdom::Shu, Expansion::Std, 3, true,  "诸葛亮",   "Zhuge Liang","观星/空城", "Stargaze",     "【观星】准备阶段重排牌堆顶牌。【空城】无手牌时免疫【杀】与【决斗】。", "Stargaze: Reorder top deck cards at turn start. Empty Fort: 0 hand = immune to Slash & Duel."},
    {GeneralId::ZhaoYun,       Kingdom::Shu, Expansion::Std, 4, true,  "赵云",     "Zhao Yun",   "龙胆",      "Dragon Heart", "【龙胆】【杀】可当【闪】，【闪】可当【杀】使用或打出。", "Dragon Heart: Use/play Slash as Dodge and Dodge as Slash."},
    {GeneralId::MaChao,        Kingdom::Shu, Expansion::Std, 4, true,  "马超",     "Ma Chao",    "马术/铁骑", "Iron Cav",     "【马术】与人距离-1。【铁骑】出【杀】判定，红牌则不可被【闪】。", "Horsemanship: Distance -1. Iron Cavalry: On Slash, judge; Red = undodgeable."},
    {GeneralId::HuangYueying,  Kingdom::Shu, Expansion::Std, 3, false, "黄月英",   "Yueying",    "集智/奇才", "Wisdom",       "【集智】用非延时锦囊摸1牌。【奇才】使用锦囊无距离限制。", "Wisdom: Draw 1 per immediate Trick. Genius: Tricks have no distance limit."},
    {GeneralId::SunQuan,       Kingdom::Wu,  Expansion::Std, 4, true,  "孙权",     "Sun Quan",   "制衡",      "Balance",      "【制衡】出牌阶段限1次，弃任意张牌并摸等量牌。", "Balance: 1/turn, discard any number of cards and draw that many."},
    {GeneralId::GanNing,       Kingdom::Wu,  Expansion::Std, 4, true,  "甘宁",     "Gan Ning",   "奇袭",      "Ambush",       "【奇袭】黑色牌可当【过河拆桥】使用。", "Ambush: Play any Black card as Dismantle."},
    {GeneralId::LuMeng,        Kingdom::Wu,  Expansion::Std, 4, true,  "吕蒙",     "Lu Meng",    "克己",      "Restraint",    "【克己】出牌阶段未出【杀】，可跳过弃牌阶段。", "Restraint: Skip Discard phase if you played no Slash this turn."},
    {GeneralId::HuangGai,      Kingdom::Wu,  Expansion::Std, 4, true,  "黄盖",     "Huang Gai",  "苦肉",      "Self-Harm",    "【苦肉】出牌阶段可流失1点体力，摸2张牌。", "Self-Harm: Lose 1 HP during Play phase to draw 2 cards."},
    {GeneralId::ZhouYu,        Kingdom::Wu,  Expansion::Std, 3, true,  "周瑜",     "Zhou Yu",    "英姿/反间", "Heroic",       "【英姿】摸牌阶段多摸1牌。【反间】限1次，令敌猜手牌花色，猜错受1伤。", "Heroic: Draw +1 card. Sow Discord: 1/turn, foe guesses hand card suit or takes 1 dmg."},
    {GeneralId::DaQiao,        Kingdom::Wu,  Expansion::Std, 3, false, "大乔",     "Da Qiao",    "国色/流离", "Beauty",       "【国色】方块牌当【乐不思蜀】。【流离】被【杀】时弃1牌转移给攻击范围内他人。", "National Beauty: Diamond = Indulgence. Exile: Discard 1 to redirect Slash in range."},
    {GeneralId::LuXun,         Kingdom::Wu,  Expansion::Std, 3, true,  "陆逊",     "Lu Xun",     "谦逊/连营", "Humility",     "【谦逊】免疫【顺手牵羊】与【乐不思蜀】。【连营】失最后1手牌时摸1牌。", "Humility: Immune to Snatch & Indulgence. Link: Draw 1 when losing last hand card."},
    {GeneralId::SunShangxiang, Kingdom::Wu,  Expansion::Std, 3, false, "孙尚香",   "Shangxiang", "结姻/枭姬", "Valkyrie",     "【结姻】限1次，弃2手牌与受伤男性各回1血。【枭姬】失装备区1牌摸2牌。", "Marriage: 1/turn, discard 2 to heal self & wounded male 1 HP. Valkyrie: Draw 2 on equip loss."},
    {GeneralId::HuaTuo,        Kingdom::Qun, Expansion::Std, 3, true,  "华佗",     "Hua Tuo",    "急救/青囊", "Miracle",      "【急救】回合外红牌当【桃】。【青囊】限1次，弃1手牌令1名角色回1血。", "First Aid: Off-turn Red = Peach. Green Bag: 1/turn, discard 1 to heal any hero 1 HP."},
    {GeneralId::LuBu,          Kingdom::Qun, Expansion::Std, 4, true,  "吕布",     "Lu Bu",      "无双",      "Peerless",     "【无双】锁定技，你的【杀】须出2【闪】，【决斗】每次须出2【杀】。", "Peerless: Your Slash needs 2 Dodges; foes need 2 Slashes per Duel round."},
    {GeneralId::DiaoChan,      Kingdom::Qun, Expansion::Std, 3, false, "貂蝉",     "Diao Chan",  "离间/闭月", "Moonlight",    "【离间】限1次，弃1牌令2名男性【决斗】。【闭月】结束阶段摸1牌。", "Estrange: 1/turn, discard 1 to make 2 males Duel. Moonlight: Draw 1 at turn end."},

    // === 风 Wind (8) ===
    {GeneralId::XiahouYuan,    Kingdom::Wei, Expansion::Wind, 4, true,  "夏侯渊",   "Xiahou Yuan","神速",      "Godspeed",     "【神速】可跳过判定与摸牌，或跳过出牌并弃1装备，视为对任意角色出无距离【杀】。", "Godspeed: Skip Judge+Draw, or skip Play & drop 1 Equip, for a range-free Slash."},
    {GeneralId::CaoRen,        Kingdom::Wei, Expansion::Wind, 4, true,  "曹仁",     "Cao Ren",    "据守",      "Fortify",      "【据守】结束阶段摸3牌并将武将牌翻面（跳过下回合）。", "Fortify: At turn end, draw 3 cards and flip face-down (skip next turn)."},
    {GeneralId::HuangZhong,    Kingdom::Shu, Expansion::Wind, 4, true,  "黄忠",     "Huang Zhong","烈弓",      "Fierce Bow",   "【烈弓】目标手牌数 >= 你的体力或 <= 你的攻击范围时，【杀】不可被【闪】。", "Fierce Bow: Slash undodgeable if target's hand >= your HP or <= your range."},
    {GeneralId::WeiYan,        Kingdom::Shu, Expansion::Wind, 4, true,  "魏延",     "Wei Yan",    "狂骨",      "Wild Bone",    "【狂骨】锁定技，对距离1以内角色每造成1伤回1血。", "Wild Bone: Heal 1 HP per 1 dmg dealt within distance 1."},
    {GeneralId::XiaoQiao,      Kingdom::Wu,  Expansion::Wind, 3, false, "小乔",     "Xiao Qiao",  "天香/红颜", "Fragrance",    "【天香】受伤弃1红桃转移给他人，其摸已损体力张牌。【红颜】黑桃视为红桃。", "Fragrance: Discard Heart to redirect dmg; target draws lost HP. Rosy: Spades = Hearts."},
    {GeneralId::ZhouTai,       Kingdom::Wu,  Expansion::Wind, 4, true,  "周泰",     "Zhou Tai",   "不屈",      "Unyielding",   "【不屈】濒死时翻牌置不屈区：点数不重复则不阵亡。", "Unyielding: When dying, reveal top card; survive if its rank is unique."},
    {GeneralId::ZhangJiao,     Kingdom::Qun, Expansion::Wind, 3, true,  "张角",     "Zhang Jiao", "雷击/鬼道", "Thunder",      "【雷击】出【闪】后令1人判定：黑桃受2点雷伤。【鬼道】黑牌替换任意判定牌。", "Thunderstrike: After Dodge, judge; Spade = 2 thunder dmg. Sorcery: Swap judge with Black."},
    {GeneralId::YuJi,          Kingdom::Qun, Expansion::Wind, 3, true,  "于吉",     "Yu Ji",      "蛊惑",      "Bewitch",      "【蛊惑】红桃手牌可当任意基本牌或【无中生有】使用或打出。", "Bewitch: Heart hand cards count as any Basic card or Ex Nihilo."},

    // === 林 Forest (8) ===
    {GeneralId::XuHuang,       Kingdom::Wei, Expansion::Forest, 4, true,  "徐晃",     "Xu Huang",   "断粮",      "Cut Supply",   "【断粮】黑色基本牌或装备牌当【兵粮寸断】，使用距离延至2。", "Cut Supply: Black Basic/Equip = Supply Shortage (range extended to 2)."},
    {GeneralId::CaoPi,         Kingdom::Wei, Expansion::Forest, 3, true,  "曹丕",     "Cao Pi",     "行殇/放逐", "Exile",        "【行殇】收走阵亡者所有牌。【放逐】受伤后令1人翻面并摸你已损体力张牌。", "Lament: Loot dead heroes' cards. Exile: After dmg, flip a foe; they draw your lost HP."},
    {GeneralId::MengHuo,       Kingdom::Shu, Expansion::Forest, 4, true,  "孟获",     "Meng Huo",   "祸首/再起", "Savage King",  "【祸首】免疫【南蛮入侵】且为其来源。【再起】摸牌改亮已损体力张牌，红桃回血其余收走。", "Ringleader: Immune to Savage Assault. Rise Again: Reveal lost HP cards; Hearts heal, rest to hand."},
    {GeneralId::ZhuRong,       Kingdom::Shu, Expansion::Forest, 4, false, "祝融",     "Zhu Rong",   "巨象/烈刃", "Fire Lady",    "【巨象】免疫并收走【南蛮入侵】。【烈刃】【杀】伤后拼点，赢则抢1牌。", "Giant Elephant: Immune to & claim Savage Assault. Fierce Blade: After Slash dmg, clash to steal 1."},
    {GeneralId::SunJian,       Kingdom::Wu,  Expansion::Forest, 4, true,  "孙坚",     "Sun Jian",   "英魂",      "Hero Soul",    "【英魂】受伤时准备阶段令1人摸X弃1或摸1弃X（X=已损体力）。", "Hero Soul: Turn start if wounded, pick 1 hero: draw X discard 1, or draw 1 discard X (X = lost HP)."},
    {GeneralId::LuSu,          Kingdom::Wu,  Expansion::Forest, 3, true,  "鲁肃",     "Lu Su",      "好施/缔盟", "Alliance",     "【好施】多摸2牌（超5张分一半给最少者）。【缔盟】弃两人手牌差值，互换手牌。", "Generosity: Draw +2 (if >5, give half to lowest). Alliance: Discard hand diff to swap 2 hands."},
    {GeneralId::DongZhuo,      Kingdom::Qun, Expansion::Forest, 8, true,  "董卓",     "Dong Zhuo",  "酒池/肉林/崩坏/暴虐", "Tyrant", "【酒池】黑桃手牌当【酒】。【肉林】与女性角色互相出【杀】需2【闪】。【崩坏】结束时非最低血须失1血或1上限。【暴虐】主公技，群雄造成伤害可判定，黑桃主公回1血。", "Wine Pool: Spade = Wine. Debauchery: Slash vs/from females needs 2 Dodges. Collapse: Lose 1 HP/max HP if not lowest. Tyranny (Lord): Qun dmg judges; Spade heals Lord 1 HP."},
    {GeneralId::JiaXu,         Kingdom::Qun, Expansion::Forest, 3, true,  "贾诩",     "Jia Xu",     "完杀/乱武/帷幕", "Veil",    "【完杀】你回合内仅濒死者可用【桃】。【乱武】限定技，令所有其他角色对最近目标出【杀】否则失1血。【帷幕】免疫黑色锦囊。", "Complete Kill: Only dying may Peach on your turn. Chaos: 1/game, others Slash nearest or lose 1 HP. Curtain: Immune to Black Tricks."},

    // === 火 Fire (8) ===
    {GeneralId::DianWei,       Kingdom::Wei, Expansion::Fire, 4, true,  "典韦",     "Dian Wei",   "强袭",      "Fierce Raid",  "【强袭】限1次，失1血或弃1武器，对攻击范围内目标造成1伤。", "Fierce Raid: 1/turn, lose 1 HP or discard Weapon to deal 1 dmg in range."},
    {GeneralId::XunYu,         Kingdom::Wei, Expansion::Fire, 3, true,  "荀彧",     "Xun Yu",     "驱虎/节命", "Devotion",     "【驱虎】限1次与高血角色拼点：赢则令其对攻击范围内他人造成1伤，输则受其1伤。【节命】每受1伤令1人补牌至上限(至多5)。", "Drive Tiger: 1/turn clash higher-HP foe; win to deal 1 dmg in their range, lose to take 1. Devotion: Per 1 dmg, hero draws to max HP (cap 5)."},
    {GeneralId::WolongZhuge,   Kingdom::Shu, Expansion::Fire, 3, true,  "卧龙诸葛", "Wolong",     "八阵/火计/看破","Fire Plan", "【八阵】无防具视为【八卦阵】。【火计】红手牌当【火攻】。【看破】黑手牌当【无懈可击】。", "Eight Formations: Unarmored = Eight Diagrams. Fire Plan: Red = Fire Attack. See Through: Black = Nullification."},
    {GeneralId::PangTong,      Kingdom::Shu, Expansion::Fire, 3, true,  "庞统",     "Pang Tong",  "连环/涅槃", "Phoenix",      "【连环】梅花手牌当【铁索连环】。【涅槃】限定技，濒死时弃牌复原，摸3牌回至3血。", "Chain: Club hand = Iron Chain. Nirvana: 1/game when dying, reset, draw 3, heal to 3 HP."},
    {GeneralId::TaiShiCi,      Kingdom::Wu,  Expansion::Fire, 4, true,  "太史慈",   "Taishi Ci",  "天义",      "Sky Justice",  "【天义】限1次拼点：赢则本回合【杀】无距离、次数+1、目标+1。", "Sky Justice: 1/turn clash; win for range-free Slash, +1 use, +1 target this turn."},
    {GeneralId::YanLiangWenChou,Kingdom::Qun,Expansion::Fire, 4, true,  "颜良文丑", "Yan & Wen",  "双雄",      "Twin Heroes",  "【双雄】摸牌改为判定并收牌，本回合异色手牌均当【决斗】。", "Twin Heroes: Judge & keep instead of Draw; opposite-color hand cards = Duel this turn."},
    {GeneralId::YuanShao,      Kingdom::Qun, Expansion::Fire, 4, true,  "袁绍",     "Yuan Shao",  "乱击",      "Arrow Rain",   "【乱击】任意2张同花色手牌可当【万箭齐发】使用。", "Arrow Rain: Play any 2 same-suit hand cards as Archery Attack."},
    {GeneralId::PangDe,        Kingdom::Qun, Expansion::Fire, 4, true,  "庞德",     "Pang De",    "马术/猛进", "Fierce Push",  "【马术】与人距离-1。【猛进】【杀】被【闪】后，弃目标1张牌。", "Horsemanship: Distance -1. Fierce Push: If your Slash is Dodged, discard 1 card from target."},

    // === 山 Mountain (8) ===
    {GeneralId::ZhangHe,       Kingdom::Wei, Expansion::Mountain, 4, true,  "张郃",     "Zhang He",   "巧变",      "Adaptable",    "【巧变】弃1手牌跳过摸牌改为从至多2人各偷1牌，或弃1手牌跳过弃牌。", "Adaptable: Discard 1 to skip Draw & steal 1 from up to 2 foes, or skip Discard."},
    {GeneralId::DengAi,        Kingdom::Wei, Expansion::Mountain, 4, true,  "邓艾",     "Deng Ai",    "屯田/凿险/急袭", "Garrison", "【屯田】回合外失牌判定，非红桃置“田”(每张距离-1)。【凿险】3田觉醒减1上限获【急袭】：1田当【顺手牵羊】。", "Garrison: Off-turn loss judges; non-Heart = Field (-1 dist). Awaken at 3 Fields (-1 max HP) for Rapid Raid (1 Field = Snatch)."},
    {GeneralId::JiangWei,      Kingdom::Shu, Expansion::Mountain, 4, true,  "姜维",     "Jiang Wei",  "挑衅/志继", "Provoke",      "【挑衅】限1次，令能打到你的角色出【杀】否则弃其1牌。【志继】空手觉醒回1血或摸2牌。", "Provoke: 1/turn, foe in range must Slash you or lose 1 card. Legacy: Awaken empty-handed for +1 HP or draw 2."},
    {GeneralId::LiuShan,       Kingdom::Shu, Expansion::Mountain, 3, true,  "刘禅",     "Liu Shan",   "享乐/放权", "Delegate",     "【享乐】被【杀】时来源须多弃1张基本牌否则无效。【放权】跳过出牌，弃1手牌赐队友额外回合。", "Hedonism: Slash vs you costs attacker 1 extra Basic. Delegate: Skip Play, discard 1 to give ally extra turn."},
    {GeneralId::SunCe,         Kingdom::Wu,  Expansion::Mountain, 4, true,  "孙策",     "Sun Ce",     "激昂/魂姿", "Spirit",       "【激昂】用/被指定红【杀】或【决斗】摸1牌。【魂姿】1血觉醒减1上限获【英姿】【英魂】。", "Roar: Draw 1 on Red Slash or Duel. Spirit: Awaken at 1 HP (-1 max HP) to gain Heroic & Hero Soul."},
    {GeneralId::ZhangZhaoZhangHong,Kingdom::Wu,Expansion::Mountain,3,true,  "张昭张纮", "Two Zhangs", "直谏/固政", "Statecraft",   "【直谏】将装备装给他人并摸1牌。【固政】他人弃牌后返还1张并收走其余弃牌。", "Direct Counsel: Equip an ally & draw 1. Stabilize: Return 1 of a foe's discards & claim the rest."},
    {GeneralId::ZuoCi,         Kingdom::Qun, Expansion::Mountain, 3, true,  "左慈",     "Zuo Ci",     "化身/新生", "Incarnate",    "【化身】开局获2张化身牌，每回合可切换武将技能。【新生】每受1点伤害，再获得1张新化身牌。", "Incarnate: Start with 2 incarnations, switch each turn. Rebirth: Gain 1 new incarnation per 1 dmg taken."},
    {GeneralId::CaiWenji,      Kingdom::Qun, Expansion::Mountain, 3, false, "蔡文姬",   "Cai Wenji",  "悲歌/断肠", "Lament",       "【悲歌】有人受【杀】伤时弃1牌判定增益/惩罚。【断肠】杀死你者失去所有技能。", "Lament: Discard 1 on Slash dmg to judge boon/penalty. Heartbreak: Your killer loses all skills."},
};

const GeneralDef& generalDef(GeneralId id) {
    return kGenerals[static_cast<int>(id)];
}

const char* kingdomNameZh(Kingdom k) {
    switch (k) {
        case Kingdom::Wei: return "魏";
        case Kingdom::Shu: return "蜀";
        case Kingdom::Wu:  return "吴";
        case Kingdom::Qun: return "群";
    }
    return "?";
}

const char* kingdomNameEn(Kingdom k) {
    switch (k) {
        case Kingdom::Wei: return "Wei";
        case Kingdom::Shu: return "Shu";
        case Kingdom::Wu:  return "Wu";
        case Kingdom::Qun: return "Qun";
    }
    return "?";
}

const char* expansionNameZh(Expansion e) {
    switch (e) {
        case Expansion::Std:      return "标准";
        case Expansion::Wind:     return "风";
        case Expansion::Forest:   return "林";
        case Expansion::Fire:     return "火";
        case Expansion::Mountain: return "山";
    }
    return "?";
}

const char* expansionNameEn(Expansion e) {
    switch (e) {
        case Expansion::Std:      return "Std";
        case Expansion::Wind:     return "Wind";
        case Expansion::Forest:   return "Forest";
        case Expansion::Fire:     return "Fire";
        case Expansion::Mountain: return "Mtn";
    }
    return "?";
}

std::vector<GeneralId> allGenerals() {
    std::vector<GeneralId> v;
    v.reserve(static_cast<int>(GeneralId::COUNT));
    for (int i = 0; i < static_cast<int>(GeneralId::COUNT); ++i) {
        v.push_back(static_cast<GeneralId>(i));
    }
    return v;
}

} // namespace sgs
