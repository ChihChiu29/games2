#pragma once

#include "ai.h"
#include "cards.h"
#include <string>

namespace gd {

enum class Lang {
    Zh = 0,
    En = 1
};

inline Lang& globalLang() {
    static Lang lang = Lang::Zh;
    return lang;
}

inline bool isEn() { return globalLang() == Lang::En; }

inline const char* tr(const char* zh, const char* en) {
    return isEn() ? en : zh;
}

inline const char* seatNameTr(int seat) {
    static const char* kZh[4] = { "你 (南)", "电脑东", "队友 (北)", "电脑西" };
    static const char* kEn[4] = { "You (S)", "CPU East", "Partner (N)", "CPU West" };
    if (seat < 0 || seat > 3) return "?";
    return isEn() ? kEn[seat] : kZh[seat];
}

inline const char* rankNameTr(int rank) {
    if (rank == RANK_SJ) return isEn() ? "SJ" : "小王";
    if (rank == RANK_BJ) return isEn() ? "BJ" : "大王";
    return rankName(rank);
}

inline std::string comboDisplayNameTr(const Combo& c) {
    if (!c.isValid()) return "";
    if (!isEn()) return comboDisplayName(c);
    switch (c.type) {
        case ComboType::Single:        return "Single";
        case ComboType::Pair:          return "Pair";
        case ComboType::Triple:        return "Triple";
        case ComboType::FullHouse:     return "Full House";
        case ComboType::Straight:      return "Straight";
        case ComboType::Tube:          return "3-Pairs";
        case ComboType::SteelPlate:    return "Steel Plate";
        case ComboType::Bomb:          return std::to_string(c.cardCount) + "-Bomb!";
        case ComboType::StraightFlush: return "Str. Flush!";
        case ComboType::JokerBomb:     return "4-Joker Bomb!";
        default:                       return "";
    }
}

inline const char* difficultyNameTr(Difficulty d) {
    if (!isEn()) return difficultyName(d);
    switch (d) {
        case Difficulty::Easy:     return "Easy AI";
        case Difficulty::Normal:   return "Normal AI";
        case Difficulty::RlElite:  return "RL Elite";
        case Difficulty::RlMaster: return "RL Master";
    }
    return "Normal AI";
}

inline const char* finishTitleTr(int rank1to4) {
    static const char* kZh[4] = { "头游", "二游", "三游", "末游" };
    static const char* kEn[4] = { "1st", "2nd", "3rd", "4th" };
    if (rank1to4 < 1 || rank1to4 > 4) return "";
    return isEn() ? kEn[rank1to4 - 1] : kZh[rank1to4 - 1];
}

} // namespace gd
