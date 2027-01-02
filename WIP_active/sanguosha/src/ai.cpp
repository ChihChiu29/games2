#include "ai.h"
#include <algorithm>
#include <cmath>
#include <cstring>
#include <vector>

namespace sgs {

namespace {

const DeckStats& baseDeckStats() {
    static DeckStats base = []() {
        DeckStats s{};
        s.unseenTotal = 0;
        s.unseenSuit = {0, 0, 0, 0};
        s.unseenRed = 0;
        s.unseenBlack = 0;
        s.unseenDodge = 0;
        s.unseenPeach = 0;
        s.unseenNullify = 0;
        s.unseenSlash = 0;
        s.unseenLightningHit = 0;
        auto deck = buildStandardMilitaryDeck();
        for (const auto& c : deck) {
            s.unseenTotal++;
            s.unseenSuit[static_cast<int>(c.suit) & 3]++;
            if (c.isRed()) s.unseenRed++; else s.unseenBlack++;
            if (c.kind == CardKind::Dodge) s.unseenDodge++;
            else if (c.kind == CardKind::Peach) s.unseenPeach++;
            else if (c.kind == CardKind::Nullification) s.unseenNullify++;
            else if (c.isSlash()) s.unseenSlash++;
            if (c.suit == Suit::Spade && c.rank >= 2 && c.rank <= 9) s.unseenLightningHit++;
        }
        return s;
    }();
    return base;
}

void subtractSeenCard(DeckStats& s, const Card& c) {
    if (s.unseenTotal > 0) s.unseenTotal--;
    int si = static_cast<int>(c.suit) & 3;
    if (s.unseenSuit[si] > 0) s.unseenSuit[si]--;
    if (c.isRed()) { if (s.unseenRed > 0) s.unseenRed--; }
    else { if (s.unseenBlack > 0) s.unseenBlack--; }
    CardKind k = (c.id != 0) ? c.origKind : c.kind;
    if (k == CardKind::Dodge && s.unseenDodge > 0) s.unseenDodge--;
    else if (k == CardKind::Peach && s.unseenPeach > 0) s.unseenPeach--;
    else if (k == CardKind::Nullification && s.unseenNullify > 0) s.unseenNullify--;
    else if ((k == CardKind::Slash || k == CardKind::FireSlash || k == CardKind::ThunderSlash) && s.unseenSlash > 0) s.unseenSlash--;
    if (c.suit == Suit::Spade && c.rank >= 2 && c.rank <= 9 && s.unseenLightningHit > 0) s.unseenLightningHit--;
}

// Estimated probability a target with `handSize` holds at least 1 Dodge
float estTargetHasDodge(const GameEngine& eng, const DeckStats& ds, int targetSeat) {
    const Player& pt = eng.player(targetSeat);
    if (pt.hand.empty()) return 0.0f;
    float pSingle = ds.probCardIsDodge();
    if (pt.hasGeneral(GeneralId::ZhenJi)) pSingle = std::min(0.85f, pSingle + ds.probBlack() * 0.7f);
    else if (pt.hasGeneral(GeneralId::ZhaoYun)) pSingle = std::min(0.85f, pSingle + ds.probCardIsSlash() * 0.7f);
    float pNone = std::pow(std::max(0.0f, 1.0f - pSingle), static_cast<float>(pt.hand.size()));
    return 1.0f - pNone;
}

bool isMasochistGeneral(const Player& p) {
    return p.hasGeneral(GeneralId::GuoJia) ||
           p.hasGeneral(GeneralId::CaoCao) ||
           p.hasGeneral(GeneralId::SimaYi) ||
           p.hasGeneral(GeneralId::XiahouDun) ||
           p.hasGeneral(GeneralId::XunYu) ||
           p.hasGeneral(GeneralId::CaoPi) ||
           p.hasGeneral(GeneralId::CaiWenji);
}

bool hasFireCapability(const Player& p) {
    if (p.weapon && p.weapon->kind == CardKind::FeatherFan) return true;
    if (p.hasGeneral(GeneralId::WolongZhuge)) {
        for (const auto& c : p.hand) if (c.isRed()) return true;
    }
    for (const auto& c : p.hand) {
        if (c.kind == CardKind::FireSlash || c.kind == CardKind::FireAttack) return true;
    }
    return false;
}

bool hasElementalCapability(const Player& p) {
    if (hasFireCapability(p)) return true;
    for (const auto& c : p.hand) {
        if (c.kind == CardKind::ThunderSlash) return true;
    }
    return false;
}

int countDistinctSuits(const Player& p, int skipIdx = -1) {
    bool seen[4] = {false, false, false, false};
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (i == skipIdx) continue;
        seen[static_cast<int>(p.hand[i].suit) & 3] = true;
    }
    return (seen[0] ? 1 : 0) + (seen[1] ? 1 : 0) + (seen[2] ? 1 : 0) + (seen[3] ? 1 : 0);
}

int countSlashesInHand(const Player& p) {
    int n = 0;
    for (const auto& c : p.hand) {
        if (c.isSlash()) ++n;
        else if (p.hasGeneral(GeneralId::GuanYu) && c.isRed() && c.kind != CardKind::Peach) ++n;
        else if (p.hasGeneral(GeneralId::ZhaoYun) && c.kind == CardKind::Dodge) ++n;
    }
    return n;
}

int countDodgesInHand(const Player& p) {
    int n = 0;
    for (const auto& c : p.hand) {
        if (c.kind == CardKind::Dodge) ++n;
        else if (p.hasGeneral(GeneralId::ZhenJi) && c.isBlack()) ++n;
        else if (p.hasGeneral(GeneralId::ZhaoYun) && c.isSlash()) ++n;
    }
    return n;
}

int countPeachesInHand(const Player& p) {
    int n = 0;
    for (const auto& c : p.hand) {
        if (c.kind == CardKind::Peach) ++n;
    }
    return n;
}

// Public-info enhanced hostility (SmartAI role-counting + Rebel 3-card bounty + Renegade endgame)
float smartHostility(const GameEngine& eng, int observerSeat, int targetSeat) {
    if (observerSeat == targetSeat || !eng.player(targetSeat).alive) return -100.0f;
    const Player& obs = eng.player(observerSeat);
    const Player& tgt = eng.player(targetSeat);

    float h = eng.hostilityScore(observerSeat, targetSeat);

    // Public dead-role deduction: if all Loyalists are dead (revealed on death),
    // Lord/Loyalist knows every remaining unrevealed player is Rebel/Renegade.
    int deadLoyalists = 0, deadRebels = 0, deadRenegades = 0;
    for (int i = 0; i < eng.numPlayers(); ++i) {
        const Player& pi = eng.player(i);
        if (!pi.alive && pi.roleRevealed) {
            if (pi.role == Role::Loyalist) ++deadLoyalists;
            else if (pi.role == Role::Rebel) ++deadRebels;
            else if (pi.role == Role::Renegade) ++deadRenegades;
        }
    }
    int totalLoyalists = (eng.numPlayers() == 5) ? 1 : 2;
    int totalRebels    = (eng.numPlayers() == 5) ? 2 : 4;

    int knownLoyalists = deadLoyalists + (obs.role == Role::Loyalist ? 1 : 0);
    int knownRebels    = deadRebels + (obs.role == Role::Rebel ? 1 : 0);

    if ((obs.role == Role::Lord || obs.role == Role::Loyalist) && targetSeat != eng.lordSeat()) {
        if (knownLoyalists >= totalLoyalists) {
            h = std::max(h, 6.0f);
        }
        // Lord must NOT kill a suspected Loyalist (loses all hand & equips!)
        if (obs.role == Role::Lord && knownLoyalists < totalLoyalists &&
            tgt.hp <= 1 && eng.belief().lordAffinity[targetSeat] >= 1.0f) {
            return -20.0f;
        }
    }

    if (obs.role == Role::Rebel && targetSeat != eng.lordSeat()) {
        if (knownRebels >= totalRebels && eng.belief().lordAffinity[targetSeat] > -0.5f) {
            h = std::max(h, 4.0f);
        }
    }

    // Rebel 3-card kill bounty: huge incentive to finish a 1-HP suspected Rebel!
    if (h > 0.0f && tgt.hp <= 1) {
        bool likelyRebel = (tgt.roleRevealed && tgt.role == Role::Rebel) ||
                           (!tgt.roleRevealed && targetSeat != eng.lordSeat() &&
                            eng.belief().lordAffinity[targetSeat] <= -1.5f);
        if (likelyRebel && obs.role != Role::Rebel) {
            h += 6.5f; // +3 cards bounty!
        } else if (targetSeat == eng.lordSeat() && obs.role == Role::Rebel) {
            h += 12.0f; // Winning kill on Lord!
        }
    }

    // Renegade endgame: if all Rebels are dead, eliminate Loyalists FIRST before killing Lord!
    if (obs.role == Role::Renegade && deadRebels >= totalRebels) {
        bool soloVsLord = (eng.aliveCount() <= 2);
        if (targetSeat == eng.lordSeat()) {
            h = soloVsLord ? (12.0f + (5 - tgt.hp) * 2.0f) : -10.0f;
        } else {
            h = 12.0f + (5 - tgt.hp) * 1.5f;
        }
    }

    // Post-Round-1 anti-stall / excess-card probe on still-unknown seats
    if (h == 0.0f && targetSeat != eng.lordSeat() &&
        (obs.role == Role::Lord || obs.role == Role::Loyalist || obs.role == Role::Renegade) &&
        std::fabs(eng.belief().lordAffinity[targetSeat]) < 0.25f) {
        // Lord must never blind-kill an unrevealed 1-HP seat (could be Loyalist!)
        if (!(obs.role == Role::Lord && tgt.hp <= 1)) {
            bool afterRound1 = eng.turnCount() > eng.numPlayers();
            bool excessHand = (eng.currentSeat() == observerSeat && static_cast<int>(obs.hand.size()) > obs.hp);
            bool longPassive = eng.turnCount() >= eng.numPlayers() * 2 + 2;
            if (afterRound1 && (excessHand || longPassive)) {
                h = 0.9f;
            }
        }
    }
    (void)deadRenegades;
    return h;
}

// Exact expected Slash damage accounting for armor, Wine, XuChu, GudingBlade, FeatherFan, SilverLion, and Iron Chain!
int expectedSlashDamage(const GameEngine& eng, int attackerSeat, int targetSeat, const Card& slashCard, bool assumeWine = false) {
    const Player& att = eng.player(attackerSeat);
    const Player& tgt = eng.player(targetSeat);
    if (!tgt.alive) return 0;

    // ZhugeLiang Empty Fort immunity
    if (tgt.hasGeneral(GeneralId::ZhugeLiang) && tgt.hand.empty()) return 0;

    bool ignoreArmor = (att.weapon && att.weapon->kind == CardKind::Qinggang);
    DamageType dtype = DamageType::Normal;
    if (slashCard.kind == CardKind::FireSlash) dtype = DamageType::Fire;
    else if (slashCard.kind == CardKind::ThunderSlash) dtype = DamageType::Thunder;
    else if (att.weapon && att.weapon->kind == CardKind::FeatherFan &&
             tgt.armor && tgt.armor->kind == CardKind::VineArmor) {
        dtype = DamageType::Fire;
    }

    if (!ignoreArmor && tgt.armor) {
        if (tgt.armor->kind == CardKind::RenwangShield && eng.effectiveIsBlack(attackerSeat, slashCard)) return 0;
        if (tgt.armor->kind == CardKind::VineArmor && dtype == DamageType::Normal) return 0;
    }

    int dmg = 1;
    if (att.wineActive || assumeWine) dmg += 1;
    if (att.luoyiActive) dmg += 1;
    if (att.weapon && att.weapon->kind == CardKind::GudingBlade && tgt.hand.empty()) dmg += 1;
    if (!ignoreArmor && tgt.armor && tgt.armor->kind == CardKind::VineArmor && dtype == DamageType::Fire) dmg += 1;
    if (!ignoreArmor && tgt.armor && tgt.armor->kind == CardKind::SilverLion && dmg > 1) dmg = 1;
    return dmg;
}

// Pick indices of the K lowest-keep-value cards in hand (sorted descending for safe removal)
std::vector<int> pickLowestKeepIndices(const GameEngine& eng, int seat, int count, int excludeIdx = -1, int maxKeep = 999) {
    const Player& p = eng.player(seat);
    std::vector<std::pair<int, int>> scored;
    scored.reserve(p.hand.size());
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (i == excludeIdx) continue;
        int kv = aiCardKeepValue(eng, seat, p.hand[i]);
        if (kv <= maxKeep) scored.push_back({kv, i});
    }
    std::sort(scored.begin(), scored.end());
    std::vector<int> out;
    for (int k = 0; k < count && k < static_cast<int>(scored.size()); ++k) {
        out.push_back(scored[k].second);
    }
    std::sort(out.begin(), out.end(), std::greater<int>());
    return out;
}

} // namespace

DeckStats aiComputeDeckStats(const GameEngine& eng, int observerSeat) {
    DeckStats s = baseDeckStats();
    for (const auto& c : eng.discardPile()) subtractSeenCard(s, c);
    for (const auto& c : eng.gracePool()) subtractSeenCard(s, c);
    for (int i = 0; i < eng.numPlayers(); ++i) {
        const Player& p = eng.player(i);
        if (!p.alive) continue;
        if (p.weapon) subtractSeenCard(s, *p.weapon);
        if (p.armor) subtractSeenCard(s, *p.armor);
        if (p.horseMinus) subtractSeenCard(s, *p.horseMinus);
        if (p.horsePlus) subtractSeenCard(s, *p.horsePlus);
        for (const auto& c : p.judgeZone) subtractSeenCard(s, c);
        for (const auto& c : p.buquCards) subtractSeenCard(s, c);
        for (const auto& c : p.tianCards) subtractSeenCard(s, c);
        if (i == observerSeat) {
            for (const auto& c : p.hand) subtractSeenCard(s, c);
        }
    }
    return s;
}

int aiEvaluateAllyCardValue(const GameEngine& eng, int allySeat, const Card& c) {
    const Player& a = eng.player(allySeat);
    int v = aiCardKeepValue(eng, allySeat, c);
    // Extra synergy bonuses for gifting cards to specific ally generals (RenDe / HaoShi)
    if (a.hp <= 2 && (c.kind == CardKind::Peach || c.kind == CardKind::Wine || c.kind == CardKind::Dodge)) v += 24;
    if (a.hasGeneral(GeneralId::ZhangFei) || a.hasGeneral(GeneralId::LuBu) || a.hasGeneral(GeneralId::HuangGai)) {
        if (c.isSlash() || c.kind == CardKind::Crossbow) v += 22;
    }
    if (a.hasGeneral(GeneralId::HuangYueying) && c.category() == CardCat::Trick) v += 26;
    if (a.hasGeneral(GeneralId::SunShangxiang) &&
        (c.category() == CardCat::Weapon || c.category() == CardCat::Armor ||
         c.category() == CardCat::HorseMinus || c.category() == CardCat::HorsePlus)) v += 28;
    if (a.hasGeneral(GeneralId::GuanYu) && c.isRed()) v += 18;
    if (a.hasGeneral(GeneralId::ZhenJi) && c.isBlack()) v += 20;
    if (a.hasGeneral(GeneralId::GanNing) && c.isBlack()) v += 18;
    if (a.hasGeneral(GeneralId::DaQiao) && c.suit == Suit::Diamond) v += 22;
    if (a.hasGeneral(GeneralId::ZhangJiao) && (c.kind == CardKind::Dodge || c.suit == Suit::Spade)) v += 24;
    if (a.hasGeneral(GeneralId::WolongZhuge) && c.isBlack()) v += 20;
    if (a.hasGeneral(GeneralId::HuaTuo) && c.isRed()) v += 24;
    if (a.hasGeneral(GeneralId::XuHuang) && c.isBlack() &&
        c.category() != CardCat::Trick && c.category() != CardCat::DelayTrick) v += 18;
    return v;
}

float aiDefenseScore(const GameEngine& eng, int seat) {
    const Player& p = eng.player(seat);
    if (!p.alive) return 0.0f;

    float def = static_cast<float>(p.hp) * 2.0f + static_cast<float>(p.hand.size()) * 0.55f;
    if (p.armor) {
        switch (p.armor->kind) {
            case CardKind::EightDiagrams: def += 2.5f; break;
            case CardKind::RenwangShield: def += 2.2f; break;
            case CardKind::SilverLion:    def += 1.8f; break;
            case CardKind::VineArmor:     def += 1.6f; break;
            default: break;
        }
    }
    if (p.horsePlus) def += 1.5f;
    if (p.hasGeneral(GeneralId::ZhugeLiang) && p.hand.empty()) def += 6.0f;
    if (p.hasGeneral(GeneralId::ZhaoYun) || p.hasGeneral(GeneralId::ZhenJi)) def += 1.5f;
    if (p.hasGeneral(GeneralId::WolongZhuge) && !p.armor) def += 2.0f; // 八阵
    if (isMasochistGeneral(p) && p.hp >= 2) def += 2.2f;
    if (!p.judgeZone.empty()) def -= 1.2f;
    if (p.chained) def -= 0.7f;
    if (p.flipped) def -= 1.2f;
    return def;
}

int aiCardKeepValue(const GameEngine& eng, int seat, const Card& c) {
    const Player& p = eng.player(seat);
    int v = 50;

    switch (c.kind) {
        case CardKind::Peach:         v = (p.hp <= 2) ? 112 : ((p.hp < p.maxHp) ? 104 : 94); break;
        case CardKind::Nullification: v = 86; break;
        case CardKind::ExNihilo:      v = 84; break;
        case CardKind::Indulgence:    v = 80; break;
        case CardKind::Snatch:        v = 78; break;
        case CardKind::SupplyShortage:v = 74; break;
        case CardKind::Dismantle:     v = 72; break;
        case CardKind::Dodge: {
            int dodges = countDodgesInHand(p);
            v = (p.hp <= 2) ? 84 : (dodges <= 1 ? 74 : 58);
            if (p.armor && p.armor->kind == CardKind::EightDiagrams) v -= 8;
            break;
        }
        case CardKind::Wine:          v = (p.hp <= 1) ? 92 : 64; break;
        case CardKind::Crossbow:      v = (countSlashesInHand(p) >= 2) ? 88 : 74; break;
        case CardKind::EightDiagrams:
        case CardKind::RenwangShield:
        case CardKind::SilverLion:    v = 72; break;
        case CardKind::HorsePlus1:    v = 70; break;
        case CardKind::Duel:          v = 66; break;
        case CardKind::VineArmor:     v = 62; break;
        case CardKind::HorseMinus1:   v = 60; break;
        case CardKind::SavageAssault:
        case CardKind::ArcheryAttack: v = 60; break;
        case CardKind::FireSlash:
        case CardKind::ThunderSlash:  v = 56; break;
        case CardKind::FireAttack:    v = 54; break;
        case CardKind::PeachGarden:   v = (p.hp < p.maxHp) ? 68 : 48; break;
        case CardKind::Slash:         v = (countSlashesInHand(p) <= 1) ? 54 : 44; break;
        case CardKind::Collateral:    v = 52; break;
        case CardKind::AmazingGrace:  v = 44; break;
        case CardKind::IronChain:     v = 42; break;
        case CardKind::Lightning:     v = 28; break;
        default:                      v = 48; break;
    }

    // Redundant equipment penalty (except SunShangxiang 枭姬 and wounded SilverLion!)
    bool isSSX = p.hasGeneral(GeneralId::SunShangxiang);
    if (!isSSX) {
        if (c.category() == CardCat::Weapon && p.weapon) {
            if (c.kind != CardKind::Crossbow && c.weaponRange() <= p.weapon->weaponRange()) v = std::min(v, 22);
        } else if (c.category() == CardCat::Armor && p.armor) {
            if (!(c.kind == CardKind::SilverLion && p.hp < p.maxHp)) v = std::min(v, 24);
        } else if (c.category() == CardCat::HorseMinus && p.horseMinus) {
            v = std::min(v, 20);
        } else if (c.category() == CardCat::HorsePlus && p.horsePlus) {
            v = std::min(v, 20);
        }
    } else if (c.category() == CardCat::Weapon || c.category() == CardCat::Armor ||
               c.category() == CardCat::HorseMinus || c.category() == CardCat::HorsePlus) {
        v += 22; // 枭姬: equips are draw-2 engines!
    }

    // General-specific SmartAI card affinities
    if (p.hasGeneral(GeneralId::HuaTuo) && c.isRed()) v += 24;
    if (p.hasGeneral(GeneralId::ZhenJi) && c.isBlack()) v += 16;
    if (p.hasGeneral(GeneralId::GuanYu) && c.isRed()) v += 12;
    if (p.hasGeneral(GeneralId::GanNing) && c.isBlack()) v += 14;
    if (p.hasGeneral(GeneralId::DaQiao) && c.suit == Suit::Diamond) v += 18;
    if (p.hasGeneral(GeneralId::XuHuang) && c.isBlack() &&
        c.category() != CardCat::Trick && c.category() != CardCat::DelayTrick) v += 14;
    if (p.hasGeneral(GeneralId::WolongZhuge)) {
        if (c.isBlack()) v += 18; // 看破 = Nullification
        else v += 8;              // 火计 = FireAttack
    }
    if (p.hasGeneral(GeneralId::ZhangJiao)) {
        if (c.kind == CardKind::Dodge) v += 24; // 雷击
        if (c.suit == Suit::Spade) v += 18;     // 鬼道 ♠
        else if (c.isBlack()) v += 10;
    }
    if (p.hasGeneral(GeneralId::SimaYi) && c.suit == Suit::Spade) v += 8;
    if (p.hasGeneral(GeneralId::HuangYueying) && c.category() == CardCat::Trick) v += 20;
    if (p.hasGeneral(GeneralId::PangTong) && c.suit == Suit::Club) v += 10;
    if (p.hasGeneral(GeneralId::ZhangFei) && c.isSlash()) v += 16;
    if (p.hasGeneral(GeneralId::LuBu) && c.isSlash()) v += 10;
    if (p.hasGeneral(GeneralId::DongZhuo) && c.suit == Suit::Spade) v += 8;

    return v;
}

int aiScoreCardValue(const GameEngine& eng, int seat, const Card& c) {
    return aiCardKeepValue(eng, seat, c);
}

int aiPickBestTarget(const GameEngine& eng, int seat, const Card& c) {
    auto vt = eng.validTargetsForCard(seat, c);
    if (vt.empty()) return -1;

    const Player& me = eng.player(seat);
    const DeckStats ds = aiComputeDeckStats(eng, seat);
    int best = -1;
    float bestScore = -999.0f;

    for (int t : vt) {
        const Player& pt = eng.player(t);
        float h = smartHostility(eng, seat, t);

        // Priority 1: Friendly Dismantle/Snatch rescues an ally from Indulgence/Shortage/Lightning!
        if ((c.kind == CardKind::Dismantle || c.kind == CardKind::Snatch) &&
            eng.isFriendlyGuess(seat, t) && !pt.judgeZone.empty()) {
            float rescue = 14.0f + static_cast<float>(pt.hand.size()) * 0.8f;
            if (t == eng.lordSeat()) rescue += 4.0f;
            if (rescue > bestScore) { bestScore = rescue; best = t; }
            continue;
        }

        // Collateral on allied SunShangxiang triggers 枭姬 (+2 cards) while giving us her weapon!
        if (c.kind == CardKind::Collateral && eng.isFriendlyGuess(seat, t) &&
            pt.hasGeneral(GeneralId::SunShangxiang) && pt.weapon) {
            float syn = 7.0f;
            if (syn > bestScore) { bestScore = syn; best = t; }
            continue;
        }

        if (h <= 0.0f) continue;

        float score = h;
        float def = aiDefenseScore(eng, t);

        if (c.isSlash()) {
            int dmg = expectedSlashDamage(eng, seat, t, c);
            if (dmg <= 0) continue; // Never waste Slash on immune/blocked target!

            score += static_cast<float>(dmg) * 4.5f;
            if (dmg >= pt.hp) score += 9.0f; // Lethal kill shot!
            else if (pt.hp <= 1) score += 6.0f;

            // Favor low-defense / low-Dodge-probability targets (DeckStats card counting!)
            if (pt.hand.empty()) score += 4.5f;
            else {
                float pDodge = estTargetHasDodge(eng, ds, t);
                score += (1.0f - pDodge) * 3.5f - std::min(2.5f, def * 0.20f);
            }
            // MaChao 铁骑 bonus scales with remaining red card density
            if (me.hasGeneral(GeneralId::MaChao)) score += ds.probRed() * 3.0f;

            // Masochist avoidance: don't poke GuoJia/CaoCao/SimaYi/XiahouDun for 1 non-lethal damage
            if (isMasochistGeneral(pt) && dmg < pt.hp && pt.hp >= 2) {
                score -= 5.5f;
            }
            // Don't poke ZhangJiao with Slash if he has >=2 hand cards (雷击 risk!)
            if (pt.hasGeneral(GeneralId::ZhangJiao) && pt.hand.size() >= 2 && dmg < pt.hp) {
                score -= 4.5f;
            }

            // Iron Chain elemental bonus: sum expected chain-splash across enemies minus allies!
            if (pt.chained && (c.kind == CardKind::FireSlash || c.kind == CardKind::ThunderSlash ||
                               (me.weapon && me.weapon->kind == CardKind::FeatherFan &&
                                pt.armor && pt.armor->kind == CardKind::VineArmor))) {
                for (int s = 0; s < eng.numPlayers(); ++s) {
                    if (s != t && eng.player(s).alive && eng.player(s).chained) {
                        float sh = smartHostility(eng, seat, s);
                        score += (sh > 0.0f) ? 4.5f : -6.0f;
                    }
                }
            }
        } else if (c.kind == CardKind::Indulgence) {
            // Best on enemies with lots of cards & high threat
            score += static_cast<float>(pt.hand.size()) * 1.6f;
            if (pt.weapon && pt.weapon->kind == CardKind::Crossbow) score += 4.0f;
            if (pt.hp <= 2) score += 1.5f;
        } else if (c.kind == CardKind::SupplyShortage) {
            // Best on draw-reliant / low-hand enemies
            score += (pt.hand.size() <= 2) ? 4.0f : 1.8f;
            if (pt.hasGeneral(GeneralId::ZhouYu) || pt.hasGeneral(GeneralId::ZhangLiao) ||
                pt.hasGeneral(GeneralId::LuSu) || pt.hasGeneral(GeneralId::SunQuan)) score += 3.0f;
        } else if (c.kind == CardKind::Dismantle || c.kind == CardKind::Snatch) {
            bool hasOtherZone = !pt.hand.empty() || pt.weapon.has_value() || pt.horsePlus.has_value() || pt.horseMinus.has_value();
            bool onlyBadArmor = (!hasOtherZone && pt.armor.has_value() &&
                                 pt.armor->kind == CardKind::SilverLion && pt.hp < pt.maxHp);
            bool onlyJudgeZone = (!hasOtherZone && !pt.armor.has_value());
            if (onlyBadArmor || onlyJudgeZone) {
                continue; // Never cure an enemy's judgeZone or heal them via SilverLion!
            }
            if (pt.armor) {
                if (pt.armor->kind == CardKind::SilverLion && pt.hp < pt.maxHp) score -= 2.0f;
                else score += (pt.armor->kind == CardKind::EightDiagrams || pt.armor->kind == CardKind::RenwangShield) ? 4.5f : 3.0f;
            }
            if (pt.horsePlus) score += 3.0f;
            if (pt.weapon) score += (pt.weapon->kind == CardKind::Crossbow) ? 4.0f : 1.8f;
            if (pt.hand.size() == 1) score += 2.5f;
        } else if (c.kind == CardKind::Collateral) {
            if (!pt.weapon) continue;
            score += (pt.weapon->kind == CardKind::Crossbow) ? 5.5f : 3.0f;
        } else if (c.kind == CardKind::Duel) {
            int mySlashes = countSlashesInHand(me);
            int enemyHand = static_cast<int>(pt.hand.size());
            if (me.hp <= 1 && mySlashes == 0 && enemyHand >= 1) continue; // Avoid blind suicide Duel
            if (pt.hasGeneral(GeneralId::LuBu) && mySlashes < 2) score -= 9.0f;
            if (enemyHand <= 1) score += 5.5f;
            else score += static_cast<float>(mySlashes) * 2.0f - static_cast<float>(enemyHand) * 1.1f;
            if (isMasochistGeneral(pt) && pt.hp >= 2) score -= 4.0f;
        } else if (c.kind == CardKind::FireAttack) {
            if (pt.hand.empty()) continue;
            // Compute exact suit-match probability using remaining unseen suit ratios (exclude FireAttack itself!)
            float matchProb = 0.0f;
            bool haveSuit[4] = {false, false, false, false};
            for (const auto& hc : me.hand) {
                if (hc.id == c.id) continue;
                haveSuit[static_cast<int>(eng.effectiveSuit(seat, hc)) & 3] = true;
            }
            for (int si = 0; si < 4; ++si) {
                if (haveSuit[si]) matchProb += ds.probSuit(static_cast<Suit>(si));
            }
            score += matchProb * 5.0f;
            if (pt.armor && pt.armor->kind == CardKind::VineArmor) score += 7.5f;
            if (pt.chained) score += 3.0f;
            if (matchProb < 0.40f && !(pt.armor && pt.armor->kind == CardKind::VineArmor)) score -= 5.0f;
            if (isMasochistGeneral(pt) && pt.hp >= 2 && !(pt.armor && pt.armor->kind == CardKind::VineArmor)) score -= 4.0f;
        }

        if (score > bestScore) {
            bestScore = score;
            best = t;
        }
    }
    return (bestScore > 0.5f) ? best : -1;
}

void GameEngine::aiTakePlayStep(int seat) {
    Player& p = players_[seat];

    // =========================================================================
    // STAGE 1: Free Card Advantage & Hand-Sculpting Active Skills (SmartAI)
    // =========================================================================

    // 1a) ExNihilo first: draw 2 before committing other cards/skills!
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (p.hand[i].kind == CardKind::ExNihilo && canPlayCard(seat, i)) {
            Card c = removeHandCard(seat, i);
            executeCard(seat, c, -1);
            return;
        }
    }

    // 1b) Wounded SilverLion swap FIRST (free +1 HP heal before spending Peach!), then Peach
    if (p.hp < p.maxHp) {
        if (p.armor && p.armor->kind == CardKind::SilverLion) {
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                if (p.hand[i].category() == CardCat::Armor && canPlayCard(seat, i)) {
                    Card c = removeHandCard(seat, i);
                    executeCard(seat, c, -1);
                    return;
                }
            }
        }
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].kind == CardKind::Peach && canPlayCard(seat, i)) {
                Card c = removeHandCard(seat, i);
                executeCard(seat, c, -1);
                return;
            }
        }
    }

    // 1c) SunQuan [ZhiHeng]: cycle low-keep cards, but don't discard immediately playable power cards!
    if (canUseSkill(seat, ActiveSkillId::ZhiHeng)) {
        std::vector<int> drop;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            const Card& hc = p.hand[i];
            int kv = aiCardKeepValue(*this, seat, hc);
            if (kv > 64) continue;
            // Keep immediately playable power cards / needed equips
            if (hc.category() == CardCat::HorseMinus && !p.horseMinus) continue;
            if (hc.category() == CardCat::HorsePlus && !p.horsePlus) continue;
            if (hc.category() == CardCat::Weapon && !p.weapon) continue;
            if (hc.category() == CardCat::Armor && !p.armor) continue;
            if (hc.kind == CardKind::SavageAssault || hc.kind == CardKind::ArcheryAttack) continue;
            if (hc.isSlash() && canPlayCard(seat, i) && aiPickBestTarget(*this, seat, hc) >= 0) continue;
            if (hc.kind == CardKind::Wine && countSlashesInHand(p) >= 1) continue;
            if (hc.kind == CardKind::FireAttack && aiPickBestTarget(*this, seat, hc) >= 0) continue;
            drop.push_back(i);
        }
        std::sort(drop.begin(), drop.end(), std::greater<int>());
        if (!drop.empty()) {
            if (activateSkillInternal(seat, ActiveSkillId::ZhiHeng, drop)) return;
        }
    }

    // 1d) HuangGai [KuRou]: smart HP threshold (hp>=3, or hp==2 with Peach or Crossbow burst)
    if (canUseSkill(seat, ActiveSkillId::KuRou)) {
        bool safeKuRou = (p.hp >= 3 && p.hand.size() <= 5) ||
                         (p.hp == 2 && countPeachesInHand(p) >= 1 && p.hand.size() <= 4);
        if (safeKuRou) {
            if (activateSkillInternal(seat, ActiveSkillId::KuRou, {})) return;
        }
    }

    // 1e) HuaTuo [QingNang]: heal lowest-HP ally (prioritize Lord / self <=2) with worst non-Peach/Nullify card
    if (canUseSkill(seat, ActiveSkillId::QingNang) && !p.hand.empty()) {
        int bestHeal = -1;
        float bestNeed = -1.0f;
        for (int i = 0; i < numPlayers(); ++i) {
            if (players_[i].alive && players_[i].hp < players_[i].maxHp && isFriendlyGuess(seat, i)) {
                float need = static_cast<float>(players_[i].maxHp - players_[i].hp) * 2.0f +
                             (players_[i].hp <= 1 ? 6.0f : (players_[i].hp == 2 ? 2.5f : 0.0f)) +
                             (i == lordSeat_ ? 2.0f : 0.0f);
                if (need > bestNeed) { bestNeed = need; bestHeal = i; }
            }
        }
        if (bestHeal >= 0) {
            auto drop = pickLowestKeepIndices(*this, seat, 1, -1, 82);
            if (!drop.empty() && activateSkillInternal(seat, ActiveSkillId::QingNang, drop, bestHeal)) return;
        }
    }

    // 1f) SunShangxiang [JieYin]: discard 2 lowest-keep cards to heal self + wounded male ally
    if (canUseSkill(seat, ActiveSkillId::JieYin) && p.hand.size() >= 2) {
        int bestMale = -1;
        int lowestHp = 99;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i != seat && players_[i].alive && players_[i].isMale() &&
                players_[i].hp < players_[i].maxHp && isFriendlyGuess(seat, i)) {
                if (players_[i].hp < lowestHp) { lowestHp = players_[i].hp; bestMale = i; }
            }
        }
        if (bestMale >= 0 && (p.hp < p.maxHp || lowestHp <= 2)) {
            auto drop = pickLowestKeepIndices(*this, seat, 2, -1, 74);
            if (drop.size() == 2 && activateSkillInternal(seat, ActiveSkillId::JieYin, drop, bestMale)) return;
        }
    }

    // 1g) LuSu [DiMeng]: swap a low-hand ally with a high-hand enemy when affordable!
    if (canUseSkill(seat, ActiveSkillId::DiMeng)) {
        int bestAlly = -1, bestEnemy = -1;
        int bestGain = 1; // Require at least +2 net hand swing
        for (int a = 0; a < numPlayers(); ++a) {
            if (a == seat || !players_[a].alive || !isFriendlyGuess(seat, a)) continue;
            for (int e = 0; e < numPlayers(); ++e) {
                if (e == seat || e == a || !players_[e].alive || smartHostility(*this, seat, e) <= 0.0f) continue;
                int diff = static_cast<int>(players_[e].hand.size()) - static_cast<int>(players_[a].hand.size());
                if (diff > 0 && diff <= static_cast<int>(p.hand.size())) {
                    int netGain = diff * 2 - diff; // Ally gains diff, enemy loses diff, we spend diff
                    if (netGain > bestGain) { bestGain = netGain; bestAlly = a; bestEnemy = e; }
                }
            }
        }
        if (bestAlly >= 0 && bestEnemy >= 0) {
            int diff = std::abs(static_cast<int>(players_[bestEnemy].hand.size()) - static_cast<int>(players_[bestAlly].hand.size()));
            auto drop = pickLowestKeepIndices(*this, seat, diff);
            if (static_cast<int>(drop.size()) >= diff &&
                activateSkillInternal(seat, ActiveSkillId::DiMeng, drop, bestAlly, bestEnemy)) {
                return;
            }
        }
    }

    // 1h) TaiShiCi [TianYi]: clash with highest-rank card when rank >= 10 & holding Slash(es)
    if (canUseSkill(seat, ActiveSkillId::TianYi) && !p.hand.empty() && countSlashesInHand(p) >= 1) {
        int bestCard = -1;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].kind != CardKind::Peach && p.hand[i].rank >= 10) {
                if (bestCard < 0 || p.hand[i].rank > p.hand[bestCard].rank) bestCard = i;
            }
        }
        int bestFoe = -1;
        float bestH = 0.0f;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i != seat && players_[i].alive && !players_[i].hand.empty()) {
                float h = smartHostility(*this, seat, i);
                if (h > bestH) { bestH = h; bestFoe = i; }
            }
        }
        if (bestCard >= 0 && bestFoe >= 0) {
            if (activateSkillInternal(seat, ActiveSkillId::TianYi, {bestCard}, bestFoe)) return;
        }
    }

    // 1i) JiangWei [TiaoXin]: strip a card from highest-hostility enemy
    if (canUseSkill(seat, ActiveSkillId::TiaoXin)) {
        int bestFoe = -1;
        float bestScore = 0.0f;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i != seat && players_[i].alive && distance(i, seat) <= attackRange(i) &&
                (!players_[i].hand.empty() || players_[i].totalEquips() > 0)) {
                float h = smartHostility(*this, seat, i);
                if (h > 0.0f) {
                    float sc = h + (players_[i].armor ? 2.5f : 0.0f) + (players_[i].hand.size() <= 1 ? 2.0f : 0.0f);
                    if (sc > bestScore) { bestScore = sc; bestFoe = i; }
                }
            }
        }
        if (bestFoe >= 0 && activateSkillInternal(seat, ActiveSkillId::TiaoXin, {}, bestFoe)) return;
    }

    // 1j) ZhouYu [FanJian]: give lowest-keep card to highest-threat non-masochist enemy
    if (canUseSkill(seat, ActiveSkillId::FanJian) && !p.hand.empty()) {
        auto drop = pickLowestKeepIndices(*this, seat, 1, -1, 68);
        if (!drop.empty()) {
            int bestFoe = -1;
            float bestScore = 0.0f;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive) {
                    float h = smartHostility(*this, seat, i);
                    if (h > 0.0f) {
                        float sc = h + (players_[i].hp <= 1 ? 5.0f : 0.0f) - (isMasochistGeneral(players_[i]) && players_[i].hp >= 2 ? 4.0f : 0.0f);
                        if (sc > bestScore) { bestScore = sc; bestFoe = i; }
                    }
                }
            }
            if (bestFoe >= 0 && activateSkillInternal(seat, ActiveSkillId::FanJian, drop, bestFoe)) return;
        }
    }

    // 1k) DianWei [QiangXi]: discard weapon or spend 1 HP (if hp>=3 or lethal on 1-HP foe)
    if (canUseSkill(seat, ActiveSkillId::QiangXi)) {
        int bestFoe = -1;
        float bestScore = 0.0f;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i != seat && players_[i].alive && distance(seat, i) <= attackRange(seat)) {
                float h = smartHostility(*this, seat, i);
                if (h > 0.0f) {
                    float sc = h + (players_[i].hp <= 1 ? 7.0f : 0.0f) - (isMasochistGeneral(players_[i]) && players_[i].hp >= 2 ? 4.0f : 0.0f);
                    if (sc > bestScore) { bestScore = sc; bestFoe = i; }
                }
            }
        }
        bool worthIt = bestFoe >= 0 && (p.weapon.has_value() || p.hp >= 3 || (p.hp == 2 && players_[bestFoe].hp <= 1));
        if (worthIt && activateSkillInternal(seat, ActiveSkillId::QiangXi, {}, bestFoe)) return;
    }

    // 1l) DiaoChan [LiJian]: pit 2 hostile males against each other (lowest-hand male defends first!)
    if (canUseSkill(seat, ActiveSkillId::LiJian) && !p.hand.empty()) {
        std::vector<int> hostileMales;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i != seat && players_[i].alive && players_[i].isMale() && smartHostility(*this, seat, i) > 0.0f) {
                hostileMales.push_back(i);
            }
        }
        if (hostileMales.size() >= 2) {
            std::sort(hostileMales.begin(), hostileMales.end(), [&](int a, int b) {
                // Put lower-HP / lower-hand male first as targetSeat (must Slash first!)
                int sa = players_[a].hp * 3 + static_cast<int>(players_[a].hand.size());
                int sb = players_[b].hp * 3 + static_cast<int>(players_[b].hand.size());
                return sa < sb;
            });
            auto drop = pickLowestKeepIndices(*this, seat, 1, -1, 72);
            if (!drop.empty() && activateSkillInternal(seat, ActiveSkillId::LiJian, drop, hostileMales[0], hostileMales[1])) {
                return;
            }
        }
    }

    // 1m) LiuBei [RenDe]: donate best ally-synergy cards to friendly ally (and heal self at 2 given!)
    if (canUseSkill(seat, ActiveSkillId::RenDe) && p.hand.size() >= 2) {
        int bestAlly = -1;
        float bestNeed = -1.0f;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i != seat && players_[i].alive && isFriendlyGuess(seat, i)) {
                float need = (i == lordSeat_ ? 4.0f : 0.0f) +
                             std::max(0.0f, 4.0f - static_cast<float>(players_[i].hand.size())) +
                             (players_[i].hp <= 2 ? 2.5f : 0.0f) +
                             (players_[i].hasGeneral(GeneralId::ZhangFei) || players_[i].hasGeneral(GeneralId::HuangYueying) ? 1.5f : 0.0f);
                if (need > bestNeed) { bestNeed = need; bestAlly = i; }
            }
        }
        bool wantHeal = (p.hp < p.maxHp && p.rendeGiven >= 0 && p.rendeGiven < 2);
        bool excessCards = (static_cast<int>(p.hand.size()) > p.hp + 1);
        if (bestAlly >= 0 && (wantHeal || excessCards)) {
            int giveCnt = wantHeal ? std::max(1, 2 - p.rendeGiven) : 1;
            // Rank hand cards by (ally value - self keep value) so we gift cards that shine in ally's hand!
            std::vector<std::pair<int, int>> ranked;
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                int selfKv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (selfKv > (wantHeal ? 86 : 64)) continue;
                int allyVal = aiEvaluateAllyCardValue(*this, bestAlly, p.hand[i]);
                ranked.push_back({allyVal - selfKv, i});
            }
            std::sort(ranked.begin(), ranked.end(), [](const auto& a, const auto& b) { return a.first > b.first; });
            std::vector<int> give;
            for (int k = 0; k < giveCnt && k < static_cast<int>(ranked.size()); ++k) {
                give.push_back(ranked[k].second);
            }
            std::sort(give.begin(), give.end(), std::greater<int>());
            if (static_cast<int>(give.size()) == giveCnt &&
                activateSkillInternal(seat, ActiveSkillId::RenDe, give, bestAlly)) {
                return;
            }
        }
    }

    // 1n) XunYu [QuHu]: clash with higher-HP foe to make them deal 1 dmg to another enemy in their range!
    if (canUseSkill(seat, ActiveSkillId::QuHu) && !p.hand.empty()) {
        int bestHighCard = 0;
        for (int i = 1; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].rank > p.hand[bestHighCard].rank) bestHighCard = i;
        }
        if (p.hand[bestHighCard].rank >= 10) {
            int bestTiger = -1, bestVic = -1;
            float bestScore = 0.0f;
            for (int t = 0; t < numPlayers(); ++t) {
                if (t == seat || !players_[t].alive || players_[t].hp <= p.hp || players_[t].hand.empty()) continue;
                for (int v = 0; v < numPlayers(); ++v) {
                    if (v == t || v == seat || !players_[v].alive) continue;
                    if (distance(t, v) > attackRange(t)) continue;
                    float h = smartHostility(*this, seat, v);
                    if (h > bestScore) { bestScore = h; bestTiger = t; bestVic = v; }
                }
            }
            if (bestTiger >= 0 && bestVic >= 0 &&
                activateSkillInternal(seat, ActiveSkillId::QuHu, {bestHighCard}, bestTiger, bestVic)) {
                return;
            }
        }
    }

    // 1o) JiaXu [LuanWu]: 1/game limited chaos when foes outnumber allies or enemies are low HP
    if (canUseSkill(seat, ActiveSkillId::LuanWu) && turnCount_ >= numPlayers()) {
        float net = 0.0f;
        for (int s = 0; s < numPlayers(); ++s) {
            if (s == seat || !players_[s].alive) continue;
            float w = (players_[s].hp <= 1 ? 2.5f : 1.0f) + (players_[s].hand.size() <= 2 ? 0.8f : 0.0f);
            if (isFriendlyGuess(seat, s)) net -= w * 1.4f;
            else if (smartHostility(*this, seat, s) > 0.0f) net += w;
        }
        if (net >= 1.5f && activateSkillInternal(seat, ActiveSkillId::LuanWu, {})) {
            return;
        }
    }

    // =========================================================================
    // STAGE 2 & 3: SmartAI Sequenced Card Play & Lethal Burst Planner
    // Order: Equips -> Collateral -> Snatch/Dismantle -> Delay Tricks ->
    //        IronChain Combo -> Weighted AOE/Garden/Grace -> Wine+Slash Burst -> Duel/FireAttack
    // =========================================================================
    int bestCardIdx = -1;
    int bestTarget = -1;
    int bestTarget2 = -1;
    float bestPriority = 0.0f;

    // Pre-check best Slash + target to coordinate Wine & IronChain combos
    int bestSlashIdx = -1;
    int bestSlashTgt = -1;
    int bestSlashDmg = 0;
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (p.hand[i].isSlash() && canPlayCard(seat, i)) {
            int t = aiPickBestTarget(*this, seat, p.hand[i]);
            if (t >= 0) {
                int d = expectedSlashDamage(*this, seat, t, p.hand[i], true);
                if (d > bestSlashDmg || (d == bestSlashDmg && bestSlashIdx >= 0 &&
                    aiCardKeepValue(*this, seat, p.hand[i]) < aiCardKeepValue(*this, seat, p.hand[bestSlashIdx]))) {
                    bestSlashDmg = d;
                    bestSlashIdx = i;
                    bestSlashTgt = t;
                }
            }
        }
    }

    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        const Card& c = p.hand[i];
        if (!canPlayCard(seat, i)) continue;

        float prio = -1.0f;
        int tgt = -1;
        int tgt2 = -1;

        if (c.category() == CardCat::Weapon || c.category() == CardCat::Armor ||
            c.category() == CardCat::HorseMinus || c.category() == CardCat::HorsePlus) {
            bool upgrade = false;
            bool isSSX = p.hasGeneral(GeneralId::SunShangxiang);
            auto weaponPower = [](CardKind k) -> int {
                switch (k) {
                    case CardKind::Qinggang:   return 36;
                    case CardKind::GudingBlade:return 34;
                    case CardKind::KylinBow:   return 32;
                    case CardKind::FeatherFan: return 31;
                    case CardKind::Spear:      return 28;
                    default:                   return 20;
                }
            };
            bool enemyHasFire = false;
            for (int s = 0; s < numPlayers(); ++s) {
                if (s != seat && players_[s].alive && smartHostility(*this, seat, s) > 0.0f) {
                    if (players_[s].hasGeneral(GeneralId::WolongZhuge) ||
                        (players_[s].weapon && players_[s].weapon->kind == CardKind::FeatherFan)) {
                        enemyHasFire = true;
                        break;
                    }
                }
            }
            if (c.category() == CardCat::Weapon) {
                if (!p.weapon) {
                    upgrade = true;
                } else if (c.kind == CardKind::Crossbow && p.weapon->kind != CardKind::Crossbow) {
                    // Only swap a longer-range weapon for Crossbow when we can actually burst an enemy at dist 1!
                    bool hasDist1Foe = false;
                    for (int s = 0; s < numPlayers(); ++s) {
                        if (s != seat && players_[s].alive && distance(seat, s) <= 1 && smartHostility(*this, seat, s) > 0.0f) {
                            hasDist1Foe = true;
                            break;
                        }
                    }
                    if (!p.hasGeneral(GeneralId::ZhangFei) &&
                        (p.weapon->weaponRange() <= 1 || (countSlashesInHand(p) >= 2 && hasDist1Foe))) {
                        upgrade = true;
                    }
                } else if (p.weapon->kind != CardKind::Crossbow) {
                    if (c.weaponRange() > p.weapon->weaponRange() ||
                        (c.weaponRange() == p.weapon->weaponRange() && weaponPower(c.kind) > weaponPower(p.weapon->kind))) {
                        upgrade = true;
                    }
                }
                if (isSSX && p.hand.size() <= 6) {
                    upgrade = true;
                }
            } else if (c.category() == CardCat::Armor) {
                if (!p.armor) {
                    // Avoid equipping VineArmor into WolongZhuge / FeatherFan unless low HP
                    if (c.kind != CardKind::VineArmor || !enemyHasFire || p.hp <= 1) upgrade = true;
                } else if (p.armor->kind == CardKind::SilverLion && p.hp < p.maxHp) {
                    upgrade = true; // +1 HP heal!
                } else if (p.armor->kind == CardKind::VineArmor && c.kind != CardKind::VineArmor && enemyHasFire) {
                    upgrade = true;
                } else if (isSSX && p.hand.size() <= 6) {
                    upgrade = true;
                }
            } else if (c.category() == CardCat::HorseMinus) {
                if (!p.horseMinus || (isSSX && p.hand.size() <= 6)) upgrade = true;
            } else if (c.category() == CardCat::HorsePlus) {
                if (!p.horsePlus || (isSSX && p.hand.size() <= 6)) upgrade = true;
            }
            if (upgrade) prio = (c.category() == CardCat::HorseMinus || c.category() == CardCat::Weapon) ? 94.0f : 90.0f;
        } else if (c.kind == CardKind::Collateral) {
            tgt = aiPickBestTarget(*this, seat, c);
            if (tgt >= 0) prio = 89.0f;
        } else if (c.kind == CardKind::Snatch || c.kind == CardKind::Dismantle) {
            tgt = aiPickBestTarget(*this, seat, c);
            if (tgt >= 0) {
                bool rescue = isFriendlyGuess(seat, tgt) && !players_[tgt].judgeZone.empty();
                prio = rescue ? 95.0f : ((c.kind == CardKind::Snatch) ? 88.0f : 85.0f);
            }
        } else if (c.kind == CardKind::Indulgence || c.kind == CardKind::SupplyShortage) {
            tgt = aiPickBestTarget(*this, seat, c);
            if (tgt >= 0) prio = (c.kind == CardKind::Indulgence) ? 84.0f : 82.0f;
        } else if (c.kind == CardKind::IronChain) {
            // SmartAI: chain 2 unchained foes, or chain 1 foe if another foe is already chained, or unchain a chained ally!
            std::vector<int> unchainedFoes;
            int chainedFoes = 0;
            int chainedAlly = -1;
            for (int s = 0; s < numPlayers(); ++s) {
                if (!players_[s].alive) continue;
                if (c.isBlack() && players_[s].hasGeneral(GeneralId::JiaXu)) continue;
                if (smartHostility(*this, seat, s) > 0.0f) {
                    if (players_[s].chained) ++chainedFoes;
                    else unchainedFoes.push_back(s);
                } else if (isFriendlyGuess(seat, s) && players_[s].chained && chainedAlly < 0) {
                    chainedAlly = s;
                }
            }
            std::sort(unchainedFoes.begin(), unchainedFoes.end(), [&](int a, int b) {
                return smartHostility(*this, seat, a) > smartHostility(*this, seat, b);
            });
            if (hasElementalCapability(p) && unchainedFoes.size() >= 2) {
                tgt = unchainedFoes[0];
                tgt2 = unchainedFoes[1];
                prio = 81.0f;
            } else if (hasElementalCapability(p) && chainedFoes >= 1 && !unchainedFoes.empty()) {
                tgt = unchainedFoes[0];
                tgt2 = chainedAlly; // Also unchain ally if one is chained!
                prio = 80.5f;
            } else if (chainedAlly >= 0 && chainedFoes >= 1) {
                tgt = chainedAlly;
                prio = 76.0f;
            } else {
                prio = 60.0f; // Recast to draw 1
            }
        } else if (c.kind == CardKind::SavageAssault || c.kind == CardKind::ArcheryAttack) {
            // Renegade lays low in Round 1 instead of firing AOE at Lord + everyone
            bool renegadeRound1 = (p.role == Role::Renegade && turnCount_ <= numPlayers());
            float net = 0.0f;
            for (int s = 0; s < numPlayers(); ++s) {
                if (s == seat || !players_[s].alive) continue;
                const Player& ps = players_[s];
                // Skip immune targets (VineArmor, MengHuo for Savages, ZhuRong for Savages)
                if (ps.armor && ps.armor->kind == CardKind::VineArmor) continue;
                if (c.kind == CardKind::SavageAssault &&
                    (ps.hasGeneral(GeneralId::MengHuo) || ps.hasGeneral(GeneralId::ZhuRong))) continue;
                float weight = (ps.hp <= 1) ? 2.4f : (ps.hand.size() <= 1 ? 1.4f : 1.0f);
                float sh = smartHostility(*this, seat, s);
                if (isFriendlyGuess(seat, s) || sh < 0.0f) {
                    net -= weight * (s == lordSeat_ && ps.hp <= 2 ? 2.2f : 1.3f);
                } else {
                    net += weight * (sh > 0.0f ? 1.1f : 0.3f);
                }
            }
            if (!renegadeRound1 && net > 0.4f) prio = 79.0f + std::min(5.0f, net);
        } else if (c.kind == CardKind::PeachGarden) {
            float net = 0.0f;
            for (int s = 0; s < numPlayers(); ++s) {
                if (!players_[s].alive || players_[s].hp >= players_[s].maxHp) continue;
                float w = (players_[s].hp <= 1) ? 2.2f : 1.0f;
                if (isFriendlyGuess(seat, s)) net += w;
                else net -= w;
            }
            if (net > 0.2f) prio = 77.0f;
        } else if (c.kind == CardKind::AmazingGrace) {
            int allies = 1, foes = 0; // include self in allies
            for (int s = 0; s < numPlayers(); ++s) {
                if (s != seat && players_[s].alive) {
                    if (isFriendlyGuess(seat, s)) ++allies;
                    else ++foes;
                }
            }
            if (p.hasGeneral(GeneralId::HuangYueying) || (p.hand.size() <= 3 && allies >= foes)) {
                prio = 75.0f;
            }
        } else if (c.kind == CardKind::Lightning) {
            const DeckStats ds = aiComputeDeckStats(*this, seat);
            int foes = 0, allies = 0;
            for (int s = 0; s < numPlayers(); ++s) {
                if (players_[s].alive) {
                    if (isFriendlyGuess(seat, s)) ++allies;
                    else ++foes;
                }
            }
            if ((foes >= allies + 2 && ds.probLightningHit() >= 0.08f) ||
                p.hasGeneral(GeneralId::SimaYi) || p.hasGeneral(GeneralId::ZhangJiao)) {
                prio = 58.0f;
            }
        } else if (c.kind == CardKind::Wine) {
            // Drink Wine before a 2+ dmg Slash when target is likely to be hit (or lethal / undodgeable)
            if (bestSlashIdx >= 0 && bestSlashTgt >= 0 && bestSlashDmg >= 2) {
                const Player& bt = players_[bestSlashTgt];
                const DeckStats ds = aiComputeDeckStats(*this, seat);
                bool hardToDodge = p.hasGeneral(GeneralId::MaChao) || p.hasGeneral(GeneralId::HuangZhong) ||
                                   p.hasGeneral(GeneralId::LuBu) || bt.hand.size() <= 2 ||
                                   estTargetHasDodge(*this, ds, bestSlashTgt) <= 0.60f ||
                                   bestSlashDmg >= bt.hp;
                if (hardToDodge) prio = 74.0f;
            }
        } else if (c.kind == CardKind::FireAttack) {
            tgt = aiPickBestTarget(*this, seat, c);
            if (tgt >= 0) prio = 71.0f;
        } else if (c.kind == CardKind::Duel) {
            tgt = aiPickBestTarget(*this, seat, c);
            if (tgt >= 0) {
                // If holding only 1 Slash alongside Duel, play Slash first unless Duel is lethal
                bool lethalDuel = (players_[tgt].hp <= 1);
                prio = (bestSlashIdx >= 0 && countSlashesInHand(p) <= 1 && !lethalDuel) ? 64.0f : 70.0f;
            }
        } else if (c.isSlash()) {
            tgt = aiPickBestTarget(*this, seat, c);
            if (tgt >= 0) {
                int dmg = expectedSlashDamage(*this, seat, tgt, c);
                // LuMeng [KeJi]: skip low-impact Slash to preserve big hand when excess cards > 1
                bool lumengHold = p.hasGeneral(GeneralId::LuMeng) && !p.slashPlayedThisTurn &&
                                  static_cast<int>(p.hand.size()) > p.hp + 1 &&
                                  dmg < 2 && players_[tgt].hp > 2;
                if (!lumengHold) {
                    prio = 65.0f + static_cast<float>(dmg) * 2.0f;
                    if (dmg >= players_[tgt].hp) prio += 4.0f;
                    // Prefer spending normal Slash before Fire/Thunder when damage is equal
                    if (c.kind == CardKind::Slash) prio += 0.3f;
                }
            }
        }

        if (prio > bestPriority) {
            bestPriority = prio;
            bestCardIdx = i;
            bestTarget = tgt;
            bestTarget2 = tgt2;
        }
    }

    // DongZhuo [JiuChi]: convert low-keep Spade into Wine BEFORE Slash fires (same priority 74 as Wine)!
    if (canUseSkill(seat, ActiveSkillId::JiuChi) && bestPriority < 74.0f &&
        bestSlashIdx >= 0 && bestSlashTgt >= 0 && bestSlashDmg >= 2) {
        const Player& bt = players_[bestSlashTgt];
        const DeckStats ds = aiComputeDeckStats(*this, seat);
        bool hittable = bt.hand.size() <= 2 || estTargetHasDodge(*this, ds, bestSlashTgt) <= 0.60f || bestSlashDmg >= bt.hp;
        if (hittable) {
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                if (i != bestSlashIdx && p.hand[i].suit == Suit::Spade &&
                    aiCardKeepValue(*this, seat, p.hand[i]) < 64) {
                    if (activateSkillInternal(seat, ActiveSkillId::JiuChi, {i})) return;
                }
            }
        }
    }

    if (bestCardIdx >= 0) {
        bool wasLast = (p.hand.size() == 1);
        Card c = removeHandCard(seat, bestCardIdx);
        if (c.isSlash() && p.tianyiWon && bestTarget >= 0 && bestTarget2 < 0) {
            auto vt = validTargetsForCard(seat, c);
            float bestSc2 = 0.0f;
            for (int cand : vt) {
                if (cand == bestTarget) continue;
                float sc = smartHostility(*this, seat, cand);
                if (sc > bestSc2) { bestSc2 = sc; bestTarget2 = cand; }
            }
        }
        executeCard(seat, c, bestTarget, bestTarget2, wasLast);
        return;
    }

    // =========================================================================
    // STAGE 4: All Conversion Skills (SmartAI via shared activateSkillInternal)
    // =========================================================================

    // 4a) DengAi [JiXi]: turn Field cards into free Snatches!
    if (canUseSkill(seat, ActiveSkillId::JiXi) && !p.tianCards.empty()) {
        Card vc = p.tianCards.back();
        vc.kind = CardKind::Snatch;
        int tgt = aiPickBestTarget(*this, seat, vc);
        if (tgt >= 0 && activateSkillInternal(seat, ActiveSkillId::JiXi, {}, tgt)) return;
    }

    // 4b) DaQiao [GuoSe]: turn low/mid-keep Diamond into Indulgence
    if (canUseSkill(seat, ActiveSkillId::GuoSe)) {
        int bestIdx = -1, bestTgt = -1, bestKv = 82;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].suit == Suit::Diamond && p.hand[i].kind != CardKind::Peach) {
                Card vc = p.hand[i]; vc.kind = CardKind::Indulgence;
                int tgt = aiPickBestTarget(*this, seat, vc);
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (tgt >= 0 && kv < bestKv) { bestKv = kv; bestIdx = i; bestTgt = tgt; }
            }
        }
        if (bestIdx >= 0 && activateSkillInternal(seat, ActiveSkillId::GuoSe, {bestIdx}, bestTgt)) return;
    }

    // 4c) XuHuang [DuanLiang]: turn low/mid-keep Black Basic/Equip into SupplyShortage
    if (canUseSkill(seat, ActiveSkillId::DuanLiang)) {
        int bestIdx = -1, bestTgt = -1, bestKv = 78;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            CardCat cat = p.hand[i].category();
            if (p.hand[i].isBlack() && cat != CardCat::Trick && cat != CardCat::DelayTrick) {
                Card vc = p.hand[i]; vc.kind = CardKind::SupplyShortage;
                int tgt = aiPickBestTarget(*this, seat, vc);
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (tgt >= 0 && kv < bestKv) { bestKv = kv; bestIdx = i; bestTgt = tgt; }
            }
        }
        if (bestIdx >= 0 && activateSkillInternal(seat, ActiveSkillId::DuanLiang, {bestIdx}, bestTgt)) return;
    }

    // 4d) GanNing [QiXi]: turn low-keep Black card into Dismantle
    if (canUseSkill(seat, ActiveSkillId::QiXi)) {
        int bestIdx = -1, bestTgt = -1, bestKv = 76;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].isBlack() && p.hand[i].kind != CardKind::Nullification &&
                !(p.hand[i].kind == CardKind::Wine && p.hp <= 1)) {
                Card vc = p.hand[i]; vc.kind = CardKind::Dismantle;
                int tgt = aiPickBestTarget(*this, seat, vc);
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (tgt >= 0 && kv < bestKv) { bestKv = kv; bestIdx = i; bestTgt = tgt; }
            }
        }
        if (bestIdx >= 0 && activateSkillInternal(seat, ActiveSkillId::QiXi, {bestIdx}, bestTgt)) return;
    }

    // 4e) WolongZhuge [HuoJi]: turn low-keep Red card into FireAttack when suit diversity >= 2 or VineArmor
    if (canUseSkill(seat, ActiveSkillId::HuoJi) && p.hand.size() >= 2) {
        int bestIdx = -1, bestTgt = -1, bestKv = 68;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].isRed() && p.hand[i].kind != CardKind::Peach) {
                Card vc = p.hand[i]; vc.kind = CardKind::FireAttack;
                int tgt = aiPickBestTarget(*this, seat, vc);
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (tgt >= 0 && kv < bestKv && countDistinctSuits(p, i) >= 2) {
                    bestKv = kv; bestIdx = i; bestTgt = tgt;
                }
            }
        }
        if (bestIdx >= 0 && activateSkillInternal(seat, ActiveSkillId::HuoJi, {bestIdx}, bestTgt)) return;
    }

    // 4f) PangTong [LianHuan]: chain enemies if elemental available, or recast excess low-keep Club
    if (canUseSkill(seat, ActiveSkillId::LianHuan)) {
        int clubIdx = -1;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].suit == Suit::Club && p.hand[i].kind != CardKind::IronChain &&
                aiCardKeepValue(*this, seat, p.hand[i]) < 62) {
                clubIdx = i;
                break;
            }
        }
        if (clubIdx >= 0) {
            int t1 = -1, t2 = -1;
            if (hasElementalCapability(p)) {
                std::vector<int> unchainedFoes;
                int chainedFoes = 0;
                for (int s = 0; s < numPlayers(); ++s) {
                    if (players_[s].alive && !players_[s].hasGeneral(GeneralId::JiaXu) &&
                        smartHostility(*this, seat, s) > 0.0f) {
                        if (players_[s].chained) ++chainedFoes;
                        else unchainedFoes.push_back(s);
                    }
                }
                std::sort(unchainedFoes.begin(), unchainedFoes.end(), [&](int a, int b) {
                    return smartHostility(*this, seat, a) > smartHostility(*this, seat, b);
                });
                if (unchainedFoes.size() >= 2) { t1 = unchainedFoes[0]; t2 = unchainedFoes[1]; }
                else if (chainedFoes >= 1 && !unchainedFoes.empty()) { t1 = unchainedFoes[0]; }
            }
            if (t1 >= 0 || aiCardKeepValue(*this, seat, p.hand[clubIdx]) < 56) {
                if (activateSkillInternal(seat, ActiveSkillId::LianHuan, {clubIdx}, t1, t2)) return;
            }
        }
    }

    // 4h) GuanYu [WuSheng]: convert lowest-keep Red non-Peach card into Slash
    if (canUseSkill(seat, ActiveSkillId::WuSheng)) {
        int bestIdx = -1, bestTgt = -1, bestKv = 76;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].isRed() && p.hand[i].kind != CardKind::Peach) {
                Card vc = p.hand[i]; vc.kind = CardKind::Slash;
                int tgt = aiPickBestTarget(*this, seat, vc);
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (tgt >= 0 && kv < bestKv) { bestKv = kv; bestIdx = i; bestTgt = tgt; }
            }
        }
        if (bestIdx >= 0 && activateSkillInternal(seat, ActiveSkillId::WuSheng, {bestIdx}, bestTgt)) return;
    }

    // 4i) ZhaoYun [LongDan]: convert Dodge into Slash (keep at least 1 Dodge when hp <= 2)
    if (canUseSkill(seat, ActiveSkillId::LongDan)) {
        int dodges = countDodgesInHand(p);
        if (dodges >= 2 || p.hp >= 3) {
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                if (p.hand[i].kind == CardKind::Dodge) {
                    Card vc = p.hand[i]; vc.kind = CardKind::Slash;
                    int tgt = aiPickBestTarget(*this, seat, vc);
                    if (tgt >= 0 && activateSkillInternal(seat, ActiveSkillId::LongDan, {i}, tgt)) return;
                }
            }
        }
    }

    // 4j) YuanShao [LuanJi]: weighted AOE score (never kill a low-HP Lord/ally!)
    if (canUseSkill(seat, ActiveSkillId::LuanJi) && p.hand.size() >= 2) {
        bool renegadeRound1 = (p.role == Role::Renegade && turnCount_ <= numPlayers());
        float net = 0.0f;
        for (int s = 0; s < numPlayers(); ++s) {
            if (s == seat || !players_[s].alive) continue;
            const Player& ps = players_[s];
            if (ps.armor && ps.armor->kind == CardKind::VineArmor) continue;
            float weight = (ps.hp <= 1) ? 2.6f : (ps.hand.size() <= 1 ? 1.4f : 1.0f);
            float sh = smartHostility(*this, seat, s);
            if (isFriendlyGuess(seat, s) || sh < 0.0f) {
                net -= weight * (s == lordSeat_ && ps.hp <= 2 ? 2.5f : 1.4f);
            } else {
                net += weight * (sh > 0.0f ? 1.1f : 0.25f);
            }
        }
        if (!renegadeRound1 && net > 0.8f) {
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                if (aiCardKeepValue(*this, seat, p.hand[i]) >= 66) continue;
                for (int j = i + 1; j < static_cast<int>(p.hand.size()); ++j) {
                    if (p.hand[i].suit == p.hand[j].suit && aiCardKeepValue(*this, seat, p.hand[j]) < 66) {
                        if (activateSkillInternal(seat, ActiveSkillId::LuanJi, {i, j})) return;
                    }
                }
            }
        }
    }

    // 4k) Spear [SpearSlash]: spend 2 low-keep cards as Slash on a priority target
    if (canUseSkill(seat, ActiveSkillId::SpearSlash) && p.hand.size() >= 2) {
        auto pairIdxs = pickLowestKeepIndices(*this, seat, 2, -1, 58);
        if (pairIdxs.size() == 2) {
            Card vc{0, CardKind::Slash, Suit::Spade, 1};
            int tgt = aiPickBestTarget(*this, seat, vc);
            if (tgt >= 0 && (players_[tgt].hp <= 2 || static_cast<int>(p.hand.size()) > p.hp)) {
                if (activateSkillInternal(seat, ActiveSkillId::SpearSlash, pairIdxs, tgt)) return;
            }
        }
    }

    // 4l) YuJi [GuHuo]: convert low-keep Heart into ExNihilo (draw 2) or Slash
    if (canUseSkill(seat, ActiveSkillId::GuHuo)) {
        int bestIdx = -1, bestKv = 72;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].suit == Suit::Heart && p.hand[i].kind != CardKind::Peach && p.hand[i].kind != CardKind::ExNihilo) {
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (kv < bestKv) { bestKv = kv; bestIdx = i; }
            }
        }
        if (bestIdx >= 0 && activateSkillInternal(seat, ActiveSkillId::GuHuo, {bestIdx}, -1)) return;
    }

    // 4m) YanLiangWenChou [ShuangXiong]: convert opposite-color low-keep card into Duel
    if (canUseSkill(seat, ActiveSkillId::ShuangXiong)) {
        int bestIdx = -1, bestKv = 68;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            bool matchColor = p.shuangxiongRed ? p.hand[i].isBlack() : p.hand[i].isRed();
            if (matchColor && p.hand[i].kind != CardKind::Peach && p.hand[i].kind != CardKind::Nullification) {
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (kv < bestKv) { bestKv = kv; bestIdx = i; }
            }
        }
        if (bestIdx >= 0) {
            Card vc = p.hand[bestIdx];
            vc.kind = CardKind::Duel;
            int tgt = aiPickBestTarget(*this, seat, vc);
            if (tgt >= 0 && activateSkillInternal(seat, ActiveSkillId::ShuangXiong, {bestIdx}, tgt)) return;
        }
    }

    // 4n) ZhangZhaoZhangHong [ZhiJian]: equip an ally with an empty slot & draw 1
    if (canUseSkill(seat, ActiveSkillId::ZhiJian)) {
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            CardCat cat = p.hand[i].category();
            if (cat < CardCat::Weapon) continue;
            for (int s = 0; s < numPlayers(); ++s) {
                if (s == seat || !players_[s].alive || !isFriendlyGuess(seat, s)) continue;
                bool emptySlot = (cat == CardCat::Weapon && !players_[s].weapon) ||
                                 (cat == CardCat::Armor && !players_[s].armor) ||
                                 (cat == CardCat::HorseMinus && !players_[s].horseMinus) ||
                                 (cat == CardCat::HorsePlus && !players_[s].horsePlus);
                if (emptySlot && activateSkillInternal(seat, ActiveSkillId::ZhiJian, {i}, s)) return;
            }
        }
    }

    // 4o) LiuShan [FangQuan]: if a strong ally exists and we have a spare card, grant extra turn!
    if (canUseSkill(seat, ActiveSkillId::FangQuan) && !p.hand.empty()) {
        int bestAlly = -1;
        float bestAllyScore = 0.0f;
        for (int s = 0; s < numPlayers(); ++s) {
            if (s == seat || !players_[s].alive || !isFriendlyGuess(seat, s)) continue;
            float sc = static_cast<float>(players_[s].hp) + static_cast<float>(players_[s].hand.size()) * 0.6f;
            if (players_[s].flipped) sc -= 3.0f;
            if (sc > bestAllyScore) { bestAllyScore = sc; bestAlly = s; }
        }
        if (bestAlly >= 0 && bestAllyScore >= 3.0f) {
            int worst = 0, worstKv = aiCardKeepValue(*this, seat, p.hand[0]);
            for (int i = 1; i < static_cast<int>(p.hand.size()); ++i) {
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (kv < worstKv) { worstKv = kv; worst = i; }
            }
            if (worstKv < 75 && activateSkillInternal(seat, ActiveSkillId::FangQuan, {worst}, bestAlly)) return;
        }
    }

    // End play phase
    enterDiscardPhase();
}

void GameEngine::aiDiscard(int seat) {
    Player& p = players_[seat];
    int limit = std::max(0, p.hp);
    turnDiscards_.clear();
    std::string listZh, listEn;
    while (static_cast<int>(p.hand.size()) > limit) {
        int worst = 0;
        int worstVal = aiCardKeepValue(*this, seat, p.hand[0]);
        for (int i = 1; i < static_cast<int>(p.hand.size()); ++i) {
            int v = aiCardKeepValue(*this, seat, p.hand[i]);
            if (v < worstVal) { worstVal = v; worst = i; }
        }
        Card dc = removeHandCard(seat, worst);
        discardCard(dc);
        turnDiscards_.push_back(dc);
        if (!listZh.empty()) { listZh += "、"; listEn += ", "; }
        listZh += formatCardShort(dc, Lang::ZH);
        listEn += formatCardShort(dc, Lang::EN);
    }
    if (!turnDiscards_.empty()) {
        addLog(actorZh(seat) + " 弃置" + std::to_string(turnDiscards_.size()) + "张牌：" + listZh,
               actorEn(seat) + " discards " + std::to_string(turnDiscards_.size()) + ": " + listEn, seat);
    }
    triggerGuZheng(seat);
}

int GameEngine::aiChooseResponseCard(int seat, PromptKind kind, int sourceSeat, CardKind triggerCard) {
    const Player& p = players_[seat];

    if (kind == PromptKind::RespondPeach) {
        // Only save self or friendly ally (Renegade saves Lord while Rebels remain!)
        if (sourceSeat != seat && !isFriendlyGuess(seat, sourceSeat)) return -1;
        // Self-save: prefer Wine (or DongZhuo low-keep Spade via 酒池) before Peach!
        if (sourceSeat == seat) {
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                if (p.hand[i].kind == CardKind::Wine && canPlayCardAsResponse(seat, i, kind)) return i;
            }
            if (p.hasGeneral(GeneralId::DongZhuo)) {
                int bestSpade = -1, bestSpKv = 85;
                for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                    if (effectiveSuit(seat, p.hand[i]) == Suit::Spade && canPlayCardAsResponse(seat, i, kind)) {
                        int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                        if (kv < bestSpKv) { bestSpKv = kv; bestSpade = i; }
                    }
                }
                if (bestSpade >= 0) return bestSpade;
            }
        }
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (p.hand[i].kind == CardKind::Peach && canPlayCardAsResponse(seat, i, kind)) return i;
        }
        // Fallback conversion (e.g. HuaTuo 急救 red card — hand or equip!)
        int bestIdx = -1, bestKv = 999;
        for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
            if (canPlayCardAsResponse(seat, i, kind)) {
                int kv = aiCardKeepValue(*this, seat, p.hand[i]);
                if (kv < bestKv) { bestKv = kv; bestIdx = i; }
            }
        }
        if (bestIdx < 0) {
            static constexpr int kEqs[4] = {kEquipIdxHorseMinus, kEquipIdxWeapon, kEquipIdxHorsePlus, kEquipIdxArmor};
            for (int eqIdx : kEqs) {
                if (canPlayCardAsResponse(seat, eqIdx, kind)) return eqIdx;
            }
        }
        return bestIdx;
    }

    // Don't waste 1 Dodge or 1 Slash against Lu Bu's 2-card requirement when we cannot meet it!
    if (!resStack_.empty()) {
        const PendingResolution& top = resStack_.back();
        int req = 1;
        if (kind == PromptKind::RespondDodge && top.type == PendingResolution::Type::SlashTarget) req = top.dodgesNeeded;
        else if (kind == PromptKind::RespondSlash && top.type == PendingResolution::Type::DuelStep) req = top.duelSlashesNeed;
        if (req > 1) {
            int avail = 0;
            for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                if (canPlayCardAsResponse(seat, i, kind)) ++avail;
            }
            if (avail < req) return -1;
        }
    }

    // SmartAI Masochist ("卖血") sell-blood check:
    // Check actual pending damage (wineActive is already cleared before SlashTarget resolves!)
    bool heavyHit = (!resStack_.empty() && resStack_.back().type == PendingResolution::Type::SlashTarget &&
                     resStack_.back().damage >= 2);
    if (!heavyHit && p.hp >= 3) {
        if (p.hasGeneral(GeneralId::CaoCao) &&
            ((kind == PromptKind::RespondDodge && triggerCard == CardKind::ArcheryAttack) ||
             (kind == PromptKind::RespondSlash && triggerCard == CardKind::SavageAssault))) {
            return -1; // Take 1 damage to steal the AOE via 奸雄!
        }
        if (kind == PromptKind::RespondDodge && triggerCard == CardKind::Slash && countDodgesInHand(p) <= 1 &&
            (p.hasGeneral(GeneralId::GuoJia) || p.hasGeneral(GeneralId::XunYu) ||
             p.hasGeneral(GeneralId::XiahouDun) || p.hasGeneral(GeneralId::SimaYi) ||
             p.hasGeneral(GeneralId::CaoPi))) {
            return -1; // Conserve last Dodge & trigger sell-blood skill!
        }
    }

    // Pick the lowest-keep valid response card (e.g. normal Slash before FireSlash, junk red before Peach)
    int bestExact = -1, bestExactKv = 999;
    int bestConv = -1, bestConvKv = 999;
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (!canPlayCardAsResponse(seat, i, kind)) continue;
        int kv = aiCardKeepValue(*this, seat, p.hand[i]);
        bool exact = (kind == PromptKind::RespondDodge && p.hand[i].kind == CardKind::Dodge) ||
                     (kind == PromptKind::RespondSlash && p.hand[i].isSlash());
        if (exact) {
            if (kv < bestExactKv) { bestExactKv = kv; bestExact = i; }
        } else {
            if (kv < bestConvKv) { bestConvKv = kv; bestConv = i; }
        }
    }
    if (bestExact < 0 && bestConv < 0 && kind == PromptKind::RespondSlash) {
        static constexpr int kEqs[4] = {kEquipIdxHorseMinus, kEquipIdxWeapon, kEquipIdxHorsePlus, kEquipIdxArmor};
        for (int eqIdx : kEqs) {
            if (canPlayCardAsResponse(seat, eqIdx, kind)) return eqIdx;
        }
    }
    return (bestExact >= 0) ? bestExact : bestConv;
}

bool GameEngine::aiWantsNullify(int seat, int targetSeat, CardKind trick, int sourceSeat) {
    bool friendlyTarget = isFriendlyGuess(seat, targetSeat);
    const Player& tgt = players_[targetSeat];

    if (trick == CardKind::Indulgence) {
        // Don't burn Nullification on a healthy ally with 0-1 cards!
        return friendlyTarget && (tgt.hand.size() >= 2 || tgt.hp <= 2 || targetSeat == lordSeat_);
    }
    if (trick == CardKind::SupplyShortage) {
        return friendlyTarget;
    }
    if (trick == CardKind::Lightning) {
        if (!friendlyTarget) return false;
        const DeckStats ds = aiComputeDeckStats(*this, seat);
        return (tgt.hp <= 3 || ds.probLightningHit() >= 0.12f);
    }
    if (trick == CardKind::Duel || trick == CardKind::FireAttack) {
        return friendlyTarget && (tgt.hp <= 2 || tgt.hand.size() <= 2 || targetSeat == lordSeat_);
    }
    if (trick == CardKind::ExNihilo || trick == CardKind::AmazingGrace) {
        return !friendlyTarget && (smartHostility(*this, seat, targetSeat) >= 2.5f ||
                                   tgt.hasGeneral(GeneralId::HuangYueying));
    }
    if (trick == CardKind::PeachGarden) {
        // Nullify enemy healing when they are critically wounded!
        return !friendlyTarget && tgt.hp <= 2 && smartHostility(*this, seat, targetSeat) >= 3.0f;
    }
    if (trick == CardKind::Collateral) {
        // Protect ally's Crossbow or key weapon from being stolen!
        return friendlyTarget && tgt.weapon.has_value() &&
               (tgt.weapon->kind == CardKind::Crossbow || tgt.weapon->kind == CardKind::Qinggang || targetSeat == lordSeat_);
    }
    if (trick == CardKind::IronChain) {
        // Protect ally from being chained when another ally is already chained or ally wears VineArmor
        return friendlyTarget && !tgt.chained &&
               ((tgt.armor && tgt.armor->kind == CardKind::VineArmor) || tgt.hp <= 2);
    }
    if (trick == CardKind::Snatch || trick == CardKind::Dismantle) {
        // Don't nullify an ally rescuing another ally's judgeZone!
        if (sourceSeat >= 0 && isFriendlyGuess(seat, sourceSeat) && friendlyTarget && !tgt.judgeZone.empty()) {
            return false;
        }
        return friendlyTarget && (tgt.armor.has_value() || tgt.horsePlus.has_value() || tgt.hp <= 2);
    }
    if (trick == CardKind::SavageAssault || trick == CardKind::ArcheryAttack) {
        return friendlyTarget && (tgt.hp <= 1 || (tgt.hp == 2 && tgt.hand.empty()));
    }
    return false;
}

int GameEngine::aiPickGraceCard(int seat) {
    if (gracePool_.empty()) return -1;
    // Check if next alive player in turn order is an enemy to deny top-tier cards!
    int nextAlive = -1;
    for (int off = 1; off < numPlayers(); ++off) {
        int s = (seat + off) % numPlayers();
        if (players_[s].alive) { nextAlive = s; break; }
    }
    bool nextIsEnemy = (nextAlive >= 0 && !isFriendlyGuess(seat, nextAlive));
    bool nextWounded = (nextAlive >= 0 && (players_[nextAlive].hp < players_[nextAlive].maxHp || players_[nextAlive].hp <= 2));

    int best = 0;
    int bestV = -999;
    for (int i = 0; i < static_cast<int>(gracePool_.size()); ++i) {
        int v = aiCardKeepValue(*this, seat, gracePool_[i]);
        if (nextIsEnemy) {
            CardKind k = gracePool_[i].kind;
            if ((k == CardKind::Peach && nextWounded) || k == CardKind::ExNihilo ||
                k == CardKind::Crossbow || k == CardKind::Indulgence || k == CardKind::Nullification) {
                v += 12;
            } else if (k == CardKind::Snatch || k == CardKind::SavageAssault || k == CardKind::ArcheryAttack) {
                v += 8;
            }
        }
        if (v > bestV) { bestV = v; best = i; }
    }
    return best;
}

bool GameEngine::aiWantsCounterNullify(int seat, int targetSeat, CardKind trick, int sourceSeat) {
    bool friendlyTarget = isFriendlyGuess(seat, targetSeat);
    const Player& tgt = players_[targetSeat];

    // Counter-nullify when an enemy tried to nullify a high-impact trick we WANT to resolve!
    if (trick == CardKind::Indulgence || trick == CardKind::SupplyShortage || trick == CardKind::Lightning) {
        return !friendlyTarget && smartHostility(*this, seat, targetSeat) >= 2.5f;
    }
    if (trick == CardKind::ExNihilo) {
        return friendlyTarget;
    }
    if (trick == CardKind::Duel || trick == CardKind::FireAttack) {
        return !friendlyTarget && (tgt.hp <= 2 || smartHostility(*this, seat, targetSeat) >= 4.0f);
    }
    if (trick == CardKind::PeachGarden || trick == CardKind::AmazingGrace) {
        return friendlyTarget && (trick == CardKind::AmazingGrace ? (tgt.hand.size() <= 2) : (tgt.hp <= 2));
    }
    if (trick == CardKind::SavageAssault || trick == CardKind::ArcheryAttack) {
        return !friendlyTarget && (tgt.hp <= 1 || (tgt.hp <= 2 && tgt.hand.size() <= 1));
    }
    if (trick == CardKind::IronChain) {
        return !friendlyTarget && !tgt.chained && smartHostility(*this, seat, targetSeat) >= 3.0f;
    }
    if (trick == CardKind::Collateral) {
        return !friendlyTarget && tgt.weapon.has_value() && tgt.weapon->kind == CardKind::Crossbow;
    }
    if (trick == CardKind::Snatch || trick == CardKind::Dismantle) {
        if (sourceSeat >= 0 && isFriendlyGuess(seat, sourceSeat) && friendlyTarget && !tgt.judgeZone.empty()) {
            return true; // Protect ally's rescue dismantle/snatch!
        }
        return !friendlyTarget && (tgt.armor.has_value() || tgt.horsePlus.has_value());
    }
    return false;
}

int GameEngine::aiChooseRetrialCard(int retrialSeat, int judgedSeat, JudgeReason reason, const Card& currentJudge) {
    const Player& p = players_[retrialSeat];
    if (!p.alive) return -1;
    bool isSima = p.hasGeneral(GeneralId::SimaYi);
    bool isJiao = p.hasGeneral(GeneralId::ZhangJiao);
    if (!isSima && !isJiao) return -1;
    if (p.hand.empty() && (!isJiao || p.totalEquips() == 0)) return -1;

    // Evaluate whether a given judgment card `c` is GOOD for `judgedSeat` (respecting XiaoQiao 红颜)
    auto isGoodForJudged = [&](const Card& c) -> bool {
        Suit es = effectiveSuit(judgedSeat, c);
        bool eRed = effectiveIsRed(judgedSeat, c);
        bool eBlk = !eRed;
        switch (reason) {
            case JudgeReason::Lightning:      return !(es == Suit::Spade && c.rank >= 2 && c.rank <= 9);
            case JudgeReason::Indulgence:     return es == Suit::Heart;
            case JudgeReason::SupplyShortage: return es == Suit::Club;
            case JudgeReason::EightDiagrams:  return eRed;
            case JudgeReason::IronCav:        return eRed;
            case JudgeReason::Unyielding:     return es != Suit::Heart;
            case JudgeReason::Goddess:        return eBlk;
            case JudgeReason::Thunder:        return es != Suit::Spade; // Spade deals 2 dmg to judgedSeat (BAD for judgedSeat!)
            case JudgeReason::Garrison:       return es != Suit::Heart;
            case JudgeReason::ShuangXiong: {
                // Opposite-color cards become Duel; prefer judging the color judgedSeat has FEWER of
                const Player& jp = players_[judgedSeat];
                int reds = 0, blacks = 0;
                for (const auto& hc : jp.hand) { if (effectiveIsRed(judgedSeat, hc)) reds++; else blacks++; }
                return (reds >= blacks) ? eBlk : eRed;
            }
            case JudgeReason::BeiGe:          return eRed; // Heart heals, Diamond draws 2; Black hurts attacker
            case JudgeReason::BaoNue:         return es == Suit::Spade;
        }
        return true;
    };

    bool wantsGood = isFriendlyGuess(retrialSeat, judgedSeat);
    bool currentlyGood = isGoodForJudged(currentJudge);
    if (wantsGood == currentlyGood) return -1; // Outcome is already what we want!

    // Max keep-value we are willing to spend for this judgment
    int maxSpend = 78;
    switch (reason) {
        case JudgeReason::Lightning:      maxSpend = 115; break; // 3 thunder dmg is huge!
        case JudgeReason::Thunder:        maxSpend = 95;  break;
        case JudgeReason::Indulgence:     maxSpend = (players_[judgedSeat].hand.size() >= 3 ? 88 : 74); break;
        case JudgeReason::SupplyShortage: maxSpend = 78;  break;
        case JudgeReason::Goddess:        maxSpend = 62;  break;
        case JudgeReason::Garrison:       maxSpend = 64;  break;
        default:                          maxSpend = 78;  break;
    }

    // ZhangJiao swaps the judgment card into his hand, so high-value currentJudge offsets the cost!
    int jGain = isJiao ? (aiCardKeepValue(*this, retrialSeat, currentJudge) / 2) : 0;

    int bestIdx = -1;
    int bestKv = 999;
    for (int k = 0; k < static_cast<int>(p.hand.size()); ++k) {
        const Card& hc = p.hand[k];
        if (isJiao && !effectiveIsBlack(retrialSeat, hc)) continue;
        if (isGoodForJudged(hc) != wantsGood) continue;
        int kv = aiCardKeepValue(*this, retrialSeat, hc);
        if (kv <= maxSpend + jGain && kv < bestKv) {
            bestKv = kv;
            bestIdx = k;
        }
    }
    if (isJiao) {
        static constexpr int kEqs[4] = {kEquipIdxWeapon, kEquipIdxArmor, kEquipIdxHorseMinus, kEquipIdxHorsePlus};
        for (int eqIdx : kEqs) {
            const Card* ec = cardAtIndex(retrialSeat, eqIdx);
            if (!ec || !effectiveIsBlack(retrialSeat, *ec)) continue;
            if (isGoodForJudged(*ec) != wantsGood) continue;
            int kv = aiCardKeepValue(*this, retrialSeat, *ec) + 12;
            if (kv <= maxSpend + jGain && kv < bestKv) {
                bestKv = kv;
                bestIdx = eqIdx;
            }
        }
    }
    return bestIdx;
}

void GameEngine::aiRunGuanXing(int seat) {
    Player& p = players_[seat];
    int k = std::min(5, aliveCount());
    if (k <= 0) return;

    std::vector<Card> peek;
    peek.reserve(k);
    for (int i = 0; i < k; ++i) peek.push_back(drawOneCard());

    std::vector<bool> used(peek.size(), false);
    std::vector<Card> topOrder;
    std::vector<Card> bottomOrder;

    auto pickMatching = [&](auto pred, bool wantHighestKeep) -> int {
        int best = -1;
        int bestVal = wantHighestKeep ? -999 : 999;
        for (int i = 0; i < static_cast<int>(peek.size()); ++i) {
            if (used[i] || !pred(peek[i])) continue;
            int v = aiCardKeepValue(*this, seat, peek[i]);
            if (wantHighestKeep ? (v > bestVal) : (v < bestVal)) { bestVal = v; best = i; }
        }
        if (best >= 0) used[best] = true;
        return best;
    };

    // 1) Satisfy our own judgeZone (LIFO order!) first — keeping 1:1 slot alignment!
    bool selfSkipDraw = false;
    if (!p.judgeZone.empty()) {
        std::vector<int> selfSlots(p.judgeZone.size(), -1);
        for (int s = 0; s < static_cast<int>(p.judgeZone.size()); ++s) {
            CardKind jk = p.judgeZone[p.judgeZone.size() - 1 - s].kind;
            int idx = -1;
            if (jk == CardKind::Lightning) {
                idx = pickMatching([](const Card& c) { return !(c.suit == Suit::Spade && c.rank >= 2 && c.rank <= 9); }, false);
            } else if (jk == CardKind::Indulgence) {
                idx = pickMatching([](const Card& c) { return c.suit == Suit::Heart; }, false);
            } else if (jk == CardKind::SupplyShortage) {
                idx = pickMatching([](const Card& c) { return c.suit == Suit::Club; }, false);
                if (idx < 0) selfSkipDraw = true;
            }
            selfSlots[s] = idx;
        }
        // Fill any unsatisfied judge slot with the lowest-keep junk card so we never burn our best draw!
        for (int s = 0; s < static_cast<int>(selfSlots.size()); ++s) {
            if (selfSlots[s] < 0) {
                selfSlots[s] = pickMatching([](const Card&) { return true; }, false);
            }
            if (selfSlots[s] >= 0) topOrder.push_back(peek[selfSlots[s]]);
        }
    }

    // 2) Stack our own 2 Draw Phase cards (highest keep value for us!)
    if (!selfSkipDraw) {
        for (int d = 0; d < 2; ++d) {
            int idx = pickMatching([](const Card&) { return true; }, true);
            if (idx >= 0) topOrder.push_back(peek[idx]);
        }
    }

    // 3) Check next alive seat's judgeZone & alliance (1:1 slot alignment!)
    int nextAlive = -1;
    for (int off = 1; off < numPlayers(); ++off) {
        int s = (seat + off) % numPlayers();
        if (players_[s].alive) { nextAlive = s; break; }
    }
    if (nextAlive >= 0) {
        bool nextFriendly = isFriendlyGuess(seat, nextAlive);
        const Player& np = players_[nextAlive];
        if (!np.judgeZone.empty()) {
            std::vector<int> nextSlots(np.judgeZone.size(), -1);
            for (int s = 0; s < static_cast<int>(np.judgeZone.size()); ++s) {
                CardKind jk = np.judgeZone[np.judgeZone.size() - 1 - s].kind;
                int idx = -1;
                if (jk == CardKind::Lightning) {
                    idx = pickMatching([&](const Card& c) {
                        bool hit = (c.suit == Suit::Spade && c.rank >= 2 && c.rank <= 9);
                        return nextFriendly ? !hit : hit;
                    }, false);
                } else if (jk == CardKind::Indulgence) {
                    idx = pickMatching([&](const Card& c) {
                        return nextFriendly ? (c.suit == Suit::Heart) : (c.suit != Suit::Heart);
                    }, false);
                } else if (jk == CardKind::SupplyShortage) {
                    idx = pickMatching([&](const Card& c) {
                        return nextFriendly ? (c.suit == Suit::Club) : (c.suit != Suit::Club);
                    }, false);
                }
                nextSlots[s] = idx;
            }
            for (int s = 0; s < static_cast<int>(nextSlots.size()); ++s) {
                if (nextSlots[s] < 0) {
                    nextSlots[s] = pickMatching([](const Card&) { return true; }, false);
                }
                if (nextSlots[s] >= 0) topOrder.push_back(peek[nextSlots[s]]);
            }
        }

        // 4) Remaining cards: feed good cards to ally, bury good cards & leave junk for enemy!
        for (int i = 0; i < static_cast<int>(peek.size()); ++i) {
            if (used[i]) continue;
            used[i] = true;
            int val = aiEvaluateAllyCardValue(*this, nextAlive, peek[i]);
            if (nextFriendly) {
                if (val >= 60) topOrder.push_back(peek[i]);
                else bottomOrder.push_back(peek[i]);
            } else {
                if (val <= 48) topOrder.push_back(peek[i]);
                else bottomOrder.push_back(peek[i]);
            }
        }
    } else {
        for (int i = 0; i < static_cast<int>(peek.size()); ++i) {
            if (!used[i]) bottomOrder.push_back(peek[i]);
        }
    }

    // Conservation check: put bottomOrder at drawPile_.begin(), topOrder reversed at drawPile_.back()
    if (!bottomOrder.empty()) {
        drawPile_.insert(drawPile_.begin(), bottomOrder.begin(), bottomOrder.end());
    }
    for (int i = static_cast<int>(topOrder.size()) - 1; i >= 0; --i) {
        drawPile_.push_back(topOrder[i]);
    }
    addLog(std::string(generalDef(p.general).nameZh) + "发动【观星】调整牌堆顶" + std::to_string(topOrder.size()) + "张、底" + std::to_string(bottomOrder.size()) + "张",
           std::string(generalDef(p.general).nameEn) + " [Stargaze]: " + std::to_string(topOrder.size()) + " top, " + std::to_string(bottomOrder.size()) + " bottom",
           seat);
}

int GameEngine::aiPickSunJianTarget(int seat, int lost, bool& outDrawMode) {
    outDrawMode = true;
    int bestSeat = -1;
    float bestScore = 0.0f;

    // Mode A (draw `lost`, drop 1): help friendly ally
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == seat || !players_[i].alive || !isFriendlyGuess(seat, i)) continue;
        float sc = static_cast<float>(lost - 1) * 2.5f +
                   (i == lordSeat_ ? 2.5f : 0.0f) +
                   std::max(0.0f, 3.0f - static_cast<float>(players_[i].hand.size()));
        if (sc > bestScore) { bestScore = sc; bestSeat = i; outDrawMode = true; }
    }

    // Mode B (draw 1, drop `lost`): cripple high-hand enemy when lost >= 2!
    if (lost >= 2) {
        for (int i = 0; i < numPlayers(); ++i) {
            if (i == seat || !players_[i].alive) continue;
            float h = smartHostility(*this, seat, i);
            if (h <= 0.0f) continue;
            int actualDrop = std::min(lost, static_cast<int>(players_[i].hand.size()) + 1);
            float sc = static_cast<float>(actualDrop - 1) * 2.8f + h * 0.5f +
                       (players_[i].hp <= 2 ? 2.0f : 0.0f);
            if (sc > bestScore) { bestScore = sc; bestSeat = i; outDrawMode = false; }
        }
    }
    return bestSeat;
}

GeneralId GameEngine::aiPickZuoCiMask(int seat) {
    const Player& p = players_[seat];
    if (p.zuociPool.empty()) return p.zuociMask;
    GeneralId best = p.zuociPool[0];
    float bestScore = -1e9f;
    int slashes = countSlashesInHand(p);
    int blacks = 0;
    for (const auto& c : p.hand) if (c.isBlack()) ++blacks;
    for (GeneralId g : p.zuociPool) {
        float sc = 1.0f;
        if (g == GeneralId::GuoJia || g == GeneralId::XunYu || g == GeneralId::CaoPi) sc += (p.hp <= 2 ? 6.0f : 3.0f);
        else if (g == GeneralId::ZhaoYun) sc += (p.hp <= 2 && slashes >= 2 ? 6.5f : 2.5f);
        else if (g == GeneralId::ZhangFei) sc += (slashes >= 3 ? 6.5f : 1.5f);
        else if (g == GeneralId::GanNing) sc += (blacks >= 3 ? 5.5f : 2.0f);
        else if (g == GeneralId::SunQuan) sc += (p.hand.size() >= 4 ? 5.5f : 3.0f);
        else if (g == GeneralId::ZhouYu || g == GeneralId::DiaoChan || g == GeneralId::ZhangLiao) sc += 4.5f;
        else if (g == GeneralId::HuaTuo || g == GeneralId::ZhenJi || g == GeneralId::HuangYueying) sc += 4.0f;
        if (sc > bestScore) { bestScore = sc; best = g; }
    }
    return best;
}

std::vector<int> GameEngine::aiPickZhangLiaoTargets(int seat) {
    std::vector<std::pair<float, int>> foes;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == seat || !players_[i].alive || players_[i].hand.empty()) continue;
        float h = smartHostility(*this, seat, i);
        if (h <= 0.0f) continue;
        float sc = h + (players_[i].hand.size() <= 2 ? 3.5f : 0.0f) +
                   (players_[i].hp <= 2 ? 2.0f : 0.0f) +
                   (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.size() == 1 ? -6.0f : 0.0f);
        foes.push_back({sc, i});
    }
    std::sort(foes.begin(), foes.end(), [](const auto& a, const auto& b) { return a.first > b.first; });
    std::vector<int> out;
    if (foes.size() >= 2) {
        out.push_back(foes[0].second);
        out.push_back(foes[1].second);
    } else if (foes.size() == 1 && foes[0].first >= 6.0f) {
        out.push_back(foes[0].second);
    }
    return out;
}

int GameEngine::aiPickHaoShiAlly(int seat) {
    // Authentic rule: must choose a player with the MINIMUM hand count (excluding self).
    // SmartAI tie-breaker: among minimum-hand players, pick the friendliest ally!
    int minHand = 999;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i != seat && players_[i].alive) {
            minHand = std::min(minHand, static_cast<int>(players_[i].hand.size()));
        }
    }
    int best = -1;
    float bestScore = -999.0f;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i != seat && players_[i].alive && static_cast<int>(players_[i].hand.size()) == minHand) {
            float sc = isFriendlyGuess(seat, i) ? (10.0f + (i == lordSeat_ ? 3.0f : 0.0f))
                                                : -smartHostility(*this, seat, i);
            if (sc > bestScore) { bestScore = sc; best = i; }
        }
    }
    return best;
}

std::vector<int> GameEngine::aiPickHaoShiCards(int seat, int allySeat, int giveN) {
    const Player& p = players_[seat];
    bool friendly = isFriendlyGuess(seat, allySeat);
    std::vector<std::pair<int, int>> scored;
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        int selfKv = aiCardKeepValue(*this, seat, p.hand[i]);
        int allyVal = aiEvaluateAllyCardValue(*this, allySeat, p.hand[i]);
        int score = friendly ? (allyVal - selfKv / 2) : (-allyVal - selfKv);
        scored.push_back({score, i});
    }
    std::sort(scored.begin(), scored.end(), [](const auto& a, const auto& b) { return a.first > b.first; });
    std::vector<int> out;
    for (int k = 0; k < giveN && k < static_cast<int>(scored.size()); ++k) {
        out.push_back(scored[k].second);
    }
    std::sort(out.begin(), out.end(), std::greater<int>());
    return out;
}

int GameEngine::aiPickStealZone(int actorSeat, int targetSeat, bool steal, bool allowJudge) {
    // Zone IDs: 0=judgeZone, 1=armor, 2=horsePlus, 3=weapon, 4=hand, 5=horseMinus
    const Player& act = players_[actorSeat];
    const Player& tgt = players_[targetSeat];

    if (allowJudge && isFriendlyGuess(actorSeat, targetSeat) && !tgt.judgeZone.empty()) {
        return 0; // Always rescue ally's delay trick first!
    }

    int bestZone = -1;
    float bestScore = -999.0f;

    if (tgt.armor.has_value()) {
        float sc = 6.5f;
        if (tgt.armor->kind == CardKind::EightDiagrams || tgt.armor->kind == CardKind::RenwangShield) sc = 9.0f;
        else if (tgt.armor->kind == CardKind::VineArmor) sc = hasFireCapability(act) ? 1.5f : 7.5f;
        else if (tgt.armor->kind == CardKind::SilverLion) sc = (tgt.hp < tgt.maxHp) ? -6.0f : 5.5f;
        if (steal && !act.armor) sc += 2.0f;
        if (sc > bestScore) { bestScore = sc; bestZone = 1; }
    }
    if (tgt.horsePlus.has_value()) {
        float sc = 7.2f + (distance(actorSeat, targetSeat) > attackRange(actorSeat) ? 3.0f : 0.0f);
        if (steal && !act.horsePlus) sc += 2.0f;
        if (sc > bestScore) { bestScore = sc; bestZone = 2; }
    }
    if (tgt.weapon.has_value()) {
        float sc = (tgt.weapon->kind == CardKind::Crossbow && tgt.hand.size() >= 2) ? 9.5f : 5.5f;
        if (steal && !act.weapon) sc += 1.5f;
        if (sc > bestScore) { bestScore = sc; bestZone = 3; }
    }
    if (!tgt.hand.empty()) {
        float sc = (tgt.hand.size() <= 2) ? 6.8f : 4.8f;
        if (tgt.hasGeneral(GeneralId::ZhugeLiang) && tgt.hand.size() == 1) sc -= 5.0f;
        if (sc > bestScore) { bestScore = sc; bestZone = 4; }
    }
    if (tgt.horseMinus.has_value()) {
        float sc = 3.5f + (steal && !act.horseMinus ? 2.0f : 0.0f);
        if (sc > bestScore) { bestScore = sc; bestZone = 5; }
    }
    if (allowJudge && !tgt.judgeZone.empty()) {
        float sc = -3.0f; // Don't help enemy by removing their delay trick unless nothing else exists
        if (sc > bestScore) { bestScore = sc; bestZone = 0; }
    }
    return bestZone;
}

int GameEngine::aiPickTianXiangCard(int seat) {
    const Player& p = players_[seat];
    int bestIdx = -1, bestKv = 999;
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (p.hand[i].suit == Suit::Heart || p.hand[i].suit == Suit::Spade) {
            int kv = aiCardKeepValue(*this, seat, p.hand[i]);
            if (kv < bestKv) { bestKv = kv; bestIdx = i; }
        }
    }
    return bestIdx;
}

int GameEngine::aiPickTianXiangTarget(int seat, int /*fromSeat*/, int amount) {
    int best = -1;
    float bestScore = -999.0f;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == seat || !players_[i].alive) continue;
        const Player& pt = players_[i];
        float h = smartHostility(*this, seat, i);
        if (h > 0.0f) {
            float sc = h + (pt.hp <= amount ? 12.0f : 0.0f) - (isMasochistGeneral(pt) && pt.hp > amount ? 3.5f : 0.0f);
            if (sc > bestScore) { bestScore = sc; best = i; }
        } else if (isFriendlyGuess(seat, i) && isMasochistGeneral(pt) && pt.hp >= amount + 2) {
            // Safe fallback: let masochist ally take 1 dmg and draw extra cards!
            float sc = 1.5f;
            if (sc > bestScore) { bestScore = sc; best = i; }
        }
    }
    return best;
}

bool GameEngine::aiShouldDiscardForGangLie(int victimSeat, std::vector<int>& outIndices) {
    outIndices.clear();
    const Player& p = players_[victimSeat];
    if (p.hand.size() < 2) return false;
    auto drop = pickLowestKeepIndices(*this, victimSeat, 2);
    if (drop.size() < 2) return false;
    int sumKv = aiCardKeepValue(*this, victimSeat, p.hand[drop[0]]) +
                aiCardKeepValue(*this, victimSeat, p.hand[drop[1]]);
    // Discard 2 if low HP, or if both cards are cheap and we're not a masochist at high HP
    bool shouldDrop = (p.hp <= 2) ||
                      (!isMasochistGeneral(p) && p.hp == 3 && sumKv < 118) ||
                      (sumKv < 92);
    if (shouldDrop) {
        outIndices = drop;
        return true;
    }
    return false;
}

int GameEngine::aiPickXunYuTarget(int seat) {
    int best = -1;
    float bestScore = 0.0f;
    for (int i = 0; i < numPlayers(); ++i) {
        if (!players_[i].alive || !isFriendlyGuess(seat, i)) continue;
        int cap = std::min(5, players_[i].maxHp);
        int deficit = std::max(0, cap - static_cast<int>(players_[i].hand.size()));
        if (deficit <= 0) continue;
        float sc = static_cast<float>(deficit) * (i == lordSeat_ ? 1.4f : 1.0f) +
                   (players_[i].hp <= 2 ? 1.5f : 0.0f);
        if (sc > bestScore) { bestScore = sc; best = i; }
    }
    return best;
}

int GameEngine::aiPickCaoPiExileTarget(int seat, int fromSeat) {
    // Priority 1: Unflip a flipped ally (huge tempo swing!)
    for (int i = 0; i < numPlayers(); ++i) {
        if (i != seat && players_[i].alive && players_[i].flipped && isFriendlyGuess(seat, i)) {
            return i;
        }
    }
    // Priority 2: Flip the highest-threat unflipped enemy!
    int best = -1;
    float bestScore = 0.0f;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == seat || !players_[i].alive || players_[i].flipped) continue;
        float h = smartHostility(*this, seat, i);
        if (h <= 0.0f) continue;
        float sc = h + static_cast<float>(players_[i].hand.size()) * 0.7f + (i == fromSeat ? 1.0f : 0.0f);
        if (sc > bestScore) { bestScore = sc; best = i; }
    }
    return best;
}

int GameEngine::aiPickFireAttackShowCard(int targetSeat, int attackerSeat) {
    const Player& tgt = players_[targetSeat];
    if (tgt.hand.empty()) return -1;
    const DeckStats ds = aiComputeDeckStats(*this, targetSeat);
    (void)attackerSeat;
    // Show the card whose suit is RAREST in the remaining unseen deck (least likely attacker holds it!)
    int bestIdx = 0;
    float lowestProb = 2.0f;
    for (int i = 0; i < static_cast<int>(tgt.hand.size()); ++i) {
        Suit s = tgt.hand[i].suit;
        if (tgt.hasGeneral(GeneralId::XiaoQiao) && s == Suit::Spade) s = Suit::Heart;
        float pr = ds.probSuit(s);
        if (pr < lowestProb) { lowestProb = pr; bestIdx = i; }
    }
    return bestIdx;
}

int GameEngine::aiPickFireAttackDiscard(int attackerSeat, int targetSeat, Suit suit) {
    const Player& att = players_[attackerSeat];
    const Player& tgt = players_[targetSeat];
    bool highValueHit = (tgt.hp <= 1) || (tgt.armor && tgt.armor->kind == CardKind::VineArmor) || tgt.chained;
    int maxSpend = highValueHit ? 110 : 84;
    int bestIdx = -1, bestKv = 999;
    for (int i = 0; i < static_cast<int>(att.hand.size()); ++i) {
        Suit s = att.hand[i].suit;
        if (att.hasGeneral(GeneralId::XiaoQiao) && s == Suit::Spade) s = Suit::Heart;
        if (s != suit) continue;
        int kv = aiCardKeepValue(*this, attackerSeat, att.hand[i]);
        if (kv <= maxSpend && kv < bestKv) { bestKv = kv; bestIdx = i; }
    }
    return bestIdx;
}

} // namespace sgs
