#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace gd {

// Ranks: 0=2, 1=3, 2=4, 3=5, 4=6, 5=7, 6=8, 7=9, 8=10, 9=J, 10=Q, 11=K, 12=A, 13=SmallJoker, 14=BigJoker
constexpr int RANK_2 = 0;
constexpr int RANK_3 = 1;
constexpr int RANK_10 = 8;
constexpr int RANK_J = 9;
constexpr int RANK_Q = 10;
constexpr int RANK_K = 11;
constexpr int RANK_A = 12;
constexpr int RANK_SJ = 13;
constexpr int RANK_BJ = 14;

// Suits: 0=Spade, 1=Heart, 2=Club, 3=Diamond, 4=Joker
constexpr int SUIT_SPADE = 0;
constexpr int SUIT_HEART = 1;
constexpr int SUIT_CLUB = 2;
constexpr int SUIT_DIAMOND = 3;
constexpr int SUIT_JOKER = 4;

struct Card {
    int id = -1; // 0..107

    int deck() const { return id / 54; }
    int idxInDeck() const { return id % 54; }
    int rank() const {
        int i = id % 54;
        if (i == 52) return RANK_SJ;
        if (i == 53) return RANK_BJ;
        return i % 13;
    }
    int suit() const {
        int i = id % 54;
        if (i >= 52) return SUIT_JOKER;
        return i / 13;
    }
    bool isJoker() const { return rank() >= RANK_SJ; }
    bool isRed() const {
        int s = suit();
        return s == SUIT_HEART || s == SUIT_DIAMOND || rank() == RANK_BJ;
    }
    bool isWild(int levelRank) const {
        return suit() == SUIT_HEART && rank() == levelRank;
    }
    bool isTrump(int levelRank) const {
        return isJoker() || rank() == levelRank;
    }

    bool operator==(const Card& o) const { return id == o.id; }
    bool operator<(const Card& o) const { return id < o.id; }
};

// Strength of a rank in non-sequence combos (Single, Pair, Triple, FullHouse, Bomb)
// Returns 0..12 for normal ranks (skipping levelRank), 13 for levelRank, 14 for SJ, 15 for BJ.
int rankStrength(int rank, int levelRank);

const char* rankName(int rank);       // "2".."A", "小王", "大王"
const char* rankShort(int rank);      // "2".."A", "S", "B"
const char* suitSymbol(int suit);     // "♠", "♥", "♣", "♦", ""

enum class ComboType {
    Invalid = 0,
    Single,         // 单张 (1)
    Pair,           // 对子 (2)
    Triple,         // 三张 (3)
    FullHouse,      // 三带二 (5)
    Straight,       // 顺子 (5)
    Tube,           // 三连对 (6)
    SteelPlate,     // 钢板 / 二连三 (6)
    Bomb,           // 炸弹 (4, 5, 6..10)
    StraightFlush,  // 同花顺 (5)
    JokerBomb       // 天王炸 (4 jokers)
};

struct Combo {
    ComboType type = ComboType::Invalid;
    int mainValue = -1;     // Comparison key within same type/bombTier
    int cardCount = 0;      // Number of cards
    int bombTier = 0;       // 0=non-bomb, 1=4-bomb, 2=5-bomb, 3=StraightFlush, 4=6-bomb, ..., 100=JokerBomb
    std::vector<Card> cards;

    bool isValid() const { return type != ComboType::Invalid; }
    bool isBomb() const { return bombTier > 0; }
};

const char* comboTypeName(ComboType t);
std::string comboDisplayName(const Combo& c);

// Check if `a` strictly beats `b` (when `b` is invalid/empty, any valid `a` beats it).
bool comboBeats(const Combo& a, const Combo& b);

// Evaluate a set of cards as the strongest valid Guandan combo.
Combo evaluateCombo(const std::vector<Card>& cards, int levelRank);

// Evaluate a set of cards specifically trying to beat `target` (if target is valid).
// Handles ambiguous wild-card selections (e.g., wild completing a FullHouse vs Straight).
Combo evaluateComboAgainst(const std::vector<Card>& cards, int levelRank, const Combo& target);

// Generate all distinct legal plays from `hand` (if target is valid, only plays that beat `target`).
std::vector<Combo> generateLegalPlays(const std::vector<Card>& hand, int levelRank, const Combo& target);

// Sort modes for player hand
enum class SortMode {
    ByStrength = 0, // Descending trump/rank strength (default)
    BySuit,         // Grouped by suit (good for spotting Straight Flushes)
    ByCount         // Bombs & multi-cards first
};

void sortHand(std::vector<Card>& hand, int levelRank, SortMode mode);

} // namespace gd
