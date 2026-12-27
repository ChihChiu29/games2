#pragma once

#include "cards.h"
#include "danlm.h"
#include <array>
#include <vector>

namespace gd {

enum class Difficulty {
    Easy = 0,      // Heuristic casual
    Normal = 1,    // Heuristic club
    RlElite = 2,   // DanLM V1 RL (Boltzmann top-3 sampling)
    RlMaster = 3   // DanLM V1 RL (Greedy argmax — full #1 Botzone strength)
};

const char* difficultyName(Difficulty d);
const char* difficultySubLabel(Difficulty d);
inline bool isRlDifficulty(Difficulty d) {
    return d == Difficulty::RlElite || d == Difficulty::RlMaster;
}

struct AiContext {
    int seat = 0;
    int levelRank = 0;
    int lastPlayer = -1; // -1 if free lead
    Combo lastCombo;
    std::array<int, 4> handCounts{};
    std::array<bool, 4> finished{};
    Difficulty difficulty = Difficulty::Normal;
    const DanTokenizer* tokenizer = nullptr; // Non-null for DanLM RL evaluation
};

// Returns empty Combo to PASS, or a legal Combo to play.
Combo chooseAiPlay(const std::vector<Card>& hand, const AiContext& ctx);

// Choose a legal return card (rank <= 10, not wild, not joker) during tribute phase.
Card chooseAiReturnCard(const std::vector<Card>& hand, int levelRank);

// Pick the highest non-wild card for tribute (进贡).
Card chooseHighestTributeCard(const std::vector<Card>& hand, int levelRank);

} // namespace gd
