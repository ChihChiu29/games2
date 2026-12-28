#include "cards.h"

#include <algorithm>
#include <array>
#include <map>
#include <set>

namespace gd {

int rankStrength(int rank, int levelRank) {
    if (rank == RANK_BJ) return 15;
    if (rank == RANK_SJ) return 14;
    if (rank == levelRank) return 13;
    if (rank < levelRank) return rank;
    return rank - 1; // 0..11 for the 12 non-level ranks
}

const char* rankName(int rank) {
    static const char* kNames[15] = {
        "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "小王", "大王"
    };
    if (rank < 0 || rank > 14) return "?";
    return kNames[rank];
}

const char* rankShort(int rank) {
    static const char* kShort[15] = {
        "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "小", "大"
    };
    if (rank < 0 || rank > 14) return "?";
    return kShort[rank];
}

const char* suitSymbol(int suit) {
    static const char* kSuits[5] = { "♠", "♥", "♣", "♦", "" };
    if (suit < 0 || suit > 4) return "";
    return kSuits[suit];
}

const char* comboTypeName(ComboType t) {
    switch (t) {
        case ComboType::Single:        return "单张";
        case ComboType::Pair:          return "对子";
        case ComboType::Triple:        return "三张";
        case ComboType::FullHouse:     return "三带二";
        case ComboType::Straight:      return "顺子";
        case ComboType::Tube:          return "三连对";
        case ComboType::SteelPlate:    return "钢板";
        case ComboType::Bomb:          return "炸弹";
        case ComboType::StraightFlush: return "同花顺";
        case ComboType::JokerBomb:     return "天王炸";
        default:                       return "无效";
    }
}

std::string comboDisplayName(const Combo& c) {
    if (!c.isValid()) return "";
    if (c.type == ComboType::Bomb) {
        return std::to_string(c.cardCount) + "炸!";
    }
    return comboTypeName(c.type);
}

bool comboBeats(const Combo& a, const Combo& b) {
    if (!a.isValid()) return false;
    if (!b.isValid()) return true;
    if (a.bombTier > 0 || b.bombTier > 0) {
        if (a.bombTier != b.bombTier) return a.bombTier > b.bombTier;
        return a.mainValue > b.mainValue;
    }
    if (a.type != b.type || a.cardCount != b.cardCount) return false;
    return a.mainValue > b.mainValue;
}

// Helper: natural sequence rank at offset (start=0 means A-low: A,2,3,4,5; start=1 means 2,3,4,5,6; ...; start=9 means 10,J,Q,K,A)
static int seqRankAt(int start, int offset) {
    int pos = start + offset; // 0=A(low), 1=2, 2=3, ..., 12=K, 13=A(high)
    if (pos == 0 || pos == 13) return RANK_A;
    return pos - 1; // 1->0(RANK_2), ..., 12->11(RANK_K)
}

// Return all valid Combo interpretations of `cards` (handles wild cards cleanly)
static std::vector<Combo> evaluateAllInterpretations(const std::vector<Card>& cards, int levelRank) {
    std::vector<Combo> out;
    int n = static_cast<int>(cards.size());
    if (n == 0 || n > 10) return out;

    int wilds = 0;
    std::array<int, 15> cnt{};
    std::array<int, 4> suitCnt{};
    int nonWildCount = 0;
    int nonWildSuit = -1;
    bool allSameSuit = true;

    for (const Card& c : cards) {
        if (c.isWild(levelRank)) {
            wilds++;
        } else {
            cnt[c.rank()]++;
            nonWildCount++;
            if (c.isJoker()) {
                allSameSuit = false;
            } else {
                suitCnt[c.suit()]++;
                if (nonWildSuit == -1) nonWildSuit = c.suit();
                else if (nonWildSuit != c.suit()) allSameSuit = false;
            }
        }
    }

    bool hasJoker = (cnt[RANK_SJ] > 0 || cnt[RANK_BJ] > 0);
    int distinctNonWildRanks = 0;
    int singleRank = -1;
    for (int r = 0; r < 15; ++r) {
        if (cnt[r] > 0) {
            distinctNonWildRanks++;
            singleRank = r;
        }
    }

    auto push = [&](ComboType t, int mv, int tier) {
        Combo c;
        c.type = t;
        c.mainValue = mv;
        c.cardCount = n;
        c.bombTier = tier;
        c.cards = cards;
        out.push_back(std::move(c));
    };

    // 1. Single
    if (n == 1) {
        int r = cards[0].rank();
        push(ComboType::Single, rankStrength(r, levelRank), 0);
        return out;
    }

    // 2. Joker Bomb (天王炸: exactly 2 Small + 2 Big Jokers, no wild substitution)
    if (n == 4 && wilds == 0 && cnt[RANK_SJ] == 2 && cnt[RANK_BJ] == 2) {
        push(ComboType::JokerBomb, 100, 100);
        return out;
    }

    // 3. Pair (2)
    if (n == 2) {
        if (wilds == 2) {
            push(ComboType::Pair, rankStrength(levelRank, levelRank), 0);
        } else if (wilds == 1) {
            if (!hasJoker) {
                push(ComboType::Pair, rankStrength(singleRank, levelRank), 0);
            }
        } else if (distinctNonWildRanks == 1) {
            // Two jokers of same rank (SS or BB) is a valid pair in Guandan!
            push(ComboType::Pair, rankStrength(singleRank, levelRank), 0);
        }
        return out;
    }

    // 4. Triple (3)
    if (n == 3) {
        if (!hasJoker) {
            if (nonWildCount == 0) {
                // impossible with 2 decks (max 2 wilds)
            } else if (distinctNonWildRanks == 1) {
                push(ComboType::Triple, rankStrength(singleRank, levelRank), 0);
            }
        }
        return out;
    }

    // 5. Bomb (4..10 of same non-joker rank)
    if (n >= 4 && !hasJoker) {
        if (distinctNonWildRanks == 1 && singleRank < RANK_SJ) {
            int tier = (n == 4) ? 1 : (n == 5) ? 2 : (n - 2); // 4->1, 5->2, (SF=3), 6->4, 7->5, 8->6...
            push(ComboType::Bomb, rankStrength(singleRank, levelRank), tier);
        }
    }

    // 6. Full House (三带二, 5 cards)
    if (n == 5) {
        // Note: pair can be two identical jokers (e.g., 555 + SS or 555 + BB),
        // wilds cannot substitute for jokers.
        if (cnt[RANK_SJ] == 2 && cnt[RANK_BJ] == 0) {
            // Pair is SS; remaining 3 cards (non-jokers + wilds) must form a triple
            int remRanks = 0, tr = -1;
            for (int r = 0; r < 13; ++r) if (cnt[r] > 0) { remRanks++; tr = r; }
            if (remRanks == 1) {
                push(ComboType::FullHouse, rankStrength(tr, levelRank), 0);
            }
        } else if (cnt[RANK_BJ] == 2 && cnt[RANK_SJ] == 0) {
            int remRanks = 0, tr = -1;
            for (int r = 0; r < 13; ++r) if (cnt[r] > 0) { remRanks++; tr = r; }
            if (remRanks == 1) {
                push(ComboType::FullHouse, rankStrength(tr, levelRank), 0);
            }
        } else if (!hasJoker && distinctNonWildRanks == 2) {
            // Two distinct non-joker ranks rA, rB
            int rA = -1, rB = -1;
            for (int r = 0; r < 13; ++r) {
                if (cnt[r] > 0) {
                    if (rA == -1) rA = r; else rB = r;
                }
            }
            // Try rA as triple, rB as pair
            if (cnt[rA] <= 3 && cnt[rB] <= 2 && (3 - cnt[rA]) + (2 - cnt[rB]) == wilds) {
                push(ComboType::FullHouse, rankStrength(rA, levelRank), 0);
            }
            // Try rB as triple, rA as pair
            if (cnt[rB] <= 3 && cnt[rA] <= 2 && (3 - cnt[rB]) + (2 - cnt[rA]) == wilds) {
                push(ComboType::FullHouse, rankStrength(rB, levelRank), 0);
            }
        }
    }

    // 7. Straight & Straight Flush (5 consecutive cards, no jokers)
    if (n == 5 && !hasJoker) {
        // All non-wild cards must have count <= 1
        bool uniqueRanks = true;
        for (int r = 0; r < 13; ++r) if (cnt[r] > 1) uniqueRanks = false;
        if (uniqueRanks) {
            for (int start = 9; start >= 0; --start) {
                int matched = 0;
                for (int k = 0; k < 5; ++k) {
                    if (cnt[seqRankAt(start, k)] == 1) matched++;
                }
                if (matched == nonWildCount && matched + wilds == 5) {
                    if (allSameSuit) {
                        push(ComboType::StraightFlush, start, 3);
                    }
                    push(ComboType::Straight, start, 0);
                }
            }
        }
    }

    // 8. Tube (三连对, 6 cards: 3 consecutive pairs, no jokers)
    if (n == 6 && !hasJoker) {
        bool maxTwo = true;
        for (int r = 0; r < 13; ++r) if (cnt[r] > 2) maxTwo = false;
        if (maxTwo) {
            for (int start = 11; start >= 0; --start) {
                int used = 0;
                for (int k = 0; k < 3; ++k) {
                    used += cnt[seqRankAt(start, k)];
                }
                if (used == nonWildCount && used + wilds == 6) {
                    push(ComboType::Tube, start, 0);
                }
            }
        }
    }

    // 9. Steel Plate (钢板, 6 cards: 2 consecutive triples, no jokers)
    if (n == 6 && !hasJoker) {
        bool maxThree = true;
        for (int r = 0; r < 13; ++r) if (cnt[r] > 3) maxThree = false;
        if (maxThree) {
            for (int start = 12; start >= 0; --start) {
                int used = 0;
                for (int k = 0; k < 2; ++k) {
                    used += cnt[seqRankAt(start, k)];
                }
                if (used == nonWildCount && used + wilds == 6) {
                    push(ComboType::SteelPlate, start, 0);
                }
            }
        }
    }

    return out;
}

Combo evaluateCombo(const std::vector<Card>& cards, int levelRank) {
    auto all = evaluateAllInterpretations(cards, levelRank);
    if (all.empty()) return Combo{};
    // Pick highest bombTier, then highest mainValue
    Combo best = all[0];
    for (size_t i = 1; i < all.size(); ++i) {
        if (all[i].bombTier > best.bombTier ||
            (all[i].bombTier == best.bombTier && all[i].mainValue > best.mainValue)) {
            best = all[i];
        }
    }
    return best;
}

Combo evaluateComboAgainst(const std::vector<Card>& cards, int levelRank, const Combo& target) {
    if (!target.isValid()) return evaluateCombo(cards, levelRank);
    auto all = evaluateAllInterpretations(cards, levelRank);
    Combo best;
    for (const Combo& c : all) {
        if (comboBeats(c, target)) {
            if (!best.isValid() ||
                c.bombTier > best.bombTier ||
                (c.bombTier == best.bombTier && c.mainValue > best.mainValue)) {
                best = c;
            }
        }
    }
    return best;
}

// ---- Legal Move Generator ----

std::vector<Combo> generateLegalPlays(const std::vector<Card>& hand, int levelRank, const Combo& target) {
    std::vector<Combo> results;
    if (hand.empty()) return results;

    std::vector<Card> wildCards;
    std::array<std::vector<Card>, 15> byRank;
    std::array<std::array<std::vector<Card>, 13>, 4> bySuitRank;

    for (const Card& c : hand) {
        if (c.isWild(levelRank)) {
            wildCards.push_back(c);
        } else {
            byRank[c.rank()].push_back(c);
            if (!c.isJoker()) {
                bySuitRank[c.suit()][c.rank()].push_back(c);
            }
        }
    }
    int numWilds = static_cast<int>(wildCards.size());

    auto addIfLegal = [&](ComboType t, int mv, int tier, std::vector<Card> cards) {
        Combo c;
        c.type = t;
        c.mainValue = mv;
        c.cardCount = static_cast<int>(cards.size());
        c.bombTier = tier;
        c.cards = std::move(cards);
        if (comboBeats(c, target)) {
            results.push_back(std::move(c));
        }
    };

    bool freeLead = !target.isValid();
    bool wantType[11]{};
    if (freeLead) {
        for (int i = 1; i <= 10; ++i) wantType[i] = true;
    } else {
        wantType[static_cast<int>(target.type)] = true;
        // Bombs can always beat non-bombs or smaller bombs
        wantType[static_cast<int>(ComboType::Bomb)] = true;
        wantType[static_cast<int>(ComboType::StraightFlush)] = true;
        wantType[static_cast<int>(ComboType::JokerBomb)] = true;
    }

    // 1. Singles
    if (wantType[static_cast<int>(ComboType::Single)]) {
        for (int r = 0; r < 15; ++r) {
            if (!byRank[r].empty()) {
                addIfLegal(ComboType::Single, rankStrength(r, levelRank), 0, { byRank[r][0] });
            }
        }
        if (numWilds > 0 && byRank[levelRank].empty()) {
            addIfLegal(ComboType::Single, rankStrength(levelRank, levelRank), 0, { wildCards[0] });
        }
    }

    // 2. Pairs
    if (wantType[static_cast<int>(ComboType::Pair)]) {
        for (int r = 0; r < 15; ++r) {
            int c = static_cast<int>(byRank[r].size());
            if (c >= 2) {
                addIfLegal(ComboType::Pair, rankStrength(r, levelRank), 0, { byRank[r][0], byRank[r][1] });
            } else if (c == 1 && r < RANK_SJ && numWilds >= 1) {
                addIfLegal(ComboType::Pair, rankStrength(r, levelRank), 0, { byRank[r][0], wildCards[0] });
            }
        }
        if (numWilds == 2 && byRank[levelRank].size() < 2) {
            addIfLegal(ComboType::Pair, rankStrength(levelRank, levelRank), 0, { wildCards[0], wildCards[1] });
        }
    }

    // 3. Triples
    if (wantType[static_cast<int>(ComboType::Triple)]) {
        for (int r = 0; r < 13; ++r) {
            int c = static_cast<int>(byRank[r].size());
            if (c >= 3) {
                addIfLegal(ComboType::Triple, rankStrength(r, levelRank), 0,
                           { byRank[r][0], byRank[r][1], byRank[r][2] });
            } else if (c >= 1 && c + numWilds >= 3) {
                std::vector<Card> v(byRank[r].begin(), byRank[r].end());
                for (int w = 0; w < 3 - c; ++w) v.push_back(wildCards[w]);
                addIfLegal(ComboType::Triple, rankStrength(r, levelRank), 0, std::move(v));
            }
        }
    }

    // 4. Full House (三带二)
    if (wantType[static_cast<int>(ComboType::FullHouse)]) {
        // Collect candidate pairs (preferring natural pairs first)
        struct PairCand { int rank; int wUsed; std::vector<Card> cards; };
        std::vector<PairCand> pairs;
        for (int r = 0; r < 15; ++r) {
            int c = static_cast<int>(byRank[r].size());
            if (c >= 2) {
                pairs.push_back({ r, 0, { byRank[r][0], byRank[r][1] } });
            } else if (c == 1 && r < RANK_SJ && numWilds >= 1) {
                pairs.push_back({ r, 1, { byRank[r][0], wildCards[0] } });
            }
        }
        // Note: 2 wilds + natural triple is a 5-Bomb (generated in step 8), never a FullHouse.

        for (int tr = 0; tr < 13; ++tr) {
            int c = static_cast<int>(byRank[tr].size());
            int needW = (c >= 3) ? 0 : (3 - c);
            if (c == 0 || needW > numWilds) continue;
            // Pick up to 2 best kicker pairs (lowest natural pair, or lowest pair)
            int addedForTr = 0;
            // Sort pairs by strength ascending so lowest kicker is picked first
            std::vector<int> pIdx;
            for (int i = 0; i < static_cast<int>(pairs.size()); ++i) {
                if (pairs[i].rank == tr) continue;
                if (needW + pairs[i].wUsed > numWilds) continue;
                pIdx.push_back(i);
            }
            std::sort(pIdx.begin(), pIdx.end(), [&](int a, int b) {
                if (pairs[a].wUsed != pairs[b].wUsed) return pairs[a].wUsed < pairs[b].wUsed;
                return rankStrength(pairs[a].rank, levelRank) < rankStrength(pairs[b].rank, levelRank);
            });
            for (int idx : pIdx) {
                std::vector<Card> v;
                int take = std::min(3, c);
                for (int k = 0; k < take; ++k) v.push_back(byRank[tr][k]);
                for (int w = 0; w < needW; ++w) v.push_back(wildCards[w]);
                // Append pair cards using remaining wilds if needed
                if (pairs[idx].wUsed == 0) {
                    v.push_back(pairs[idx].cards[0]);
                    v.push_back(pairs[idx].cards[1]);
                } else {
                    int pr = pairs[idx].rank;
                    int pTake = std::min(2, static_cast<int>(byRank[pr].size()));
                    if (pairs[idx].wUsed == 2) pTake = 0;
                    for (int k = 0; k < pTake; ++k) v.push_back(byRank[pr][k]);
                    for (int w = 0; w < pairs[idx].wUsed; ++w) v.push_back(wildCards[needW + w]);
                }
                addIfLegal(ComboType::FullHouse, rankStrength(tr, levelRank), 0, std::move(v));
                if (++addedForTr >= 2) break;
            }
        }
    }

    // 5. Straight (顺子, 5 cards)
    if (wantType[static_cast<int>(ComboType::Straight)]) {
        for (int start = 0; start <= 9; ++start) {
            int missing = 0;
            for (int k = 0; k < 5; ++k) {
                if (byRank[seqRankAt(start, k)].empty()) missing++;
            }
            if (missing <= numWilds) {
                std::vector<Card> v;
                int wIdx = 0;
                int firstSuit = -1;
                bool allSameSuit = true;
                for (int k = 0; k < 5; ++k) {
                    int r = seqRankAt(start, k);
                    if (!byRank[r].empty()) {
                        Card picked = byRank[r][0];
                        v.push_back(picked);
                        if (firstSuit < 0) firstSuit = picked.suit();
                        else if (picked.suit() != firstSuit) allSameSuit = false;
                    } else {
                        v.push_back(wildCards[wIdx++]);
                    }
                }
                if (allSameSuit && firstSuit >= 0) {
                    // Try swapping one non-wild card to a different suit so we never downgrade a StraightFlush to a plain Straight
                    for (int k = 0; k < 5 && allSameSuit; ++k) {
                        int r = seqRankAt(start, k);
                        if (byRank[r].size() > 1) {
                            for (const Card& alt : byRank[r]) {
                                if (alt.suit() != firstSuit) {
                                    v[k] = alt;
                                    allSameSuit = false;
                                    break;
                                }
                            }
                        }
                    }
                }
                if (!allSameSuit) {
                    addIfLegal(ComboType::Straight, start, 0, std::move(v));
                }
            }
        }
    }

    // 6. Tube (三连对, 6 cards)
    if (wantType[static_cast<int>(ComboType::Tube)]) {
        for (int start = 0; start <= 11; ++start) {
            int missing = 0;
            for (int k = 0; k < 3; ++k) {
                int have = std::min(2, static_cast<int>(byRank[seqRankAt(start, k)].size()));
                missing += (2 - have);
            }
            if (missing <= numWilds) {
                std::vector<Card> v;
                int wIdx = 0;
                for (int k = 0; k < 3; ++k) {
                    int r = seqRankAt(start, k);
                    int have = std::min(2, static_cast<int>(byRank[r].size()));
                    for (int j = 0; j < have; ++j) v.push_back(byRank[r][j]);
                    for (int j = have; j < 2; ++j) v.push_back(wildCards[wIdx++]);
                }
                addIfLegal(ComboType::Tube, start, 0, std::move(v));
            }
        }
    }

    // 7. Steel Plate (钢板, 6 cards)
    if (wantType[static_cast<int>(ComboType::SteelPlate)]) {
        for (int start = 0; start <= 12; ++start) {
            int missing = 0;
            for (int k = 0; k < 2; ++k) {
                int have = std::min(3, static_cast<int>(byRank[seqRankAt(start, k)].size()));
                missing += (3 - have);
            }
            if (missing <= numWilds) {
                std::vector<Card> v;
                int wIdx = 0;
                for (int k = 0; k < 2; ++k) {
                    int r = seqRankAt(start, k);
                    int have = std::min(3, static_cast<int>(byRank[r].size()));
                    for (int j = 0; j < have; ++j) v.push_back(byRank[r][j]);
                    for (int j = have; j < 3; ++j) v.push_back(wildCards[wIdx++]);
                }
                addIfLegal(ComboType::SteelPlate, start, 0, std::move(v));
            }
        }
    }

    // 8. Bombs (4..10 cards)
    if (wantType[static_cast<int>(ComboType::Bomb)]) {
        for (int r = 0; r < 13; ++r) {
            int c = static_cast<int>(byRank[r].size());
            if (c == 0) continue;
            int maxSz = c + numWilds;
            for (int sz = std::max(4, c); sz <= maxSz; ++sz) {
                int needW = std::max(0, sz - c);
                if (needW > numWilds) continue;
                std::vector<Card> v;
                for (int k = 0; k < std::min(sz, c); ++k) v.push_back(byRank[r][k]);
                for (int w = 0; w < needW; ++w) v.push_back(wildCards[w]);
                int tier = (sz == 4) ? 1 : (sz == 5) ? 2 : (sz - 2);
                addIfLegal(ComboType::Bomb, rankStrength(r, levelRank), tier, std::move(v));
            }
        }
    }

    // 9. Straight Flush (同花顺, tier 3)
    if (wantType[static_cast<int>(ComboType::StraightFlush)]) {
        for (int s = 0; s < 4; ++s) {
            for (int start = 0; start <= 9; ++start) {
                int missing = 0;
                for (int k = 0; k < 5; ++k) {
                    if (bySuitRank[s][seqRankAt(start, k)].empty()) missing++;
                }
                if (missing <= numWilds) {
                    std::vector<Card> v;
                    int wIdx = 0;
                    for (int k = 0; k < 5; ++k) {
                        int r = seqRankAt(start, k);
                        if (!bySuitRank[s][r].empty()) v.push_back(bySuitRank[s][r][0]);
                        else v.push_back(wildCards[wIdx++]);
                    }
                    addIfLegal(ComboType::StraightFlush, start, 3, std::move(v));
                }
            }
        }
    }

    // 10. Joker Bomb (天王炸, tier 100)
    if (wantType[static_cast<int>(ComboType::JokerBomb)]) {
        if (byRank[RANK_SJ].size() == 2 && byRank[RANK_BJ].size() == 2) {
            addIfLegal(ComboType::JokerBomb, 100, 100,
                       { byRank[RANK_SJ][0], byRank[RANK_SJ][1], byRank[RANK_BJ][0], byRank[RANK_BJ][1] });
        }
    }

    return results;
}

void sortHand(std::vector<Card>& hand, int levelRank, SortMode mode) {
    if (mode == SortMode::ByStrength) {
        std::sort(hand.begin(), hand.end(), [&](const Card& a, const Card& b) {
            // Wild cards slightly prioritized within level cards
            int sa = rankStrength(a.rank(), levelRank);
            int sb = rankStrength(b.rank(), levelRank);
            if (sa != sb) return sa > sb;
            bool wa = a.isWild(levelRank), wb = b.isWild(levelRank);
            if (wa != wb) return wa > wb;
            if (a.suit() != b.suit()) return a.suit() < b.suit();
            return a.id < b.id;
        });
    } else if (mode == SortMode::BySuit) {
        std::sort(hand.begin(), hand.end(), [&](const Card& a, const Card& b) {
            bool wa = a.isWild(levelRank), wb = b.isWild(levelRank);
            if (wa != wb) return wa > wb;
            if (a.isJoker() != b.isJoker()) return a.isJoker() > b.isJoker();
            if (a.suit() != b.suit()) return a.suit() < b.suit();
            if (a.rank() != b.rank()) return a.rank() > b.rank();
            return a.id < b.id;
        });
    } else {
        // ByCount: Bombs (count >= 4) first, then triples, pairs, singles
        std::array<int, 15> cnt{};
        for (const Card& c : hand) cnt[c.rank()]++;
        std::sort(hand.begin(), hand.end(), [&](const Card& a, const Card& b) {
            bool wa = a.isWild(levelRank), wb = b.isWild(levelRank);
            if (wa != wb) return wa > wb;
            int ca = a.isJoker() ? (cnt[RANK_SJ] + cnt[RANK_BJ] == 4 ? 10 : cnt[a.rank()]) : cnt[a.rank()];
            int cb = b.isJoker() ? (cnt[RANK_SJ] + cnt[RANK_BJ] == 4 ? 10 : cnt[b.rank()]) : cnt[b.rank()];
            if (ca != cb) return ca > cb;
            int sa = rankStrength(a.rank(), levelRank);
            int sb = rankStrength(b.rank(), levelRank);
            if (sa != sb) return sa > sb;
            if (a.suit() != b.suit()) return a.suit() < b.suit();
            return a.id < b.id;
        });
    }
}

} // namespace gd
