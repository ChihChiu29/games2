#pragma once

#include "ai.h"
#include "cards.h"
#include "danlm.h"

#include <array>
#include <cstdint>
#include <random>
#include <string>
#include <vector>

namespace gd {

enum class Phase {
    Title = 0,
    TributeReturn,  // Waiting for human player (Seat 0) to choose a <=10 return card
    Playing,
    RoundOver,
    MatchOver
};

enum class SeatAction {
    None = 0,
    Played,
    Passed
};

struct RoundSummary {
    std::array<int, 4> finishOrder{}; // seat indices in 1st, 2nd, 3rd, 4th order
    int winningTeam = 0;              // 0 = Team A (South+North), 1 = Team B (East+West)
    int levelDelta = 0;               // +1, +2, or +3
    int prevLevel = 0;
    int newLevel = 0;
    std::string headline;
    std::string detail;
};

class GameEngine {
public:
    GameEngine();

    void seed(uint32_t s);
    void startNewMatch(Difficulty diff);
    void startNextRound();

    // Quick save / load (preserves full match, round, hands, tribute, and DanLM tokenizers)
    bool saveToFile(const std::string& path) const;
    bool loadFromFile(const std::string& path);
    void refreshLocalizedTexts();
    static bool hasValidSave(const std::string& path);

    // Human (Seat 0) actions
    bool humanPlay(const std::vector<Card>& selected, std::string& errOut);
    bool humanPass(std::string& errOut);
    bool humanReturnTribute(Card card, std::string& errOut);
    std::vector<Combo> getHumanHints() const;

    // Advance one CPU turn (when currentTurn != 0 and phase == Playing)
    void stepCpuTurn();

    // State getters
    Phase phase() const { return phase_; }
    Difficulty difficulty() const { return difficulty_; }
    void setDifficulty(Difficulty d) { difficulty_ = d; }

    int roundNumber() const { return roundNumber_; }
    int teamLevel(int team) const { return teamLevel_[team]; }
    int attackingTeam() const { return attackingTeam_; } // Team whose level is active
    int activeLevelRank() const { return teamLevel_[attackingTeam_]; }

    int currentTurn() const { return currentTurn_; }
    int lastPlayer() const { return lastPlayer_; }
    const Combo& lastCombo() const { return lastCombo_; }

    const std::vector<Card>& hand(int seat) const { return hands_[seat]; }
    std::vector<Card>& mutableHand(int seat) { return hands_[seat]; }
    SeatAction seatAction(int seat) const { return seatAction_[seat]; }
    const Combo& seatLastPlay(int seat) const { return seatLastPlay_[seat]; }
    bool isFinished(int seat) const { return finished_[seat]; }
    int finishRank(int seat) const; // 1..4 or 0 if not yet finished

    const std::string& statusBanner() const { return statusBanner_; }
    const std::string& tributeBanner() const { return tributeBanner_; }
    int pendingReturnToSeat() const { return pendingReturnToSeat_; }
    Card pendingReceivedTribute() const { return pendingReceivedTribute_; }

    const RoundSummary& lastSummary() const { return lastSummary_; }
    int matchWinnerTeam() const { return matchWinnerTeam_; }
    bool lastPlayWasBomb() const { return lastPlayWasBomb_; }

    static int teamOf(int seat) { return seat % 2; } // 0,2 -> Team 0; 1,3 -> Team 1
    static const char* seatName(int seat);

private:
    void dealCards();
    void handleTributePhase();
    void applyPlay(int seat, const Combo& combo);
    void applyPass(int seat);
    void advanceTurnAfterAction(int actingSeat);
    void finishRound();
    void removeCardsFromHand(int seat, const std::vector<Card>& cards);

    std::mt19937 rng_;
    Phase phase_ = Phase::Title;
    Difficulty difficulty_ = Difficulty::Normal;

    int roundNumber_ = 0;
    std::array<int, 2> teamLevel_{ 0, 0 }; // 0=2 .. 12=A
    int attackingTeam_ = 0;                // Team 0 starts as dealer on Round 1
    int matchWinnerTeam_ = -1;

    std::array<std::vector<Card>, 4> hands_;
    std::array<SeatAction, 4> seatAction_{};
    std::array<Combo, 4> seatLastPlay_;
    std::array<bool, 4> finished_{};
    std::vector<int> finishOrder_;

    int currentTurn_ = 0;
    int lastPlayer_ = -1;
    Combo lastCombo_;
    int consecutivePasses_ = 0;
    bool lastPlayWasBomb_ = false;

    // Tribute state
    std::array<int, 4> prevFinishOrder_{ 0, 1, 2, 3 };
    bool hasPrevRound_ = false;
    int pendingReturnToSeat_ = -1;
    Card pendingReceivedTribute_;
    int plannedFirstLead_ = 0;
    std::vector<std::array<int, 3>> pendingTributeRecords_;

    // Per-seat DanLM event tokenizers (maintained in sync with every play & tribute)
    std::array<DanTokenizer, 4> tokenizers_;

    std::string statusBanner_;
    std::string tributeBanner_;
    RoundSummary lastSummary_;
};

// Run comprehensive self-tests (unit tests + 100 simulated rounds)
bool runEngineSelfTests();

} // namespace gd
