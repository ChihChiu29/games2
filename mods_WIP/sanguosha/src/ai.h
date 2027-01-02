#pragma once

#include "engine.h"
#include <array>

namespace sgs {

// Public-information 160-card Deck Tracker for SmartAI probability estimation
struct DeckStats {
    int unseenTotal = 160;
    std::array<int, 4> unseenSuit{40, 40, 40, 40}; // Spade, Heart, Club, Diamond
    int unseenRed = 80;
    int unseenBlack = 80;
    int unseenDodge = 24;
    int unseenPeach = 12;
    int unseenNullify = 7;
    int unseenSlash = 44;
    int unseenLightningHit = 24; // Spade 2..9 remaining

    float probRed() const { return unseenTotal > 0 ? static_cast<float>(unseenRed) / static_cast<float>(unseenTotal) : 0.5f; }
    float probBlack() const { return 1.0f - probRed(); }
    float probSuit(Suit s) const {
        return unseenTotal > 0 ? static_cast<float>(unseenSuit[static_cast<int>(s) & 3]) / static_cast<float>(unseenTotal) : 0.25f;
    }
    float probLightningHit() const {
        return unseenTotal > 0 ? static_cast<float>(unseenLightningHit) / static_cast<float>(unseenTotal) : 0.15f;
    }
    float probCardIsDodge() const {
        return unseenTotal > 0 ? static_cast<float>(unseenDodge) / static_cast<float>(unseenTotal) : 0.15f;
    }
    float probCardIsNullify() const {
        return unseenTotal > 0 ? static_cast<float>(unseenNullify) / static_cast<float>(unseenTotal) : 0.044f;
    }
    float probCardIsSlash() const {
        return unseenTotal > 0 ? static_cast<float>(unseenSlash) / static_cast<float>(unseenTotal) : 0.275f;
    }
};

// QSanguosha SmartAI-Architecture C++17 Tactical AI
DeckStats aiComputeDeckStats(const GameEngine& eng, int observerSeat);
int aiScoreCardValue(const GameEngine& eng, int seat, const Card& c);
int aiCardKeepValue(const GameEngine& eng, int seat, const Card& c);
int aiEvaluateAllyCardValue(const GameEngine& eng, int allySeat, const Card& c);
float aiDefenseScore(const GameEngine& eng, int seat);
int aiPickBestTarget(const GameEngine& eng, int seat, const Card& c);

} // namespace sgs
