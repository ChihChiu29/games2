#include "ai.h"

#include <algorithm>
#include <array>
#include <cmath>

namespace gd {

const char* difficultyName(Difficulty d) {
    switch (d) {
        case Difficulty::Easy:     return "简单 AI";
        case Difficulty::Normal:   return "普通 AI";
        case Difficulty::RlElite:  return "RL 精英";
        case Difficulty::RlMaster: return "RL 大师";
    }
    return "普通 AI";
}

const char* difficultySubLabel(Difficulty d) {
    switch (d) {
        case Difficulty::Easy:     return "规则入门";
        case Difficulty::Normal:   return "规则进阶";
        case Difficulty::RlElite:  return "DanLM 探索";
        case Difficulty::RlMaster: return "DanLM 最强";
    }
    return "";
}

Card chooseHighestTributeCard(const std::vector<Card>& hand, int levelRank) {
    Card best = hand[0];
    int bestStr = -1;
    for (const Card& c : hand) {
        if (c.isWild(levelRank)) continue;
        int s = rankStrength(c.rank(), levelRank);
        if (s > bestStr) {
            bestStr = s;
            best = c;
        }
    }
    return best;
}

Card chooseAiReturnCard(const std::vector<Card>& hand, int levelRank) {
    std::array<int, 15> cnt{};
    for (const Card& c : hand) cnt[c.rank()]++;

    Card best;
    int bestScore = 1000000;
    for (const Card& c : hand) {
        if (c.isJoker() || c.isWild(levelRank)) continue;
        // Official rule: return card must be <= 10 (natural rank <= RANK_10)
        if (c.rank() > RANK_10) continue;
        // Prefer returning isolated low junk cards (not breaking bombs/triples/pairs, not trump)
        int score = rankStrength(c.rank(), levelRank) * 10;
        if (c.rank() == levelRank) score += 200;
        if (cnt[c.rank()] >= 4) score += 500;
        else if (cnt[c.rank()] == 3) score += 120;
        else if (cnt[c.rank()] == 2) score += 60;
        if (score < bestScore) {
            bestScore = score;
            best = c;
        }
    }
    if (best.id >= 0) return best;
    // Defensive fallback if somehow all cards > 10
    for (const Card& c : hand) {
        if (!c.isWild(levelRank) && !c.isJoker()) return c;
    }
    return hand[0];
}

// Count how many bombs exist in a hand (quick heuristic for hand strength)
static int countNaturalBombs(const std::vector<Card>& hand, int levelRank) {
    std::array<int, 15> cnt{};
    for (const Card& c : hand) {
        if (!c.isWild(levelRank)) cnt[c.rank()]++;
    }
    int bombs = 0;
    for (int r = 0; r < 13; ++r) {
        if (cnt[r] >= 4) bombs++;
    }
    if (cnt[RANK_SJ] == 2 && cnt[RANK_BJ] == 2) bombs++;
    return bombs;
}

Combo chooseAiPlay(const std::vector<Card>& hand, const AiContext& ctx) {
    bool freeLead = !ctx.lastCombo.isValid();
    auto plays = generateLegalPlays(hand, ctx.levelRank, ctx.lastCombo);
    if (plays.empty()) return Combo{};

    // Immediate win check: if any legal play empties our hand, play it immediately!
    for (const Combo& p : plays) {
        if (p.cardCount == static_cast<int>(hand.size())) {
            return p;
        }
    }

    // ---- DanLM V1 Reinforcement Learning Inference (RL 精英 / RL 大师) ----
    if (isRlDifficulty(ctx.difficulty) && ctx.tokenizer != nullptr && globalDanLM().isLoaded()) {
        // Cap candidate list to at most 80 moves to keep mobile/Switch inference snappy (<30ms)
        if (plays.size() > 80) {
            std::stable_sort(plays.begin(), plays.end(), [](const Combo& a, const Combo& b) {
                if (a.isBomb() != b.isBomb()) return a.isBomb();
                if (a.cardCount != b.cardCount) return a.cardCount > b.cardCount;
                return a.mainValue < b.mainValue;
            });
            plays.resize(80);
        }

        bool includePass = !freeLead;
        auto qVals = globalDanLM().scoreCandidates(*ctx.tokenizer, hand, ctx.levelRank, includePass, plays);
        if (qVals.size() == plays.size() + (includePass ? 1 : 0)) {
            int chosenIdx = 0;
            if (ctx.difficulty == Difficulty::RlMaster || qVals.size() == 1) {
                // Greedy argmax — full #1 Botzone DanLM V1 strength
                chosenIdx = static_cast<int>(
                    std::max_element(qVals.begin(), qVals.end()) - qVals.begin());
            } else {
                // RL Elite: Boltzmann sampling over top-3 Q-value moves (temp = 0.14)
                std::vector<int> order(qVals.size());
                for (size_t i = 0; i < order.size(); ++i) order[i] = static_cast<int>(i);
                size_t k = std::min<size_t>(3, order.size());
                std::partial_sort(order.begin(), order.begin() + k, order.end(),
                                  [&](int a, int b) { return qVals[a] > qVals[b]; });
                float maxQ = qVals[order[0]];
                float weights[3]{};
                float sumW = 0.0f;
                for (size_t i = 0; i < k; ++i) {
                    weights[i] = std::exp((qVals[order[i]] - maxQ) / 0.14f);
                    sumW += weights[i];
                }
                // Deterministic-friendly pseudo-random draw using hand + seat state
                uint32_t seed = static_cast<uint32_t>(hand.size() * 2654435761u ^
                                (ctx.seat * 1013904223u) ^ (plays[0].cards[0].id * 1664525u));
                float u = static_cast<float>(seed & 0xFFFF) / 65536.0f * sumW;
                float acc = 0.0f;
                chosenIdx = order[0];
                for (size_t i = 0; i < k; ++i) {
                    acc += weights[i];
                    if (u <= acc) { chosenIdx = order[i]; break; }
                }
            }

            if (includePass) {
                if (chosenIdx == 0) return Combo{}; // PASS
                return plays[chosenIdx - 1];
            }
            return plays[chosenIdx];
        }
    }

    int partner = (ctx.seat + 2) % 4;
    int opp1 = (ctx.seat + 1) % 4;
    int opp2 = (ctx.seat + 3) % 4;
    bool partnerWonLast = (!freeLead && ctx.lastPlayer == partner);
    int minOppCards = 27;
    if (!ctx.finished[opp1]) minOppCards = std::min(minOppCards, ctx.handCounts[opp1]);
    if (!ctx.finished[opp2]) minOppCards = std::min(minOppCards, ctx.handCounts[opp2]);
    bool oppDanger = (minOppCards <= 5);
    bool partnerLow = (!ctx.finished[partner] && ctx.handCounts[partner] <= 3);

    // Count rank frequencies in current hand
    std::array<int, 15> rankCnt{};
    for (const Card& c : hand) {
        if (!c.isWild(ctx.levelRank)) rankCnt[c.rank()]++;
    }

    // If teammate played last, decide whether to pass
    if (partnerWonLast) {
        // Never bomb your own teammate
        if (ctx.lastCombo.isBomb()) return Combo{};
        // If teammate is low on cards or played a strong/multi-card combo, let them keep lead
        if (ctx.difficulty != Difficulty::Easy) {
            if (partnerLow) return Combo{};
            if (ctx.lastCombo.cardCount >= 5) return Combo{};
            if (ctx.lastCombo.type == ComboType::Single && ctx.lastCombo.mainValue >= 10) return Combo{};
            if (ctx.lastCombo.type == ComboType::Pair && ctx.lastCombo.mainValue >= 9) return Combo{};
            if (ctx.lastCombo.type == ComboType::Triple && ctx.lastCombo.mainValue >= 8) return Combo{};
        }
    }

    // Score every candidate play
    double bestScore = -1e9;
    int bestIdx = -1;

    for (int i = 0; i < static_cast<int>(plays.size()); ++i) {
        const Combo& p = plays[i];
        double score = 0.0;

        // Count wilds used and whether this breaks a natural bomb or triple/pair
        int wildsUsed = 0;
        int breaksBomb = 0;
        int breaksTriple = 0;
        int breaksPair = 0;
        std::array<int, 15> usedRank{};
        for (const Card& c : p.cards) {
            if (c.isWild(ctx.levelRank)) wildsUsed++;
            else usedRank[c.rank()]++;
        }
        for (int r = 0; r < 15; ++r) {
            if (usedRank[r] == 0) continue;
            int total = rankCnt[r];
            if (total >= 4 && !p.isBomb()) breaksBomb++;
            else if (total == 3 && usedRank[r] < 3) breaksTriple++;
            else if (total == 2 && usedRank[r] < 2) breaksPair++;
        }

        if (freeLead) {
            // Prefer shedding multi-card combos (Straight, FullHouse, Tube, SteelPlate) over singles
            if (!p.isBomb()) {
                score += p.cardCount * 14.0;
                if (p.type == ComboType::Straight || p.type == ComboType::Tube || p.type == ComboType::SteelPlate) {
                    score += 18.0;
                } else if (p.type == ComboType::FullHouse) {
                    score += 14.0;
                }
                // Prefer lower mainValue when leading so we keep high cards for control
                score -= p.mainValue * 2.8;
            } else {
                // Save bombs on free lead unless we have very few cards left
                score -= 90.0 + p.bombTier * 20.0;
                if (hand.size() <= 7) score += 75.0;
            }

            // Partner feeding in Master/Normal mode
            if (ctx.difficulty != Difficulty::Easy && !ctx.finished[partner]) {
                if (ctx.handCounts[partner] == 1 && p.type == ComboType::Single && p.mainValue <= 5) {
                    score += 45.0;
                } else if (ctx.handCounts[partner] == 2 && p.type == ComboType::Pair && p.mainValue <= 5) {
                    score += 45.0;
                }
            }
        } else {
            // Responding to someone else's play
            if (partnerWonLast) {
                if (p.isBomb()) continue; // Never bomb partner
                // Only overtake partner with a cheap low-mid play that sheds cards cleanly
                score += p.cardCount * 5.0 - p.mainValue * 4.5 - 25.0;
            } else {
                // Beating opponent
                if (!p.isBomb()) {
                    // Prefer smallest beating card/combo
                    score += 40.0 + p.cardCount * 6.0 - p.mainValue * 3.0;
                    if (oppDanger) score += 25.0;
                } else {
                    // Using a bomb against opponent
                    double bombCost = 55.0 + p.bombTier * 18.0 + p.mainValue * 1.2;
                    score -= bombCost;
                    if (oppDanger) score += 72.0;
                    if (hand.size() <= 9) score += 45.0;
                    if (ctx.lastCombo.cardCount >= 5) score += 25.0;
                    if (ctx.lastCombo.mainValue >= 13) score += 20.0; // Opponent played trump/joker
                }
            }
        }

        // Penalize breaking strong structures
        score -= breaksBomb * 85.0;
        score -= breaksTriple * 16.0;
        score -= breaksPair * 9.0;

        // Penalize wasting wild cards on weak non-bomb plays
        if (wildsUsed > 0) {
            if (p.isBomb()) {
                score -= wildsUsed * 8.0; // Good use of wild card!
            } else if (p.cardCount >= 5) {
                score -= wildsUsed * 18.0;
            } else {
                score -= wildsUsed * 42.0; // Don't waste wild on small single/pair
            }
        }

        // Normal/fallback RL heuristic: card conservation & finish lookahead
        if (ctx.difficulty != Difficulty::Easy) {
            int rem = static_cast<int>(hand.size()) - p.cardCount;
            if (rem <= 2 && !p.isBomb()) score += 22.0;
            if (rem <= 5 && countNaturalBombs(hand, ctx.levelRank) > 0 && !p.isBomb()) score += 12.0;
        } else {
            // Easy AI adds deterministic jitter based on card IDs so it's less optimal
            int h = (p.cards[0].id * 37 + p.cardCount * 13) % 25;
            score += (h - 12);
        }

        if (score > bestScore) {
            bestScore = score;
            bestIdx = i;
        }
    }

    if (bestIdx < 0) return Combo{};

    // When responding (not free lead), pass if best move has negative value (unless opponent is in danger & we can beat without bombing)
    if (!freeLead && bestScore < -10.0) {
        return Combo{};
    }

    return plays[bestIdx];
}

} // namespace gd
