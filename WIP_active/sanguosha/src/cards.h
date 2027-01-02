#pragma once

#include "i18n.h"
#include <cstdint>
#include <string>
#include <vector>

namespace sgs {

enum class Suit : uint8_t {
    Spade = 0,   // ♠
    Heart = 1,   // ♥
    Club = 2,    // ♣
    Diamond = 3, // ♦
    None = 4     // Colorless virtual card (e.g. Spear 1R+1B, ShenSu)
};

enum class CardCat : uint8_t {
    Basic = 0,
    Trick,
    DelayTrick,
    Weapon,
    Armor,
    HorseMinus,
    HorsePlus
};

enum class CardKind : uint8_t {
    // Basic
    Slash = 0,
    FireSlash,
    ThunderSlash,
    Dodge,
    Peach,
    Wine,
    // Immediate Tricks
    Dismantle,      // 过河拆桥
    Snatch,         // 顺手牵羊
    ExNihilo,       // 无中生有
    Duel,           // 决斗
    SavageAssault,  // 南蛮入侵
    ArcheryAttack,  // 万箭齐发
    PeachGarden,    // 桃园结义
    AmazingGrace,   // 五谷丰登
    Collateral,     // 借刀杀人
    Nullification,  // 无懈可击
    IronChain,      // 铁索连环
    FireAttack,     // 火攻
    // Delay Tricks
    Indulgence,     // 乐不思蜀
    SupplyShortage, // 兵粮寸断
    Lightning,      // 闪电
    // Weapons
    Crossbow,       // 诸葛连弩 (1)
    Qinggang,       // 青釭剑 (2)
    DoubleSwords,   // 雌雄双股剑 (2)
    IceSword,       // 寒冰剑 (2)
    GudingBlade,    // 古锭刀 (2)
    Axe,            // 贯石斧 (3)
    Blade,          // 青龙偃月刀 (3)
    Spear,          // 丈八蛇矛 (3)
    Halberd,        // 方天画戟 (4)
    FeatherFan,     // 朱雀羽扇 (4)
    KylinBow,       // 麒麟弓 (5)
    // Armors
    EightDiagrams,  // 八卦阵
    RenwangShield,  // 仁王盾
    VineArmor,      // 藤甲
    SilverLion,     // 白银狮子
    // Horses
    HorseMinus1,    // -1马 (赤兔/大宛/紫骍)
    HorsePlus1,     // +1马 (爪黄飞电/的卢/绝影/骅骝)
    COUNT
};

struct Card {
    uint16_t id = 0;
    CardKind kind = CardKind::Slash;
    Suit suit = Suit::Spade;
    uint8_t rank = 1; // 1=A .. 13=K
    CardKind origKind = CardKind::Slash;

    bool isRed() const { return suit == Suit::Heart || suit == Suit::Diamond; }
    bool isBlack() const { return suit == Suit::Spade || suit == Suit::Club; }
    bool isSlash() const {
        return kind == CardKind::Slash || kind == CardKind::FireSlash || kind == CardKind::ThunderSlash;
    }
    CardCat category() const;
    int weaponRange() const;
};

struct CardInfo {
    CardKind kind;
    CardCat cat;
    int weaponRange;
    const char* nameZh;
    const char* nameEn;
    const char* shortZh;
    const char* shortEn;
    const char* descZh;
    const char* descEn;
};

const CardInfo& cardInfo(CardKind k);
const char* suitSymbol(Suit s);
const char* rankLabel(uint8_t rank);
std::string formatCardShort(const Card& c, Lang lang);
std::vector<Card> buildStandardMilitaryDeck();

} // namespace sgs
