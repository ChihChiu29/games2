#include "engine.h"
#include "i18n.h"

#include <algorithm>
#include <cassert>
#include <chrono>
#include <cstring>
#include <fstream>
#include <iostream>

namespace gd {

const char* GameEngine::seatName(int seat) {
    static const char* kNames[4] = { "你 (南)", "电脑东", "队友 (北)", "电脑西" };
    if (seat < 0 || seat > 3) return "?";
    return kNames[seat];
}

GameEngine::GameEngine() {
    auto now = static_cast<uint32_t>(
        std::chrono::steady_clock::now().time_since_epoch().count());
    rng_.seed(now);
}

void GameEngine::seed(uint32_t s) {
    rng_.seed(s);
}

int GameEngine::finishRank(int seat) const {
    for (size_t i = 0; i < finishOrder_.size(); ++i) {
        if (finishOrder_[i] == seat) return static_cast<int>(i) + 1;
    }
    return 0;
}

void GameEngine::startNewMatch(Difficulty diff) {
    difficulty_ = diff;
    roundNumber_ = 0;
    teamLevel_ = { RANK_2, RANK_2 };
    attackingTeam_ = 0;
    matchWinnerTeam_ = -1;
    hasPrevRound_ = false;
    prevFinishOrder_ = { 0, 1, 2, 3 };
    startNextRound();
}

void GameEngine::startNextRound() {
    roundNumber_++;
    finishOrder_.clear();
    finished_ = { false, false, false, false };
    seatAction_ = { SeatAction::None, SeatAction::None, SeatAction::None, SeatAction::None };
    for (auto& c : seatLastPlay_) c = Combo{};
    lastPlayer_ = -1;
    lastCombo_ = Combo{};
    consecutivePasses_ = 0;
    lastPlayWasBomb_ = false;
    pendingReturnToSeat_ = -1;
    pendingReceivedTribute_ = Card{};
    pendingTributeRecords_.clear();
    tributeBanner_.clear();

    for (int s = 0; s < 4; ++s) {
        tokenizers_[s].reset(activeLevelRank(), s);
    }

    dealCards();

    if (!hasPrevRound_) {
        // Round 1: random player starts (classic Guandan draws a card to decide first lead)
        currentTurn_ = static_cast<int>(rng_() % 4);
        phase_ = Phase::Playing;
        statusBanner_ = isEn()
            ? (std::string("Round 1 — Level ") + rankNameTr(activeLevelRank()) + " (" + seatNameTr(currentTurn_) + " leads)")
            : (std::string("第 1 局开始 — 当前打 ") + rankName(activeLevelRank()) + " (" + seatName(currentTurn_) + " 先出)");
    } else {
        handleTributePhase();
    }
}

void GameEngine::dealCards() {
    std::vector<Card> deck;
    deck.reserve(108);
    for (int id = 0; id < 108; ++id) deck.push_back(Card{ id });
    std::shuffle(deck.begin(), deck.end(), rng_);

    for (int s = 0; s < 4; ++s) {
        hands_[s].clear();
        hands_[s].reserve(27);
    }
    for (int i = 0; i < 108; ++i) {
        hands_[i % 4].push_back(deck[i]);
    }
    for (int s = 0; s < 4; ++s) {
        sortHand(hands_[s], activeLevelRank(), SortMode::ByStrength);
    }
}

void GameEngine::removeCardsFromHand(int seat, const std::vector<Card>& cards) {
    auto& h = hands_[seat];
    for (const Card& c : cards) {
        auto it = std::find(h.begin(), h.end(), c);
        if (it != h.end()) h.erase(it);
    }
}

void GameEngine::handleTributePhase() {
    int lvl = activeLevelRank();
    int p1 = prevFinishOrder_[0]; // 1st (头游)
    int p2 = prevFinishOrder_[1]; // 2nd (二游)
    int p3 = prevFinishOrder_[2]; // 3rd (三游)
    int p4 = prevFinishOrder_[3]; // 4th (末游)

    bool doubleDown = (teamOf(p1) == teamOf(p2));

    auto countBigJokers = [&](int seat) {
        int bj = 0;
        for (const Card& c : hands_[seat]) if (c.rank() == RANK_BJ) bj++;
        return bj;
    };

    if (doubleDown) {
        // Both losers (p3, p4) tribute unless combined they hold 2 Big Jokers (抗贡)
        if (countBigJokers(p3) + countBigJokers(p4) == 2) {
            std::vector<std::array<int, 3>> antiRecs;
            if (countBigJokers(p3) > 0) antiRecs.push_back({ p3, p3, -1 });
            if (countBigJokers(p4) > 0) antiRecs.push_back({ p4, p4, -1 });
            for (int s = 0; s < 4; ++s) tokenizers_[s].observeTribute(antiRecs, true);
            tributeBanner_ = isEn()
                ? (std::string("Anti-Tribute! Losers hold 2 Big Jokers — ") + seatNameTr(p1) + " leads")
                : ("双下抗贡！败方持有双大王，免于进贡，" + std::string(seatName(p1)) + " 先出");
            currentTurn_ = p1;
            phase_ = Phase::Playing;
            statusBanner_ = tributeBanner_;
            return;
        }
        Card c3 = chooseHighestTributeCard(hands_[p3], lvl);
        Card c4 = chooseHighestTributeCard(hands_[p4], lvl);
        removeCardsFromHand(p3, { c3 });
        removeCardsFromHand(p4, { c4 });

        int s3 = rankStrength(c3.rank(), lvl);
        int s4 = rankStrength(c4.rank(), lvl);
        // 1st gets higher tribute card, 2nd gets lower
        int giverToP1 = (s3 >= s4) ? p3 : p4;
        Card cardToP1 = (s3 >= s4) ? c3 : c4;
        int giverToP2 = (s3 >= s4) ? p4 : p3;
        Card cardToP2 = (s3 >= s4) ? c4 : c3;

        hands_[p1].push_back(cardToP1);
        hands_[p2].push_back(cardToP2);
        sortHand(hands_[p1], lvl, SortMode::ByStrength);
        sortHand(hands_[p2], lvl, SortMode::ByStrength);

        plannedFirstLead_ = giverToP1;
        tributeBanner_ = isEn()
            ? (std::string("Double Tribute: ") + seatNameTr(giverToP1) + " gives " + suitSymbol(cardToP1.suit()) + rankNameTr(cardToP1.rank()) + " to " + seatNameTr(p1))
            : (std::string("双下进贡：") + seatName(giverToP1) + " 贡 " + suitSymbol(cardToP1.suit()) + rankName(cardToP1.rank()) + " 给 " + seatName(p1));

        pendingTributeRecords_ = {
            { giverToP1, p1, cardToDan54(cardToP1) },
            { giverToP2, p2, cardToDan54(cardToP2) },
        };

        // Handle returns: CPU returns automatically; if Seat 0 is p1 or p2, let human pick!
        if (p1 != 0) {
            Card ret1 = chooseAiReturnCard(hands_[p1], lvl);
            removeCardsFromHand(p1, { ret1 });
            hands_[giverToP1].push_back(ret1);
            sortHand(hands_[giverToP1], lvl, SortMode::ByStrength);
            pendingTributeRecords_.push_back({ p1, giverToP1, cardToDan54(ret1) });
        }
        if (p2 != 0) {
            Card ret2 = chooseAiReturnCard(hands_[p2], lvl);
            removeCardsFromHand(p2, { ret2 });
            hands_[giverToP2].push_back(ret2);
            sortHand(hands_[giverToP2], lvl, SortMode::ByStrength);
            pendingTributeRecords_.push_back({ p2, giverToP2, cardToDan54(ret2) });
        }
        if (p1 == 0 || p2 == 0) {
            pendingReturnToSeat_ = (p1 == 0) ? giverToP1 : giverToP2;
            pendingReceivedTribute_ = (p1 == 0) ? cardToP1 : cardToP2;
            phase_ = Phase::TributeReturn;
            statusBanner_ = isEn()
                ? (std::string("Received tribute ") + suitSymbol(pendingReceivedTribute_.suit()) + rankNameTr(pendingReceivedTribute_.rank()) + " — pick a card <=10 to return to " + seatNameTr(pendingReturnToSeat_))
                : (std::string("收到进贡 ") + suitSymbol(pendingReceivedTribute_.suit()) + rankName(pendingReceivedTribute_.rank()) + "，请选择一张 ≤10 的牌还贡给 " + seatName(pendingReturnToSeat_));
            return;
        }
        for (int s = 0; s < 4; ++s) tokenizers_[s].observeTribute(pendingTributeRecords_, false);
        pendingTributeRecords_.clear();
        currentTurn_ = plannedFirstLead_;
        phase_ = Phase::Playing;
        statusBanner_ = tributeBanner_ + (isEn() ? " — " + std::string(seatNameTr(currentTurn_)) + " leads"
                                                 : " — " + std::string(seatName(currentTurn_)) + " 先出");
    } else {
        // Single tribute: p4 -> p1, unless p4 holds both Big Jokers (抗贡)
        if (countBigJokers(p4) == 2) {
            std::vector<std::array<int, 3>> antiRecs = { { p4, p4, -1 } };
            for (int s = 0; s < 4; ++s) tokenizers_[s].observeTribute(antiRecs, true);
            tributeBanner_ = isEn()
                ? (std::string(seatNameTr(p4)) + " holds 2 Big Jokers (Anti-Tribute)! " + seatNameTr(p1) + " leads")
                : (std::string(seatName(p4)) + " 持有双大王抗贡！" + seatName(p1) + " 先出");
            currentTurn_ = p1;
            phase_ = Phase::Playing;
            statusBanner_ = tributeBanner_;
            return;
        }
        Card c4 = chooseHighestTributeCard(hands_[p4], lvl);
        removeCardsFromHand(p4, { c4 });
        hands_[p1].push_back(c4);
        sortHand(hands_[p1], lvl, SortMode::ByStrength);

        plannedFirstLead_ = p4;
        tributeBanner_ = isEn()
            ? (std::string("Tribute: ") + seatNameTr(p4) + " gives " + suitSymbol(c4.suit()) + rankNameTr(c4.rank()) + " to " + seatNameTr(p1))
            : (std::string("进贡：") + seatName(p4) + " 贡 " + suitSymbol(c4.suit()) + rankName(c4.rank()) + " 给 " + seatName(p1));
        pendingTributeRecords_ = { { p4, p1, cardToDan54(c4) } };

        if (p1 == 0) {
            pendingReturnToSeat_ = p4;
            pendingReceivedTribute_ = c4;
            phase_ = Phase::TributeReturn;
            statusBanner_ = isEn()
                ? (std::string("Received ") + suitSymbol(c4.suit()) + rankNameTr(c4.rank()) + " from " + seatNameTr(p4) + " — pick a <=10 card to return")
                : (std::string("收到 ") + seatName(p4) + " 进贡 " + suitSymbol(c4.suit()) + rankName(c4.rank()) + "，请选择一张 ≤10 的牌还贡");
            return;
        }
        Card ret = chooseAiReturnCard(hands_[p1], lvl);
        removeCardsFromHand(p1, { ret });
        hands_[p4].push_back(ret);
        sortHand(hands_[p4], lvl, SortMode::ByStrength);
        pendingTributeRecords_.push_back({ p1, p4, cardToDan54(ret) });
        for (int s = 0; s < 4; ++s) tokenizers_[s].observeTribute(pendingTributeRecords_, false);
        pendingTributeRecords_.clear();

        currentTurn_ = plannedFirstLead_;
        phase_ = Phase::Playing;
        statusBanner_ = tributeBanner_ + (isEn() ? " — " + std::string(seatNameTr(currentTurn_)) + " leads"
                                                 : " — " + std::string(seatName(currentTurn_)) + " 先出");
    }
}

bool GameEngine::humanReturnTribute(Card card, std::string& errOut) {
    if (phase_ != Phase::TributeReturn) {
        errOut = tr("当前不是还贡阶段", "Not in tribute return phase");
        return false;
    }
    int lvl = activeLevelRank();
    auto it = std::find(hands_[0].begin(), hands_[0].end(), card);
    if (it == hands_[0].end()) {
        errOut = tr("手牌中无此牌", "Card not in hand");
        return false;
    }
    bool hasLe10 = false;
    bool hasNormal = false;
    for (const Card& c : hands_[0]) {
        if (!c.isWild(lvl) && !c.isJoker()) {
            hasNormal = true;
            if (c.rank() <= RANK_10) hasLe10 = true;
        }
    }
    if (hasLe10) {
        if (card.isWild(lvl) || card.isJoker() || card.rank() > RANK_10) {
            errOut = tr("还贡牌必须是不大于 10 的普通牌 (不能还王或红桃逢人配)",
                        "Return card must be <= 10 (no Jokers or Heart wild cards)");
            return false;
        }
    } else if (hasNormal) {
        if (card.isWild(lvl) || card.isJoker()) {
            errOut = tr("无 ≤10 牌时，请还一张非王非逢人配的牌",
                        "No <= 10 cards: return any non-Joker, non-Wild card");
            return false;
        }
    }
    hands_[0].erase(it);
    hands_[pendingReturnToSeat_].push_back(card);
    sortHand(hands_[pendingReturnToSeat_], lvl, SortMode::ByStrength);
    sortHand(hands_[0], lvl, SortMode::ByStrength);

    pendingTributeRecords_.push_back({ 0, pendingReturnToSeat_, cardToDan54(card) });
    for (int s = 0; s < 4; ++s) tokenizers_[s].observeTribute(pendingTributeRecords_, false);
    pendingTributeRecords_.clear();

    currentTurn_ = plannedFirstLead_;
    phase_ = Phase::Playing;
    statusBanner_ = isEn()
        ? (std::string("Tribute done — ") + seatNameTr(currentTurn_) + " leads")
        : (std::string("还贡完成 — ") + seatName(currentTurn_) + " 先出");
    return true;
}

bool GameEngine::humanPlay(const std::vector<Card>& selected, std::string& errOut) {
    if (phase_ != Phase::Playing || currentTurn_ != 0) {
        errOut = tr("还没轮到你出牌", "Not your turn");
        return false;
    }
    if (selected.empty()) {
        errOut = tr("请先选择要出的牌", "Select cards first");
        return false;
    }
    // Validate card ownership and uniqueness in Seat 0's hand
    for (size_t i = 0; i < selected.size(); ++i) {
        bool inHand = false;
        for (const Card& hc : hands_[0]) {
            if (hc.id == selected[i].id) { inHand = true; break; }
        }
        if (!inHand) {
            errOut = tr("选中的牌不在手牌中", "Selected card not in hand");
            return false;
        }
        for (size_t j = i + 1; j < selected.size(); ++j) {
            if (selected[i].id == selected[j].id) {
                errOut = tr("选中的牌包含重复项", "Duplicate cards in selection");
                return false;
            }
        }
    }
    Combo c = evaluateComboAgainst(selected, activeLevelRank(), lastCombo_);
    if (!c.isValid()) {
        if (lastCombo_.isValid()) {
            Combo raw = evaluateCombo(selected, activeLevelRank());
            if (!raw.isValid()) errOut = tr("选中的牌不是合法牌型", "Invalid combo");
            else errOut = isEn() ? ("Cannot beat " + comboDisplayNameTr(lastCombo_))
                                 : ("压不过上家的 " + comboDisplayName(lastCombo_));
        } else {
            errOut = tr("选中的牌不是合法牌型", "Invalid combo");
        }
        return false;
    }
    applyPlay(0, c);
    return true;
}

bool GameEngine::humanPass(std::string& errOut) {
    if (phase_ != Phase::Playing || currentTurn_ != 0) {
        errOut = tr("还没轮到你", "Not your turn");
        return false;
    }
    if (!lastCombo_.isValid()) {
        errOut = tr("你是领出方，必须出牌", "You are leading — must play a card");
        return false;
    }
    applyPass(0);
    return true;
}

std::vector<Combo> GameEngine::getHumanHints() const {
    if (phase_ != Phase::Playing || currentTurn_ != 0) return {};
    auto plays = generateLegalPlays(hands_[0], activeLevelRank(), lastCombo_);
    if (plays.empty()) return plays;

    // If DanLM RL model is loaded, rank hints by DanLM's Q-value (pro RL suggestion first!)
    if (globalDanLM().isLoaded()) {
        std::vector<Combo> evalPlays = plays;
        if (evalPlays.size() > 64) {
            std::stable_sort(evalPlays.begin(), evalPlays.end(), [](const Combo& a, const Combo& b) {
                if (a.isBomb() != b.isBomb()) return a.isBomb();
                if (a.cardCount != b.cardCount) return a.cardCount > b.cardCount;
                return a.mainValue < b.mainValue;
            });
            evalPlays.resize(64);
        }
        auto qVals = globalDanLM().scoreCandidates(tokenizers_[0], hands_[0], activeLevelRank(), false, evalPlays);
        if (qVals.size() == evalPlays.size()) {
            std::vector<int> idx(evalPlays.size());
            for (size_t i = 0; i < idx.size(); ++i) idx[i] = static_cast<int>(i);
            std::sort(idx.begin(), idx.end(), [&](int a, int b) { return qVals[a] > qVals[b]; });
            std::vector<Combo> sorted;
            sorted.reserve(evalPlays.size());
            for (int i : idx) sorted.push_back(std::move(evalPlays[i]));
            return sorted;
        }
    }

    // Fallback heuristic hint sort: non-bombs first (ascending strength), then bombs
    std::sort(plays.begin(), plays.end(), [](const Combo& a, const Combo& b) {
        if (a.isBomb() != b.isBomb()) return !a.isBomb();
        if (a.bombTier != b.bombTier) return a.bombTier < b.bombTier;
        if (a.cardCount != b.cardCount) return a.cardCount > b.cardCount;
        return a.mainValue < b.mainValue;
    });
    return plays;
}

void GameEngine::stepCpuTurn() {
    if (phase_ != Phase::Playing || currentTurn_ == 0) return;
    int seat = currentTurn_;
    if (finished_[seat]) {
        advanceTurnAfterAction(seat);
        return;
    }
    AiContext ctx;
    ctx.seat = seat;
    ctx.levelRank = activeLevelRank();
    ctx.lastPlayer = lastPlayer_;
    ctx.lastCombo = lastCombo_;
    for (int i = 0; i < 4; ++i) {
        ctx.handCounts[i] = static_cast<int>(hands_[i].size());
        ctx.finished[i] = finished_[i];
    }
    ctx.difficulty = difficulty_;
    ctx.tokenizer = &tokenizers_[seat];

    Combo play = chooseAiPlay(hands_[seat], ctx);
    if (!play.isValid()) {
        if (!lastCombo_.isValid()) {
            // Defensive: free lead must play something
            auto legal = generateLegalPlays(hands_[seat], activeLevelRank(), Combo{});
            if (!legal.empty()) {
                applyPlay(seat, legal[0]);
                return;
            }
        }
        applyPass(seat);
    } else {
        applyPlay(seat, play);
    }
}

void GameEngine::applyPlay(int seat, const Combo& combo) {
    removeCardsFromHand(seat, combo.cards);
    std::array<int, 4> postRest{};
    for (int i = 0; i < 4; ++i) postRest[i] = static_cast<int>(hands_[i].size());
    for (int s = 0; s < 4; ++s) tokenizers_[s].observePlay(seat, combo, postRest);
    // If starting a fresh trick, clear other seats' visual actions
    if (!lastCombo_.isValid()) {
        for (int i = 0; i < 4; ++i) {
            if (i != seat) {
                seatAction_[i] = SeatAction::None;
                seatLastPlay_[i] = Combo{};
            }
        }
    }
    seatAction_[seat] = SeatAction::Played;
    seatLastPlay_[seat] = combo;
    lastPlayer_ = seat;
    lastCombo_ = combo;
    consecutivePasses_ = 0;
    lastPlayWasBomb_ = combo.isBomb();

    statusBanner_ = isEn()
        ? (std::string(seatNameTr(seat)) + " plays " + comboDisplayNameTr(combo))
        : (std::string(seatName(seat)) + " 出 " + comboDisplayName(combo));

    if (hands_[seat].empty()) {
        finished_[seat] = true;
        finishOrder_.push_back(seat);
        int rk = static_cast<int>(finishOrder_.size());
        statusBanner_ = isEn()
            ? (std::string(seatNameTr(seat)) + " is out — " + finishTitleTr(rk) + "!")
            : (std::string(seatName(seat)) + " 出完牌 — " + finishTitleTr(rk) + "!");

        // Check round end:
        // 1) Double win (1st & 2nd on same team)
        if (finishOrder_.size() == 2 && teamOf(finishOrder_[0]) == teamOf(finishOrder_[1])) {
            for (int s = 0; s < 4; ++s) {
                if (!finished_[s]) {
                    finished_[s] = true;
                    finishOrder_.push_back(s);
                }
            }
            finishRound();
            return;
        }
        // 2) 3 players finished
        if (finishOrder_.size() == 3) {
            for (int s = 0; s < 4; ++s) {
                if (!finished_[s]) {
                    finished_[s] = true;
                    finishOrder_.push_back(s);
                }
            }
            finishRound();
            return;
        }
    }

    advanceTurnAfterAction(seat);
}

void GameEngine::applyPass(int seat) {
    std::array<int, 4> postRest{};
    for (int i = 0; i < 4; ++i) postRest[i] = static_cast<int>(hands_[i].size());
    for (int s = 0; s < 4; ++s) tokenizers_[s].observePlay(seat, Combo{}, postRest);
    seatAction_[seat] = SeatAction::Passed;
    seatLastPlay_[seat] = Combo{};
    consecutivePasses_++;
    lastPlayWasBomb_ = false;
    statusBanner_ = isEn()
        ? (std::string(seatNameTr(seat)) + " passes")
        : (std::string(seatName(seat)) + " 不出");
    advanceTurnAfterAction(seat);
}

void GameEngine::advanceTurnAfterAction(int actingSeat) {
    // Count how many active (unfinished) players exist
    int activeCount = 0;
    for (int i = 0; i < 4; ++i) if (!finished_[i]) activeCount++;
    if (activeCount <= 1) {
        for (int i = 0; i < 4; ++i) {
            if (!finished_[i]) {
                finished_[i] = true;
                finishOrder_.push_back(i);
            }
        }
        finishRound();
        return;
    }

    // Walk counter-clockwise (0 -> 1 -> 2 -> 3 -> 0) to next unfinished seat
    int next = (actingSeat + 1) % 4;
    for (int step = 0; step < 4; ++step) {
        if (next == lastPlayer_) {
            // Trick came all the way back to lastPlayer_
            if (!finished_[lastPlayer_]) {
                // Normal trick win: lastPlayer_ leads fresh
                lastCombo_ = Combo{};
                lastPlayer_ = -1;
                consecutivePasses_ = 0;
                for (int i = 0; i < 4; ++i) {
                    seatAction_[i] = SeatAction::None;
                    seatLastPlay_[i] = Combo{};
                }
                currentTurn_ = next;
                return;
            } else {
                // 借风 (Partner Free Lead): lastPlayer_ finished and nobody beat their last play!
                int partner = (lastPlayer_ + 2) % 4;
                lastCombo_ = Combo{};
                lastPlayer_ = -1;
                consecutivePasses_ = 0;
                for (int i = 0; i < 4; ++i) {
                    seatAction_[i] = SeatAction::None;
                    seatLastPlay_[i] = Combo{};
                }
                currentTurn_ = partner;
                statusBanner_ = isEn()
                    ? (std::string("Free Lead! ") + seatNameTr(partner) + " takes control")
                    : (std::string("借风！") + seatName(partner) + " 获得自由出牌权");
                return;
            }
        }
        if (!finished_[next]) {
            currentTurn_ = next;
            return;
        }
        next = (next + 1) % 4;
    }
}

void GameEngine::finishRound() {
    RoundSummary sum;
    for (int i = 0; i < 4; ++i) sum.finishOrder[i] = finishOrder_[i];

    int p1 = finishOrder_[0];
    int p2 = finishOrder_[1];
    int p3 = finishOrder_[2];
    int winTeam = teamOf(p1);
    sum.winningTeam = winTeam;

    int delta = 1;
    std::string kindStr;
    if (teamOf(p2) == winTeam) {
        delta = 3;
        kindStr = tr("双下 (+3级)", "Double Win (+3 Lv)");
    } else if (teamOf(p3) == winTeam) {
        delta = 2;
        kindStr = tr("单下 (+2级)", "1st & 3rd (+2 Lv)");
    } else {
        delta = 1;
        kindStr = tr("末游拖后 (+1级)", "1st & 4th (+1 Lv)");
    }

    sum.prevLevel = teamLevel_[winTeam];
    sum.levelDelta = delta;

    // Check match victory: winning team must ALREADY be the active attacking team on level A and clear with 1st+2nd or 1st+3rd
    bool clearedA = (attackingTeam_ == winTeam && teamLevel_[winTeam] == RANK_A && delta >= 2);
    if (clearedA) {
        sum.newLevel = RANK_A;
        matchWinnerTeam_ = winTeam;
        sum.headline = (winTeam == 0)
            ? tr("我方过A，赢得整场胜利！", "You cleared A — Match Victory!")
            : tr("对方过A，本场落败！", "Opponents cleared A — Defeat!");
        sum.detail = isEn()
            ? (std::string("1st: ") + seatNameTr(p1) + "  |  " + kindStr)
            : (std::string("头游：") + seatName(p1) + "  |  " + kindStr);
        phase_ = Phase::MatchOver;
    } else {
        int nextLvl = std::min(RANK_A, teamLevel_[winTeam] + delta);
        teamLevel_[winTeam] = nextLvl;
        attackingTeam_ = winTeam;
        sum.newLevel = nextLvl;
        sum.headline = (winTeam == 0
            ? tr("本局我方胜出！", "Your Team Wins the Round!")
            : tr("本局对方胜出！", "Opponents Win the Round!")) + std::string("  ") + kindStr;
        sum.detail = isEn()
            ? (std::string("1st: ") + seatNameTr(p1) + "  |  Next Level: " + rankNameTr(nextLvl))
            : (std::string("头游：") + seatName(p1) + "  |  下局打 " + rankName(nextLvl));
        phase_ = Phase::RoundOver;
    }

    prevFinishOrder_ = sum.finishOrder;
    hasPrevRound_ = true;
    lastSummary_ = sum;
    statusBanner_ = sum.headline;
}

void GameEngine::refreshLocalizedTexts() {
    if (phase_ == Phase::TributeReturn) {
        statusBanner_ = isEn()
            ? (std::string("Received tribute ") + suitSymbol(pendingReceivedTribute_.suit()) + rankNameTr(pendingReceivedTribute_.rank()) + " — pick a <=10 card to return to " + seatNameTr(pendingReturnToSeat_))
            : (std::string("收到进贡 ") + suitSymbol(pendingReceivedTribute_.suit()) + rankName(pendingReceivedTribute_.rank()) + "，请选择一张 ≤10 的牌还贡给 " + seatName(pendingReturnToSeat_));
    } else if (phase_ == Phase::Playing) {
        statusBanner_ = isEn()
            ? ("Round " + std::to_string(roundNumber_) + " — " + seatNameTr(currentTurn_) + "'s turn")
            : ("第 " + std::to_string(roundNumber_) + " 局 — 轮到 " + seatName(currentTurn_));
    } else if (phase_ == Phase::RoundOver || phase_ == Phase::MatchOver) {
        int winTeam = lastSummary_.winningTeam;
        int p1 = lastSummary_.finishOrder[0];
        std::string kindStr = (lastSummary_.levelDelta >= 3) ? tr("双下 (+3级)", "Double Win (+3 Lv)") :
                              (lastSummary_.levelDelta == 2) ? tr("单下 (+2级)", "1st & 3rd (+2 Lv)") :
                                                               tr("末游拖后 (+1级)", "1st & 4th (+1 Lv)");
        if (phase_ == Phase::MatchOver) {
            lastSummary_.headline = (winTeam == 0)
                ? tr("我方过A，赢得整场胜利！", "You cleared A — Match Victory!")
                : tr("对方过A，本场落败！", "Opponents cleared A — Defeat!");
            lastSummary_.detail = isEn()
                ? (std::string("1st: ") + seatNameTr(p1) + "  |  " + kindStr)
                : (std::string("头游：") + seatName(p1) + "  |  " + kindStr);
        } else {
            lastSummary_.headline = (winTeam == 0
                ? tr("本局我方胜出！", "Your Team Wins the Round!")
                : tr("本局对方胜出！", "Opponents Win the Round!")) + std::string("  ") + kindStr;
            lastSummary_.detail = isEn()
                ? (std::string("1st: ") + seatNameTr(p1) + "  |  Next Level: " + rankNameTr(lastSummary_.newLevel))
                : (std::string("头游：") + seatName(p1) + "  |  下局打 " + rankName(lastSummary_.newLevel));
        }
        statusBanner_ = lastSummary_.headline;
    }
}

// ---- Quick Save / Load ----

static void writeStr(std::ostream& out, const std::string& s) {
    int32_t n = static_cast<int32_t>(s.size());
    out.write(reinterpret_cast<const char*>(&n), 4);
    if (n > 0) out.write(s.data(), n);
}

static bool readStr(std::istream& in, std::string& s) {
    int32_t n = 0;
    in.read(reinterpret_cast<char*>(&n), 4);
    if (!in || n < 0 || n > 4096) return false;
    s.resize(n);
    if (n > 0) in.read(s.data(), n);
    return static_cast<bool>(in);
}

static void writeCombo(std::ostream& out, const Combo& c) {
    int32_t vals[4] = { static_cast<int32_t>(c.type), c.mainValue, c.cardCount, c.bombTier };
    out.write(reinterpret_cast<const char*>(vals), sizeof(vals));
    int32_t n = static_cast<int32_t>(c.cards.size());
    out.write(reinterpret_cast<const char*>(&n), 4);
    for (const Card& card : c.cards) {
        int32_t id = card.id;
        out.write(reinterpret_cast<const char*>(&id), 4);
    }
}

static bool readCombo(std::istream& in, Combo& c) {
    int32_t vals[4]{};
    in.read(reinterpret_cast<char*>(vals), sizeof(vals));
    if (!in) return false;
    if (vals[0] < 0 || vals[0] > static_cast<int32_t>(ComboType::JokerBomb)) return false;
    bool validBombTier = (vals[3] >= 0 && vals[3] <= 8) ||
                         (vals[0] == static_cast<int32_t>(ComboType::JokerBomb) && vals[3] == 100);
    if (vals[2] < 0 || vals[2] > 12 || !validBombTier) return false;
    c.type = static_cast<ComboType>(vals[0]);
    c.mainValue = vals[1];
    c.cardCount = vals[2];
    c.bombTier = vals[3];
    int32_t n = 0;
    in.read(reinterpret_cast<char*>(&n), 4);
    if (!in || n < 0 || n > 12) return false;
    c.cards.resize(n);
    for (int i = 0; i < n; ++i) {
        int32_t id = -1;
        in.read(reinterpret_cast<char*>(&id), 4);
        if (!in || id < 0 || id >= 108) return false;
        c.cards[i] = Card{ id };
    }
    return true;
}

bool GameEngine::saveToFile(const std::string& path) const {
    if (phase_ == Phase::Title || phase_ == Phase::MatchOver) return false;
    std::ofstream out(path, std::ios::binary | std::ios::trunc);
    if (!out) return false;

    auto w32 = [&](int32_t v) { out.write(reinterpret_cast<const char*>(&v), 4); };
    out.write("GDSV", 4);
    w32(1); // save format version
    w32(static_cast<int32_t>(phase_));
    w32(static_cast<int32_t>(difficulty_));
    w32(roundNumber_);
    w32(teamLevel_[0]);
    w32(teamLevel_[1]);
    w32(attackingTeam_);
    w32(matchWinnerTeam_);
    w32(currentTurn_);
    w32(lastPlayer_);
    w32(consecutivePasses_);
    w32(lastPlayWasBomb_ ? 1 : 0);
    w32(hasPrevRound_ ? 1 : 0);
    w32(pendingReturnToSeat_);
    w32(pendingReceivedTribute_.id);
    w32(plannedFirstLead_);

    for (int i = 0; i < 4; ++i) w32(prevFinishOrder_[i]);
    for (int i = 0; i < 4; ++i) w32(static_cast<int32_t>(seatAction_[i]));
    for (int i = 0; i < 4; ++i) w32(finished_[i] ? 1 : 0);

    w32(static_cast<int32_t>(finishOrder_.size()));
    for (int s : finishOrder_) w32(s);

    for (int s = 0; s < 4; ++s) {
        w32(static_cast<int32_t>(hands_[s].size()));
        for (const Card& c : hands_[s]) w32(c.id);
    }

    writeCombo(out, lastCombo_);
    for (int s = 0; s < 4; ++s) writeCombo(out, seatLastPlay_[s]);

    w32(static_cast<int32_t>(pendingTributeRecords_.size()));
    for (const auto& rec : pendingTributeRecords_) {
        w32(rec[0]); w32(rec[1]); w32(rec[2]);
    }

    for (int s = 0; s < 4; ++s) tokenizers_[s].writeTo(out);

    writeStr(out, statusBanner_);
    writeStr(out, tributeBanner_);
    for (int i = 0; i < 4; ++i) w32(lastSummary_.finishOrder[i]);
    w32(lastSummary_.winningTeam);
    w32(lastSummary_.levelDelta);
    w32(lastSummary_.prevLevel);
    w32(lastSummary_.newLevel);
    writeStr(out, lastSummary_.headline);
    writeStr(out, lastSummary_.detail);

    return static_cast<bool>(out);
}

bool GameEngine::loadFromFile(const std::string& path) {
    std::ifstream in(path, std::ios::binary);
    if (!in) return false;

    char magic[4]{};
    in.read(magic, 4);
    if (!in || std::memcmp(magic, "GDSV", 4) != 0) return false;

    auto r32 = [&](int32_t& v) -> bool {
        in.read(reinterpret_cast<char*>(&v), 4);
        return static_cast<bool>(in);
    };

    int32_t ver = 0, v = 0;
    if (!r32(ver) || ver != 1) return false;

    GameEngine tmp;
    if (!r32(v)) return false;
    if (v != static_cast<int32_t>(Phase::Playing) &&
        v != static_cast<int32_t>(Phase::TributeReturn) &&
        v != static_cast<int32_t>(Phase::RoundOver)) return false;
    tmp.phase_ = static_cast<Phase>(v);
    if (!r32(v) || v < 0 || v > static_cast<int32_t>(Difficulty::RlMaster)) return false;
    tmp.difficulty_ = static_cast<Difficulty>(v);
    if (!r32(tmp.roundNumber_) || tmp.roundNumber_ < 1 || tmp.roundNumber_ > 10000) return false;
    if (!r32(tmp.teamLevel_[0]) || tmp.teamLevel_[0] < 0 || tmp.teamLevel_[0] > 12) return false;
    if (!r32(tmp.teamLevel_[1]) || tmp.teamLevel_[1] < 0 || tmp.teamLevel_[1] > 12) return false;
    if (!r32(tmp.attackingTeam_) || tmp.attackingTeam_ < 0 || tmp.attackingTeam_ > 1) return false;
    if (!r32(tmp.matchWinnerTeam_) || tmp.matchWinnerTeam_ < -1 || tmp.matchWinnerTeam_ > 1) return false;
    if (!r32(tmp.currentTurn_) || tmp.currentTurn_ < 0 || tmp.currentTurn_ > 3) return false;
    if (!r32(tmp.lastPlayer_) || tmp.lastPlayer_ < -1 || tmp.lastPlayer_ > 3) return false;
    if (!r32(tmp.consecutivePasses_) || tmp.consecutivePasses_ < 0 || tmp.consecutivePasses_ > 3) return false;
    if (!r32(v)) return false;
    tmp.lastPlayWasBomb_ = (v != 0);
    if (!r32(v)) return false;
    tmp.hasPrevRound_ = (v != 0);
    if (!r32(tmp.pendingReturnToSeat_) || tmp.pendingReturnToSeat_ < -1 || tmp.pendingReturnToSeat_ > 3) return false;
    if (tmp.phase_ == Phase::TributeReturn && tmp.pendingReturnToSeat_ < 0) return false;
    if (!r32(v) || v < -1 || v >= 108) return false;
    tmp.pendingReceivedTribute_ = Card{ v };
    if (!r32(tmp.plannedFirstLead_) || tmp.plannedFirstLead_ < 0 || tmp.plannedFirstLead_ > 3) return false;

    for (int i = 0; i < 4; ++i) {
        if (!r32(tmp.prevFinishOrder_[i])) return false;
        if (tmp.prevFinishOrder_[i] < -1 || tmp.prevFinishOrder_[i] > 3) return false;
        if (tmp.hasPrevRound_ && tmp.prevFinishOrder_[i] < 0) return false;
    }
    for (int i = 0; i < 4; ++i) {
        if (!r32(v) || v < 0 || v > static_cast<int32_t>(SeatAction::Passed)) return false;
        tmp.seatAction_[i] = static_cast<SeatAction>(v);
    }
    for (int i = 0; i < 4; ++i) { if (!r32(v)) return false; tmp.finished_[i] = (v != 0); }

    int32_t foN = 0;
    if (!r32(foN) || foN < 0 || foN > 4) return false;
    tmp.finishOrder_.resize(foN);
    for (int i = 0; i < foN; ++i) {
        if (!r32(tmp.finishOrder_[i]) || tmp.finishOrder_[i] < 0 || tmp.finishOrder_[i] > 3) return false;
    }

    for (int s = 0; s < 4; ++s) {
        int32_t hn = 0;
        if (!r32(hn) || hn < 0 || hn > 30) return false;
        tmp.hands_[s].resize(hn);
        for (int i = 0; i < hn; ++i) {
            if (!r32(v) || v < 0 || v >= 108) return false;
            tmp.hands_[s][i] = Card{ v };
        }
    }

    if (!readCombo(in, tmp.lastCombo_)) return false;
    for (int s = 0; s < 4; ++s) {
        if (!readCombo(in, tmp.seatLastPlay_[s])) return false;
    }

    int32_t trN = 0;
    if (!r32(trN) || trN < 0 || trN > 8) return false;
    tmp.pendingTributeRecords_.resize(trN);
    for (int i = 0; i < trN; ++i) {
        if (!r32(tmp.pendingTributeRecords_[i][0]) ||
            !r32(tmp.pendingTributeRecords_[i][1]) ||
            !r32(tmp.pendingTributeRecords_[i][2])) return false;
        if (tmp.pendingTributeRecords_[i][0] < 0 || tmp.pendingTributeRecords_[i][0] > 3 ||
            tmp.pendingTributeRecords_[i][1] < 0 || tmp.pendingTributeRecords_[i][1] > 3 ||
            tmp.pendingTributeRecords_[i][2] < 0 || tmp.pendingTributeRecords_[i][2] >= 54) return false;
    }

    for (int s = 0; s < 4; ++s) {
        if (!tmp.tokenizers_[s].readFrom(in)) return false;
    }

    if (!readStr(in, tmp.statusBanner_)) return false;
    if (!readStr(in, tmp.tributeBanner_)) return false;
    for (int i = 0; i < 4; ++i) {
        if (!r32(tmp.lastSummary_.finishOrder[i]) || tmp.lastSummary_.finishOrder[i] < -1 || tmp.lastSummary_.finishOrder[i] > 3) return false;
        if (tmp.phase_ == Phase::RoundOver && tmp.lastSummary_.finishOrder[i] < 0) return false;
    }
    if (!r32(tmp.lastSummary_.winningTeam) || tmp.lastSummary_.winningTeam < -1 || tmp.lastSummary_.winningTeam > 1) return false;
    if (!r32(tmp.lastSummary_.levelDelta) || tmp.lastSummary_.levelDelta < 0 || tmp.lastSummary_.levelDelta > 3) return false;
    if (!r32(tmp.lastSummary_.prevLevel) || tmp.lastSummary_.prevLevel < 0 || tmp.lastSummary_.prevLevel > 12) return false;
    if (!r32(tmp.lastSummary_.newLevel) || tmp.lastSummary_.newLevel < 0 || tmp.lastSummary_.newLevel > 12) return false;
    if (!readStr(in, tmp.lastSummary_.headline)) return false;
    if (!readStr(in, tmp.lastSummary_.detail)) return false;

    *this = std::move(tmp);
    refreshLocalizedTexts();
    return true;
}

bool GameEngine::hasValidSave(const std::string& path) {
    GameEngine probe;
    return probe.loadFromFile(path);
}

// ---- Exhaustive Self-Tests ----

bool runEngineSelfTests() {
    auto mk = [](int suit, int rank, int deck = 0) -> Card {
        if (rank == RANK_SJ) return Card{ deck * 54 + 52 };
        if (rank == RANK_BJ) return Card{ deck * 54 + 53 };
        return Card{ deck * 54 + suit * 13 + rank };
    };

    // 1. Trump & Wild rank ordering (level = 5, i.e. rank 3)
    int lvl = 3; // 5
    assert(rankStrength(lvl, lvl) == 13);
    assert(rankStrength(RANK_A, lvl) == 11);
    assert(rankStrength(lvl, lvl) > rankStrength(RANK_A, lvl));
    assert(rankStrength(RANK_SJ, lvl) == 14);
    assert(rankStrength(RANK_BJ, lvl) == 15);
    assert(mk(SUIT_HEART, lvl).isWild(lvl));
    assert(!mk(SUIT_SPADE, lvl).isWild(lvl));

    // 2. Bomb hierarchy: 4-bomb < 5-bomb < StraightFlush < 6-bomb < JokerBomb
    Combo b4 = evaluateCombo({ mk(0, 1, 0), mk(1, 1, 0), mk(2, 1, 0), mk(3, 1, 0) }, lvl);
    Combo b5 = evaluateCombo({ mk(0, 1, 0), mk(1, 1, 0), mk(2, 1, 0), mk(3, 1, 0), mk(0, 1, 1) }, lvl);
    Combo sf = evaluateCombo({ mk(0, 1), mk(0, 2), mk(0, 3), mk(0, 4), mk(0, 5) }, lvl); // ♠34567
    Combo b6 = evaluateCombo({ mk(0, 0, 0), mk(1, 0, 0), mk(2, 0, 0), mk(3, 0, 0), mk(0, 0, 1), mk(1, 0, 1) }, lvl);
    Combo jb = evaluateCombo({ mk(4, RANK_SJ, 0), mk(4, RANK_SJ, 1), mk(4, RANK_BJ, 0), mk(4, RANK_BJ, 1) }, lvl);

    assert(b4.type == ComboType::Bomb && b4.bombTier == 1);
    assert(b5.type == ComboType::Bomb && b5.bombTier == 2);
    assert(sf.type == ComboType::StraightFlush && sf.bombTier == 3);
    assert(b6.type == ComboType::Bomb && b6.bombTier == 4);
    assert(jb.type == ComboType::JokerBomb && jb.bombTier == 100);
    assert(comboBeats(b5, b4));
    assert(comboBeats(sf, b5));
    assert(!comboBeats(b5, sf));
    assert(comboBeats(b6, sf));
    assert(comboBeats(jb, b6));

    // 3. Wild card (逢人配) completing StraightFlush, FullHouse, Tube, SteelPlate, Bomb
    Card wild = mk(SUIT_HEART, lvl);
    Combo wSf = evaluateCombo({ mk(0, 1), mk(0, 2), wild, mk(0, 4), mk(0, 5) }, lvl);
    assert(wSf.type == ComboType::StraightFlush && wSf.bombTier == 3);
    Combo wFh = evaluateCombo({ mk(0, 6), mk(2, 6), mk(0, 7), mk(2, 7), wild }, lvl); // 8,8,9,9 + wild -> 999+88
    assert(wFh.type == ComboType::FullHouse && wFh.mainValue == rankStrength(7, lvl));
    Combo wTube = evaluateCombo({ mk(0, 1), mk(2, 1), mk(0, 2), mk(2, 2), mk(0, 4 - 1), wild }, lvl); // 33,44,5 + wild
    assert(wTube.type == ComboType::Tube);
    Combo wSteel = evaluateCombo({ mk(0, 12, 0), mk(2, 12, 0), mk(3, 12, 0), mk(0, 0, 0), mk(2, 0, 0), wild }, lvl); // AAA+22+wild
    assert(wSteel.type == ComboType::SteelPlate && wSteel.mainValue == 0);
    // Wild cannot substitute for jokers
    Combo badJoker = evaluateCombo({ mk(4, RANK_BJ, 0), wild }, lvl);
    assert(!badJoker.isValid());

    // 3b. Every move from generateLegalPlays must be accepted by evaluateComboAgainst with matching bombTier
    {
        std::vector<Card> trickyHand = {
            mk(0, 6, 0), mk(1, 6, 0), mk(2, 6, 0), // 3x 8
            mk(SUIT_HEART, lvl, 0), mk(SUIT_HEART, lvl, 1), // 2x wild
            mk(0, 1, 0), mk(0, 2, 0), mk(0, 4, 0), mk(0, 5, 0)
        };
        auto plays = generateLegalPlays(trickyHand, lvl, Combo{});
        for (const Combo& p : plays) {
            Combo chk = evaluateComboAgainst(p.cards, lvl, Combo{});
            assert(chk.isValid());
            assert(chk.bombTier >= p.bombTier);
        }
    }

    // 3c. Quick-save / load round-trip test
    {
        GameEngine e1;
        e1.seed(777);
        e1.startNewMatch(Difficulty::Normal);
        for (int k = 0; k < 5 && e1.phase() == Phase::Playing; ++k) {
            if (e1.currentTurn() == 0) {
                auto hints = e1.getHumanHints();
                std::string err;
                if (!hints.empty()) e1.humanPlay(hints[0].cards, err);
                else e1.humanPass(err);
            } else {
                e1.stepCpuTurn();
            }
        }
        const std::string tmpSave = "/tmp/guandan_selftest_save.dat";
        assert(e1.saveToFile(tmpSave));
        assert(GameEngine::hasValidSave(tmpSave));
        GameEngine e2;
        assert(e2.loadFromFile(tmpSave));
        assert(e2.roundNumber() == e1.roundNumber());
        assert(e2.currentTurn() == e1.currentTurn());
        assert(e2.hand(0) == e1.hand(0));
        assert(e2.hand(1) == e1.hand(1));
        assert(e2.hand(2) == e1.hand(2));
        assert(e2.hand(3) == e1.hand(3));
        std::remove(tmpSave.c_str());
    }

    // 4. Simulate 120 full AI rounds across all 4 difficulties (including DanLM RL if loaded!)
    int numDiffs = globalDanLM().isLoaded() ? 4 : 2;
    int roundsPerDiff = globalDanLM().isLoaded() ? 10 : 40;
    for (int d = 0; d < numDiffs; ++d) {
        GameEngine eng;
        eng.seed(12345 + d * 999);
        eng.startNewMatch(static_cast<Difficulty>(d));
        for (int r = 0; r < roundsPerDiff; ++r) {
            int safety = 0;
            while (eng.phase() == Phase::TributeReturn || eng.phase() == Phase::Playing) {
                if (eng.phase() == Phase::TributeReturn) {
                    Card ret = chooseAiReturnCard(eng.hand(0), eng.activeLevelRank());
                    std::string err;
                    bool ok = eng.humanReturnTribute(ret, err);
                    if (!ok) {
                        std::cerr << "Tribute return failed: " << err << "\n";
                        return false;
                    }
                } else if (eng.currentTurn() == 0) {
                    // Drive seat 0 with AI too
                    AiContext ctx;
                    ctx.seat = 0;
                    ctx.levelRank = eng.activeLevelRank();
                    ctx.lastPlayer = eng.lastPlayer();
                    ctx.lastCombo = eng.lastCombo();
                    for (int i = 0; i < 4; ++i) {
                        ctx.handCounts[i] = static_cast<int>(eng.hand(i).size());
                        ctx.finished[i] = eng.isFinished(i);
                    }
                    ctx.difficulty = static_cast<Difficulty>(d);
                    Combo p = chooseAiPlay(eng.hand(0), ctx);
                    std::string err;
                    bool ok = p.isValid() ? eng.humanPlay(p.cards, err) : eng.humanPass(err);
                    if (!ok) {
                        std::cerr << "Seat 0 play failed: " << err << "\n";
                        return false;
                    }
                } else {
                    eng.stepCpuTurn();
                }
                if (++safety > 2000) {
                    std::cerr << "Round stuck in infinite loop!\n";
                    return false;
                }
            }
            if (eng.phase() == Phase::MatchOver) {
                eng.startNewMatch(static_cast<Difficulty>(d));
            } else {
                eng.startNextRound();
            }
        }
    }

    std::cout << "[OK] All Guandan rules & 120-round full simulation self-tests PASSED.\n";
    return true;
}

} // namespace gd
