#include "engine.h"
#include "ai.h"
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <ctime>

namespace sgs {

const char* roleNameZh(Role r) {
    switch (r) {
        case Role::Lord:     return "主公";
        case Role::Loyalist: return "忠臣";
        case Role::Rebel:    return "反贼";
        case Role::Renegade: return "内奸";
    }
    return "?";
}

const char* roleNameEn(Role r) {
    switch (r) {
        case Role::Lord:     return "Lord";
        case Role::Loyalist: return "Loyalist";
        case Role::Rebel:    return "Rebel";
        case Role::Renegade: return "Renegade";
    }
    return "?";
}

const char* phaseNameZh(TurnPhase p) {
    switch (p) {
        case TurnPhase::Start:   return "准备阶段";
        case TurnPhase::Judge:   return "判定阶段";
        case TurnPhase::Draw:    return "摸牌阶段";
        case TurnPhase::Play:    return "出牌阶段";
        case TurnPhase::Discard: return "弃牌阶段";
        case TurnPhase::End:     return "结束阶段";
    }
    return "";
}

const char* phaseNameEn(TurnPhase p) {
    switch (p) {
        case TurnPhase::Start:   return "Start";
        case TurnPhase::Judge:   return "Judge";
        case TurnPhase::Draw:    return "Draw";
        case TurnPhase::Play:    return "Play";
        case TurnPhase::Discard: return "Discard";
        case TurnPhase::End:     return "End";
    }
    return "";
}

const char* skillButtonNameZh(ActiveSkillId::Type s) {
    switch (s) {
        case ActiveSkillId::ZhiHeng:    return "制衡";
        case ActiveSkillId::RenDe:      return "仁德";
        case ActiveSkillId::KuRou:      return "苦肉";
        case ActiveSkillId::LiJian:     return "离间";
        case ActiveSkillId::FanJian:    return "反间";
        case ActiveSkillId::QingNang:   return "青囊";
        case ActiveSkillId::JieYin:     return "结姻";
        case ActiveSkillId::QiangXi:    return "强袭";
        case ActiveSkillId::TiaoXin:    return "挑衅";
        case ActiveSkillId::DiMeng:     return "缔盟";
        case ActiveSkillId::TianYi:     return "天义";
        case ActiveSkillId::QiXi:       return "奇袭";
        case ActiveSkillId::GuoSe:      return "国色";
        case ActiveSkillId::DuanLiang:  return "断粮";
        case ActiveSkillId::HuoJi:      return "火计";
        case ActiveSkillId::LianHuan:   return "连环";
        case ActiveSkillId::LuanJi:     return "乱击";
        case ActiveSkillId::JiXi:       return "急袭";
        case ActiveSkillId::SpearSlash: return "蛇矛杀";
        case ActiveSkillId::WuSheng:    return "武圣";
        case ActiveSkillId::LongDan:    return "龙胆";
        case ActiveSkillId::JiuChi:     return "酒池";
        case ActiveSkillId::GuHuo:      return "蛊惑";
        case ActiveSkillId::ShuangXiong:return "双雄";
        case ActiveSkillId::FangQuan:   return "放权";
        case ActiveSkillId::ZhiJian:    return "直谏";
        case ActiveSkillId::QuHu:       return "驱虎";
        case ActiveSkillId::LuanWu:     return "乱武";
        default:                        return "";
    }
}

const char* skillButtonNameEn(ActiveSkillId::Type s) {
    switch (s) {
        case ActiveSkillId::ZhiHeng:    return "Balance";
        case ActiveSkillId::RenDe:      return "Benevol";
        case ActiveSkillId::KuRou:      return "SelfHarm";
        case ActiveSkillId::LiJian:     return "SowDuel";
        case ActiveSkillId::FanJian:    return "Plot";
        case ActiveSkillId::QingNang:   return "Heal";
        case ActiveSkillId::JieYin:     return "Marriage";
        case ActiveSkillId::QiangXi:    return "Raid";
        case ActiveSkillId::TiaoXin:    return "Provoke";
        case ActiveSkillId::DiMeng:     return "Swap";
        case ActiveSkillId::TianYi:     return "Clash";
        case ActiveSkillId::QiXi:       return "Ambush";
        case ActiveSkillId::GuoSe:      return "Indulg";
        case ActiveSkillId::DuanLiang:  return "Shortage";
        case ActiveSkillId::HuoJi:      return "FirePlan";
        case ActiveSkillId::LianHuan:   return "Chain";
        case ActiveSkillId::LuanJi:     return "ArrowRn";
        case ActiveSkillId::JiXi:       return "Snatch";
        case ActiveSkillId::SpearSlash: return "Spear";
        case ActiveSkillId::WuSheng:    return "WarSt";
        case ActiveSkillId::LongDan:    return "Dragon";
        case ActiveSkillId::JiuChi:     return "Wine";
        case ActiveSkillId::GuHuo:      return "Bewitch";
        case ActiveSkillId::ShuangXiong:return "TwinDuel";
        case ActiveSkillId::FangQuan:   return "Delegate";
        case ActiveSkillId::ZhiJian:    return "Equip";
        case ActiveSkillId::QuHu:       return "Tiger";
        case ActiveSkillId::LuanWu:     return "Chaos";
        default:                        return "";
    }
}

GameEngine::GameEngine() = default;

void GameEngine::addLog(const std::string& zh, const std::string& en, int actor, int target) {
    log_.push_back(ActionLogEntry{zh, en, actor, target});
    logSeq_++;
    if (log_.size() > 200) {
        log_.erase(log_.begin(), log_.begin() + (log_.size() - 200));
    }
}

std::string GameEngine::actorZh(int seat) const {
    if (seat < 0 || seat >= numPlayers()) return "";
    return generalDef(players_[seat].general).nameZh;
}

std::string GameEngine::actorEn(int seat) const {
    if (seat < 0 || seat >= numPlayers()) return "";
    return generalDef(players_[seat].general).nameEn;
}

void GameEngine::emitCardPass(int fromSeat, int toSeat, const Card& card, bool toEquip, bool isNullify) {
    if (fromSeat < 0 || fromSeat >= numPlayers()) return;
    CardPassEvent ev{};
    ev.seq = ++cardPassSeq_;
    ev.fromSeat = fromSeat;
    ev.toEquip = toEquip;
    ev.isNullify = isNullify;
    if (toEquip) {
        ev.toSeat = fromSeat;
    } else {
        ev.toSeat = (toSeat >= 0 && toSeat < numPlayers() && toSeat != fromSeat) ? toSeat : -1;
    }
    ev.card = card;
    ev.hasCard = true;
    cardPassQueue_.push_back(ev);
    if (cardPassQueue_.size() > 16) {
        cardPassQueue_.erase(cardPassQueue_.begin(), cardPassQueue_.begin() + (cardPassQueue_.size() - 16));
    }
}

void GameEngine::pushTableCard(const Card& c) {
    recentTableCards_.push_back(c);
    if (recentTableCards_.size() > 6) {
        recentTableCards_.erase(recentTableCards_.begin());
    }
}

Card GameEngine::drawOneCard() {
    if (drawPile_.empty()) {
        if (discardPile_.empty()) {
            drawPile_ = buildStandardMilitaryDeck();
        } else {
            drawPile_.swap(discardPile_);
        }
        std::shuffle(drawPile_.begin(), drawPile_.end(), rng_);
    }
    Card c = drawPile_.back();
    drawPile_.pop_back();
    return c;
}

void GameEngine::drawCards(int seat, int count) {
    if (seat < 0 || seat >= numPlayers() || !players_[seat].alive || count <= 0) return;
    for (int i = 0; i < count; ++i) {
        players_[seat].hand.push_back(drawOneCard());
    }
}

void GameEngine::discardCard(const Card& c) {
    if (c.id == 0) return; // Never push virtual cards (e.g., SpearSlash, ShenSu) into discardPile_!
    Card restored = c;
    restored.kind = restored.origKind;
    discardPile_.push_back(restored);
}

Suit GameEngine::effectiveSuit(int seat, const Card& c) const {
    if (seat >= 0 && seat < numPlayers() && players_[seat].hasGeneral(GeneralId::XiaoQiao) && c.suit == Suit::Spade) {
        return Suit::Heart;
    }
    return c.suit;
}

bool GameEngine::effectiveIsRed(int seat, const Card& c) const {
    Suit s = effectiveSuit(seat, c);
    return s == Suit::Heart || s == Suit::Diamond;
}

bool GameEngine::effectiveIsBlack(int seat, const Card& c) const {
    Suit s = effectiveSuit(seat, c);
    return s == Suit::Spade || s == Suit::Club;
}

const Card* GameEngine::cardAtIndex(int seat, int idx) const {
    if (seat < 0 || seat >= numPlayers()) return nullptr;
    const Player& p = players_[seat];
    if (idx >= 0 && idx < static_cast<int>(p.hand.size())) return &p.hand[idx];
    if (idx == kEquipIdxWeapon && p.weapon) return &*p.weapon;
    if (idx == kEquipIdxArmor && p.armor) return &*p.armor;
    if (idx == kEquipIdxHorseMinus && p.horseMinus) return &*p.horseMinus;
    if (idx == kEquipIdxHorsePlus && p.horsePlus) return &*p.horsePlus;
    return nullptr;
}

Card GameEngine::removeHandCard(int seat, int handIdx, bool deferOffTurn) {
    auto& h = players_[seat].hand;
    Card c = h[handIdx];
    h.erase(h.begin() + handIdx);
    onLoseLastHandCard(seat);
    if (!deferOffTurn && seat != currentSeat_) {
        onLoseCardOffTurn(seat);
    }
    return c;
}

Card GameEngine::takeCardAtIndex(int seat, int idx, bool deferOffTurn) {
    if (idx >= 0 && idx < static_cast<int>(players_[seat].hand.size())) {
        return removeHandCard(seat, idx, deferOffTurn);
    }
    Player& p = players_[seat];
    Card eq{};
    if (idx == kEquipIdxWeapon && p.weapon) { eq = *p.weapon; p.weapon.reset(); }
    else if (idx == kEquipIdxArmor && p.armor) { eq = *p.armor; p.armor.reset(); }
    else if (idx == kEquipIdxHorseMinus && p.horseMinus) { eq = *p.horseMinus; p.horseMinus.reset(); }
    else if (idx == kEquipIdxHorsePlus && p.horsePlus) { eq = *p.horsePlus; p.horsePlus.reset(); }
    else return eq;
    if (eq.kind == CardKind::SilverLion && (p.hp < p.maxHp || !p.buquCards.empty())) {
        healPlayer(seat, 1);
        addLog(actorZh(seat) + "【白银狮子】回复1点体力",
               actorEn(seat) + " Silver Lion heals 1 HP", seat);
    }
    if (p.hasGeneral(GeneralId::SunShangxiang)) {
        drawCards(seat, 2);
        addLog(actorZh(seat) + "发动【枭姬】摸2张牌", actorEn(seat) + " [Valkyrie]: draws 2", seat);
    }
    if (!deferOffTurn && seat != currentSeat_) {
        onLoseCardOffTurn(seat);
    }
    return eq;
}

bool GameEngine::isValidZuoCiIncarnation(GeneralId g, int zuociSeat) const {
    if (g == GeneralId::ZuoCi || g == GeneralId::COUNT) return false;
    // Exclude awakening/limited-only generals per Classic Sanguosha rules
    if (g == GeneralId::SunCe || g == GeneralId::JiangWei || g == GeneralId::DengAi ||
        g == GeneralId::PangTong || g == GeneralId::JiaXu) return false;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i != zuociSeat && players_[i].general == g) return false;
    }
    if (zuociSeat >= 0 && zuociSeat < numPlayers()) {
        const auto& pool = players_[zuociSeat].zuociPool;
        if (std::find(pool.begin(), pool.end(), g) != pool.end()) return false;
    }
    return true;
}

void GameEngine::addZuoCiIncarnations(int seat, int count) {
    if (seat < 0 || seat >= numPlayers() || count <= 0) return;
    std::vector<GeneralId> cands;
    for (GeneralId g : allGenerals()) {
        if (isValidZuoCiIncarnation(g, seat)) cands.push_back(g);
    }
    std::shuffle(cands.begin(), cands.end(), rng_);
    int added = 0;
    for (GeneralId g : cands) {
        if (added >= count) break;
        players_[seat].zuociPool.push_back(g);
        ++added;
    }
}

void GameEngine::setZuoCiMask(int seat, GeneralId newMask) {
    if (seat < 0 || seat >= numPlayers()) return;
    Player& p = players_[seat];
    GeneralId oldMask = p.zuociMask;
    p.zuociMask = newMask;
    if (oldMask == GeneralId::ZhouTai && newMask != GeneralId::ZhouTai && !p.buquCards.empty()) {
        for (const auto& bc : p.buquCards) discardCard(bc);
        p.buquCards.clear();
        if (p.alive && p.hp <= 0) {
            handleDying(seat, -1);
        }
    }
}

void GameEngine::onLoseLastHandCard(int seat) {
    if (seat < 0 || seat >= numPlayers()) return;
    Player& p = players_[seat];
    if (!p.alive) return;
    if (p.hand.empty() && p.hasGeneral(GeneralId::LuXun)) {
        drawCards(seat, 1);
        addLog(actorZh(seat) + "发动【连营】摸1张牌", actorEn(seat) + " [Link]: draws 1", seat);
    }
}

void GameEngine::onLoseEquip(int seat, const Card& eq, bool deferOffTurn) {
    if (seat < 0 || seat >= numPlayers()) return;
    Player& p = players_[seat];
    if (!p.alive) return;
    if (eq.kind == CardKind::SilverLion && (p.hp < p.maxHp || !p.buquCards.empty())) {
        healPlayer(seat, 1);
        addLog(actorZh(seat) + "【白银狮子】回复1点体力",
               actorEn(seat) + " Silver Lion heals 1 HP", seat);
    }
    if (p.hasGeneral(GeneralId::SunShangxiang)) {
        drawCards(seat, 2);
        addLog(actorZh(seat) + "发动【枭姬】摸2张牌", actorEn(seat) + " [Valkyrie]: draws 2", seat);
    }
    if (!deferOffTurn && seat != currentSeat_) {
        onLoseCardOffTurn(seat);
    }
}

void GameEngine::onLoseCardOffTurn(int seat) {
    if (seat < 0 || seat >= numPlayers()) return;
    Player& p = players_[seat];
    if (!p.alive || !p.hasGeneral(GeneralId::DengAi)) return;
    Card j = performJudgment(seat, JudgeReason::Garrison, "屯田", "Garrison", false);
    if (j.suit != Suit::Heart) {
        p.tianCards.push_back(j);
        addLog(actorZh(seat) + "【屯田】置入田(" + std::to_string(p.tianCards.size()) + ")",
               actorEn(seat) + " [Garrison]: +1 Field (" + std::to_string(p.tianCards.size()) + ")", seat);
    } else {
        discardCard(j);
        addLog(actorZh(seat) + "【屯田】判定红桃，未置入田",
               actorEn(seat) + " [Garrison]: Heart (no Field)", seat);
    }
}

void GameEngine::startNewGame(GameMode mode, uint32_t seed, bool allAi) {
    mode_ = mode;
    allAi_ = allAi;
    winner_ = WinnerSide::None;
    turnCount_ = 0;
    log_.clear();
    logSeq_ = 0;
    cardPassSeq_ = 0;
    cardPassQueue_.clear();
    recentTableCards_.clear();
    gracePool_.clear();
    prompt_ = PendingPrompt{};
    resStack_.clear();
    judgeSkipDraw_ = false;
    judgeSkipPlay_ = false;
    belief_.reset();

    if (seed == 0) {
        seed = static_cast<uint32_t>(std::time(nullptr)) ^ 0x9E3779B9u;
    }
    rng_.seed(seed);

    int n = (mode == GameMode::Identity5) ? 5 : 8;
    players_.assign(n, Player{});

    // Assign roles
    std::vector<Role> roles;
    if (n == 5) {
        roles = {Role::Lord, Role::Loyalist, Role::Rebel, Role::Rebel, Role::Renegade};
    } else {
        roles = {Role::Lord, Role::Loyalist, Role::Loyalist, Role::Rebel, Role::Rebel, Role::Rebel, Role::Rebel, Role::Renegade};
    }
    std::shuffle(roles.begin(), roles.end(), rng_);

    humanSeat_ = 0;
    lordSeat_ = 0;
    for (int i = 0; i < n; ++i) {
        players_[i].seat = i;
        players_[i].isHuman = (!allAi && i == humanSeat_);
        players_[i].alive = true;
        players_[i].role = roles[i];
        players_[i].roleRevealed = (roles[i] == Role::Lord);
        if (roles[i] == Role::Lord) lordSeat_ = i;
    }

    // Build & shuffle deck
    drawPile_ = buildStandardMilitaryDeck();
    discardPile_.clear();
    turnDiscards_.clear();
    extraTurnSeat_ = -1;
    normalNextSeat_ = -1;
    fangquanTarget_ = -1;
    qiangxiPendingTarget_ = -1;
    guhuoPendingIdx_ = -1;
    guzhengPendingCards_.clear();
    guzhengDiscardSeat_ = -1;
    guzhengZzSeat_ = -1;
    std::shuffle(drawPile_.begin(), drawPile_.end(), rng_);

    // Prepare general pool
    std::vector<GeneralId> pool = allGenerals();
    std::shuffle(pool.begin(), pool.end(), rng_);

    // Offer 5 choices for human
    generalChoices_.clear();
    if (!allAi) {
        // Ensure a classic Lord choice if human is Lord
        if (players_[humanSeat_].role == Role::Lord) {
            std::vector<GeneralId> lords = {
                GeneralId::CaoCao, GeneralId::LiuBei, GeneralId::SunQuan,
                GeneralId::ZhangJiao, GeneralId::YuanShao, GeneralId::CaoPi,
                GeneralId::DongZhuo, GeneralId::LiuShan
            };
            std::shuffle(lords.begin(), lords.end(), rng_);
            for (int i = 0; i < 2; ++i) generalChoices_.push_back(lords[i]);
        }
        for (GeneralId g : pool) {
            if (static_cast<int>(generalChoices_.size()) >= 5) break;
            if (std::find(generalChoices_.begin(), generalChoices_.end(), g) == generalChoices_.end()) {
                generalChoices_.push_back(g);
            }
        }
        state_ = GameState::PickGeneral;
    } else {
        // All-AI immediate setup
        for (int i = 0; i < n; ++i) {
            GeneralId g = pool[i];
            players_[i].general = g;
            players_[i].maxHp = generalDef(g).maxHp + (players_[i].role == Role::Lord ? 1 : 0);
            players_[i].hp = players_[i].maxHp;
            drawCards(i, 4);
        }
        for (int i = 0; i < n; ++i) {
            if (players_[i].general == GeneralId::ZuoCi) {
                addZuoCiIncarnations(i, 2);
                players_[i].zuociMask = players_[i].zuociPool.empty() ? GeneralId::CaoCao : players_[i].zuociPool[0];
            }
        }
        addLog("战局开始！主公为" + actorZh(lordSeat_),
               "Battle begins! Lord is " + actorEn(lordSeat_), lordSeat_);
        state_ = GameState::Playing;
        beginTurn(lordSeat_);
    }
}

void GameEngine::selectHumanGeneral(GeneralId id) {
    if (state_ != GameState::PickGeneral) return;
    std::vector<GeneralId> pool = allGenerals();
    std::shuffle(pool.begin(), pool.end(), rng_);

    int pIdx = 0;
    for (int i = 0; i < numPlayers(); ++i) {
        GeneralId g = id;
        if (i != humanSeat_) {
            while (pool[pIdx] == id) ++pIdx;
            g = pool[pIdx++];
        }
        players_[i].general = g;
        players_[i].maxHp = generalDef(g).maxHp + (players_[i].role == Role::Lord ? 1 : 0);
        players_[i].hp = players_[i].maxHp;
        drawCards(i, 4);
    }
    for (int i = 0; i < numPlayers(); ++i) {
        if (players_[i].general == GeneralId::ZuoCi) {
            addZuoCiIncarnations(i, 2);
            players_[i].zuociMask = players_[i].zuociPool.empty() ? GeneralId::CaoCao : players_[i].zuociPool[0];
        }
    }

    addLog("战局开始！主公为" + std::string(generalDef(players_[lordSeat_].general).nameZh),
           "Battle begins! Lord is " + std::string(generalDef(players_[lordSeat_].general).nameEn),
           lordSeat_);
    state_ = GameState::Playing;
    beginTurn(lordSeat_);
}

int GameEngine::aliveCount() const {
    int c = 0;
    for (const auto& p : players_) if (p.alive) ++c;
    return c;
}

int GameEngine::distance(int fromSeat, int toSeat) const {
    if (fromSeat == toSeat) return 0;
    int n = numPlayers();
    int cw = 0, ccw = 0;
    for (int s = (fromSeat + 1) % n; s != toSeat; s = (s + 1) % n) {
        if (players_[s].alive) ++cw;
    }
    ++cw;
    for (int s = (fromSeat - 1 + n) % n; s != toSeat; s = (s - 1 + n) % n) {
        if (players_[s].alive) ++ccw;
    }
    ++ccw;
    int d = std::min(cw, ccw);
    const Player& pf = players_[fromSeat];
    const Player& pt = players_[toSeat];
    if (pf.horseMinus) --d;
    if (pf.hasGeneral(GeneralId::MaChao) || pf.hasGeneral(GeneralId::PangDe)) --d;
    if (pf.hasGeneral(GeneralId::DengAi)) d -= static_cast<int>(pf.tianCards.size());
    if (pt.horsePlus) ++d;
    return std::max(1, d);
}

int GameEngine::attackRange(int seat) const {
    const Player& p = players_[seat];
    if (p.tianyiWon) return 99;
    return p.weapon ? p.weapon->weaponRange() : 1;
}

bool GameEngine::cardNeedsTarget(CardKind k) const {
    switch (k) {
        case CardKind::Slash:
        case CardKind::FireSlash:
        case CardKind::ThunderSlash:
        case CardKind::Dismantle:
        case CardKind::Snatch:
        case CardKind::Duel:
        case CardKind::Collateral:
        case CardKind::IronChain:
        case CardKind::FireAttack:
        case CardKind::Indulgence:
        case CardKind::SupplyShortage:
            return true;
        default:
            return false;
    }
}

std::vector<int> GameEngine::validTargetsForCard(int seat, const Card& c) const {
    std::vector<int> out;
    const Player& p = players_[seat];
    int n = numPlayers();
    bool qicai = p.hasGeneral(GeneralId::HuangYueying);

    for (int t = 0; t < n; ++t) {
        if (!players_[t].alive) continue;
        bool allowSelf = (c.kind == CardKind::IronChain || c.kind == CardKind::FireAttack);
        if (t == seat && !allowSelf) continue;
        const Player& pt = players_[t];

        // JiaXu 帷幕: immune to black tricks (respecting XiaoQiao 红颜)
        if ((c.category() == CardCat::Trick || c.category() == CardCat::DelayTrick) &&
            effectiveIsBlack(seat, c) && pt.hasGeneral(GeneralId::JiaXu)) {
            continue;
        }

        switch (c.kind) {
            case CardKind::Slash:
            case CardKind::FireSlash:
            case CardKind::ThunderSlash:
                if (pt.hasGeneral(GeneralId::ZhugeLiang) && pt.hand.empty()) continue;
                if (distance(seat, t) <= attackRange(seat)) out.push_back(t);
                break;
            case CardKind::Dismantle:
                if (!pt.hand.empty() || pt.totalEquips() > 0 || !pt.judgeZone.empty()) out.push_back(t);
                break;
            case CardKind::Snatch:
                if (pt.hasGeneral(GeneralId::LuXun)) continue;
                if (!pt.hand.empty() || pt.totalEquips() > 0 || !pt.judgeZone.empty()) {
                    if (qicai || distance(seat, t) <= 1) out.push_back(t);
                }
                break;
            case CardKind::Duel:
                if (pt.hasGeneral(GeneralId::ZhugeLiang) && pt.hand.empty()) continue;
                out.push_back(t);
                break;
            case CardKind::Collateral:
                if (pt.weapon.has_value() && findBestCollateralVictim(seat, t) >= 0) out.push_back(t);
                break;
            case CardKind::IronChain:
                out.push_back(t);
                break;
            case CardKind::FireAttack: {
                int minNeed = (t == seat && c.id != 0) ? 2 : 1;
                if (static_cast<int>(pt.hand.size()) >= minNeed) out.push_back(t);
                break;
            }
            case CardKind::Indulgence: {
                if (pt.hasGeneral(GeneralId::LuXun)) continue;
                bool dup = false;
                for (const auto& jc : pt.judgeZone) if (jc.kind == CardKind::Indulgence) dup = true;
                if (!dup) out.push_back(t);
                break;
            }
            case CardKind::SupplyShortage: {
                bool dup = false;
                for (const auto& jc : pt.judgeZone) if (jc.kind == CardKind::SupplyShortage) dup = true;
                int maxDist = p.hasGeneral(GeneralId::XuHuang) ? 2 : 1;
                if (!dup && (qicai || distance(seat, t) <= maxDist)) out.push_back(t);
                break;
            }
            default:
                break;
        }
    }
    return out;
}

bool GameEngine::canPlayCard(int seat, int handIdx, int targetSeat) const {
    if (seat < 0 || seat >= numPlayers()) return false;
    const Player& p = players_[seat];
    if (!p.alive || handIdx < 0 || handIdx >= static_cast<int>(p.hand.size())) return false;
    const Card& c = p.hand[handIdx];

    if (c.isSlash()) {
        if (p.slashLimit <= 0) return false;
        bool unlimited = p.hasGeneral(GeneralId::ZhangFei) ||
                         (p.weapon && p.weapon->kind == CardKind::Crossbow);
        if (!unlimited && p.slashesUsed >= p.slashLimit) return false;
    }
    if (c.kind == CardKind::Dodge || c.kind == CardKind::Nullification) return false;
    if (c.kind == CardKind::Peach && p.hp >= p.maxHp && p.buquCards.empty()) return false;
    if (c.kind == CardKind::Wine && (p.wineUsedThisTurn || p.wineActive)) return false;
    if (c.kind == CardKind::Lightning) {
        if (effectiveIsBlack(seat, c) && p.hasGeneral(GeneralId::JiaXu)) return false;
        for (const auto& jc : p.judgeZone) if (jc.kind == CardKind::Lightning) return false;
        return true;
    }
    if (c.kind == CardKind::IronChain) {
        if (targetSeat >= 0) {
            auto vt = validTargetsForCard(seat, c);
            return std::find(vt.begin(), vt.end(), targetSeat) != vt.end();
        }
        return true; // Can recast without target
    }
    if (cardNeedsTarget(c.kind)) {
        auto vt = validTargetsForCard(seat, c);
        if (vt.empty()) return false;
        if (targetSeat >= 0) {
            return std::find(vt.begin(), vt.end(), targetSeat) != vt.end();
        }
        return true;
    }
    return true;
}

bool GameEngine::canSelectCardForPrompt(int handIdx) const {
    if (prompt_.kind != PromptKind::SkillChoice || prompt_.maxCards <= 0) return false;
    int seat = prompt_.playerSeat;
    if (seat < 0 || seat >= numPlayers()) return false;
    const Player& p = players_[seat];
    const Card* cp = cardAtIndex(seat, handIdx);
    if (!cp) return false;
    const Card& c = *cp;
    switch (prompt_.skillPrompt) {
        case SkillPromptId::XiangLe:
            return handIdx < static_cast<int>(p.hand.size()) && c.category() == CardCat::Basic;
        case SkillPromptId::TianXiang:
            return handIdx < static_cast<int>(p.hand.size()) && effectiveSuit(seat, c) == Suit::Heart;
        case SkillPromptId::GangLie:
        case SkillPromptId::FireAttackShow:
        case SkillPromptId::FangQuanDrop:
            return handIdx < static_cast<int>(p.hand.size());
        case SkillPromptId::ShenSu2:
            return c.category() >= CardCat::Weapon;
        case SkillPromptId::TiaoXinSlash:
        case SkillPromptId::LuanWuSlash:
            if (canPlayCardAsResponse(seat, handIdx, PromptKind::RespondSlash)) return true;
            return (handIdx >= 0 && handIdx < static_cast<int>(p.hand.size()) &&
                    p.weapon && p.weapon->kind == CardKind::Spear && p.hand.size() >= 2);
        case SkillPromptId::FireAttackDiscard:
            return handIdx < static_cast<int>(p.hand.size()) && effectiveSuit(seat, c) == prompt_.requiredSuit;
        case SkillPromptId::AxeForce:
            return handIdx != kEquipIdxWeapon;
        case SkillPromptId::BladeChase:
            return canPlayCardAsResponse(seat, handIdx, PromptKind::RespondSlash);
        case SkillPromptId::DoubleSwordsDrop:
        case SkillPromptId::LieRenClash:
        case SkillPromptId::QiaoBianDraw:
        case SkillPromptId::QiaoBianDiscard:
        case SkillPromptId::HaoShiSplit:
            return handIdx >= 0 && handIdx < static_cast<int>(p.hand.size());
        case SkillPromptId::BeiGeDrop:
            return true;
        default:
            return false;
    }
}

bool GameEngine::canUseSkill(int seat, ActiveSkillId::Type skill) const {
    const Player& p = players_[seat];
    if (!p.alive || p.skillDisabled) return false;
    bool unlimitedSlash = p.hasGeneral(GeneralId::ZhangFei) || (p.weapon && p.weapon->kind == CardKind::Crossbow);
    bool canSlash = (p.slashLimit > 0) && (unlimitedSlash || p.slashesUsed < p.slashLimit);

    auto hasCardMatching = [&](auto pred, bool includeEquip) -> bool {
        for (const auto& c : p.hand) if (pred(c)) return true;
        if (includeEquip) {
            if (p.weapon && pred(*p.weapon)) return true;
            if (p.armor && pred(*p.armor)) return true;
            if (p.horseMinus && pred(*p.horseMinus)) return true;
            if (p.horsePlus && pred(*p.horsePlus)) return true;
        }
        return false;
    };

    switch (skill) {
        case ActiveSkillId::ZhiHeng:
            return p.hasGeneral(GeneralId::SunQuan) && !p.zhihengUsed && (!p.hand.empty() || p.totalEquips() > 0);
        case ActiveSkillId::RenDe:
            return p.hasGeneral(GeneralId::LiuBei) && !p.hand.empty();
        case ActiveSkillId::KuRou:
            return p.hasGeneral(GeneralId::HuangGai) && p.hp >= 1;
        case ActiveSkillId::LiJian:
            return p.hasGeneral(GeneralId::DiaoChan) && !p.lijianUsed && (!p.hand.empty() || p.totalEquips() > 0);
        case ActiveSkillId::FanJian:
            return p.hasGeneral(GeneralId::ZhouYu) && !p.fanjianUsed && !p.hand.empty();
        case ActiveSkillId::QingNang:
            return p.hasGeneral(GeneralId::HuaTuo) && !p.qingnangUsed && !p.hand.empty();
        case ActiveSkillId::JieYin:
            return p.hasGeneral(GeneralId::SunShangxiang) && !p.jieyinUsed && p.hand.size() >= 2;
        case ActiveSkillId::QiangXi:
            return p.hasGeneral(GeneralId::DianWei) && !p.qiangxiUsed && p.hp >= 1;
        case ActiveSkillId::TiaoXin:
            return p.hasGeneral(GeneralId::JiangWei) && !p.tiaoxinUsed;
        case ActiveSkillId::DiMeng:
            return p.hasGeneral(GeneralId::LuSu) && !p.dimengUsed && aliveCount() >= 3;
        case ActiveSkillId::TianYi:
            return p.hasGeneral(GeneralId::TaiShiCi) && !p.tianyiUsed && !p.hand.empty();
        case ActiveSkillId::QiXi:
            return p.hasGeneral(GeneralId::GanNing) && hasCardMatching([&](const Card& c) { return effectiveIsBlack(seat, c); }, true);
        case ActiveSkillId::GuoSe:
            return p.hasGeneral(GeneralId::DaQiao) && hasCardMatching([&](const Card& c) { return effectiveSuit(seat, c) == Suit::Diamond; }, true);
        case ActiveSkillId::DuanLiang:
            return p.hasGeneral(GeneralId::XuHuang) && hasCardMatching([&](const Card& c) {
                return effectiveIsBlack(seat, c) && c.category() != CardCat::Trick && c.category() != CardCat::DelayTrick;
            }, true);
        case ActiveSkillId::HuoJi:
            return p.hasGeneral(GeneralId::WolongZhuge) && hasCardMatching([&](const Card& c) { return effectiveIsRed(seat, c); }, false);
        case ActiveSkillId::LianHuan:
            return p.hasGeneral(GeneralId::PangTong) && hasCardMatching([&](const Card& c) { return effectiveSuit(seat, c) == Suit::Club; }, false);
        case ActiveSkillId::LuanJi: {
            if (!p.hasGeneral(GeneralId::YuanShao) || p.hand.size() < 2) return false;
            int sc[4] = {};
            for (const auto& c : p.hand) if (++sc[static_cast<int>(effectiveSuit(seat, c))] >= 2) return true;
            return false;
        }
        case ActiveSkillId::JiXi:
            return p.hasGeneral(GeneralId::DengAi) && p.awakened && !p.tianCards.empty();
        case ActiveSkillId::SpearSlash:
            return p.weapon && p.weapon->kind == CardKind::Spear && canSlash && p.hand.size() >= 2;
        case ActiveSkillId::WuSheng:
            return p.hasGeneral(GeneralId::GuanYu) && canSlash && hasCardMatching([&](const Card& c) { return effectiveIsRed(seat, c); }, true);
        case ActiveSkillId::LongDan:
            return p.hasGeneral(GeneralId::ZhaoYun) && canSlash && hasCardMatching([&](const Card& c) { return c.kind == CardKind::Dodge; }, false);
        case ActiveSkillId::JiuChi:
            return p.hasGeneral(GeneralId::DongZhuo) && !p.wineUsedThisTurn && !p.wineActive &&
                   hasCardMatching([&](const Card& c) { return effectiveSuit(seat, c) == Suit::Spade; }, false);
        case ActiveSkillId::GuHuo:
            return p.hasGeneral(GeneralId::YuJi) && hasCardMatching([&](const Card& c) { return effectiveSuit(seat, c) == Suit::Heart; }, false);
        case ActiveSkillId::ShuangXiong:
            return p.hasGeneral(GeneralId::YanLiangWenChou) && p.shuangxiongActive &&
                   hasCardMatching([&](const Card& c) { return p.shuangxiongRed ? effectiveIsBlack(seat, c) : effectiveIsRed(seat, c); }, false);
        case ActiveSkillId::FangQuan:
            return p.hasGeneral(GeneralId::LiuShan) && !p.playedCardThisTurn && aliveCount() >= 2;
        case ActiveSkillId::ZhiJian:
            return p.hasGeneral(GeneralId::ZhangZhaoZhangHong) && hasCardMatching([&](const Card& c) { return c.category() >= CardCat::Weapon; }, false);
        case ActiveSkillId::QuHu: {
            if (!p.hasGeneral(GeneralId::XunYu) || p.quhuUsed || p.hand.empty()) return false;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && players_[i].hp > p.hp && !players_[i].hand.empty()) return true;
            }
            return false;
        }
        case ActiveSkillId::LuanWu:
            return p.hasGeneral(GeneralId::JiaXu) && !p.luanwuUsed && aliveCount() >= 2;
        default:
            return false;
    }
}

bool GameEngine::skillNeedsTwoTargets(ActiveSkillId::Type skill) const {
    return skill == ActiveSkillId::LiJian || skill == ActiveSkillId::DiMeng;
}

std::vector<int> GameEngine::validTargetsForSkill(int seat, ActiveSkillId::Type skill) const {
    std::vector<int> out;
    if (seat < 0 || seat >= numPlayers() || !players_[seat].alive) return out;
    switch (skill) {
        case ActiveSkillId::ZhiHeng:
        case ActiveSkillId::KuRou:
        case ActiveSkillId::LuanJi:
        case ActiveSkillId::JiuChi:
            return out; // No target needed
        case ActiveSkillId::WuSheng:
        case ActiveSkillId::LongDan:
        case ActiveSkillId::SpearSlash:
            return validTargetsForCard(seat, Card{0, CardKind::Slash, Suit::Spade, 1});
        case ActiveSkillId::QiXi:
            return validTargetsForCard(seat, Card{0, CardKind::Dismantle, Suit::Spade, 1});
        case ActiveSkillId::GuoSe:
            return validTargetsForCard(seat, Card{0, CardKind::Indulgence, Suit::Diamond, 1});
        case ActiveSkillId::DuanLiang:
            return validTargetsForCard(seat, Card{0, CardKind::SupplyShortage, Suit::Spade, 1});
        case ActiveSkillId::HuoJi:
            return validTargetsForCard(seat, Card{1, CardKind::FireAttack, Suit::Heart, 1});
        case ActiveSkillId::LianHuan:
            return validTargetsForCard(seat, Card{0, CardKind::IronChain, Suit::Club, 1});
        case ActiveSkillId::JiXi: {
            Suit s = players_[seat].tianCards.empty() ? Suit::Spade : players_[seat].tianCards.back().suit;
            return validTargetsForCard(seat, Card{0, CardKind::Snatch, s, 1});
        }
        case ActiveSkillId::QiangXi:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && distance(seat, i) <= attackRange(seat)) out.push_back(i);
            }
            return out;
        case ActiveSkillId::QingNang:
            for (int i = 0; i < numPlayers(); ++i) {
                if (players_[i].alive && players_[i].hp < players_[i].maxHp) out.push_back(i);
            }
            return out;
        case ActiveSkillId::JieYin:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && players_[i].isMale() && players_[i].hp < players_[i].maxHp) out.push_back(i);
            }
            return out;
        case ActiveSkillId::LiJian:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && players_[i].isMale() &&
                    !(players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty())) {
                    out.push_back(i);
                }
            }
            return out;
        case ActiveSkillId::TianYi:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && !players_[i].hand.empty()) out.push_back(i);
            }
            return out;
        case ActiveSkillId::TiaoXin:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && distance(i, seat) <= attackRange(i)) out.push_back(i);
            }
            return out;
        case ActiveSkillId::GuHuo:
            return validTargetsForCard(seat, Card{0, CardKind::Slash, Suit::Heart, 1});
        case ActiveSkillId::ShuangXiong: {
            Suit s = players_[seat].shuangxiongRed ? Suit::Spade : Suit::Heart;
            return validTargetsForCard(seat, Card{0, CardKind::Duel, s, 1});
        }
        case ActiveSkillId::FangQuan:
        case ActiveSkillId::ZhiJian:
        case ActiveSkillId::RenDe:
        case ActiveSkillId::FanJian:
        case ActiveSkillId::DiMeng:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive) out.push_back(i);
            }
            return out;
        case ActiveSkillId::QuHu:
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != seat && players_[i].alive && players_[i].hp > players_[seat].hp && !players_[i].hand.empty()) {
                    out.push_back(i);
                }
            }
            return out;
        case ActiveSkillId::LuanWu:
            return out;
        default:
            return out;
    }
}

std::vector<ActiveSkillId::Type> GameEngine::availableSkills(int seat) const {
    std::vector<ActiveSkillId::Type> out;
    for (int s = 1; s <= static_cast<int>(ActiveSkillId::LuanWu); ++s) {
        auto sk = static_cast<ActiveSkillId::Type>(s);
        if (canUseSkill(seat, sk)) out.push_back(sk);
    }
    return out;
}

void GameEngine::recordActionBelief(int actorSeat, int targetSeat, bool hostile, int weight) {
    if (actorSeat < 0 || targetSeat < 0 || actorSeat == targetSeat) return;
    if (actorSeat == lordSeat_) return;
    float sign = hostile ? -1.0f : 1.0f;
    if (targetSeat == lordSeat_) {
        belief_.lordAffinity[actorSeat] += sign * static_cast<float>(weight);
        if (hostile) belief_.damageToLord[actorSeat] += weight;
        else belief_.healToLord[actorSeat] += weight;
    } else if (belief_.lordAffinity[targetSeat] <= -1.5f) {
        // Attacking a suspected Rebel boosts Loyalist affinity
        belief_.lordAffinity[actorSeat] -= sign * static_cast<float>(weight) * 0.65f;
        if (hostile) belief_.attacksOnKnownRebels[actorSeat] += weight;
    } else if (belief_.lordAffinity[targetSeat] >= 1.5f) {
        // Attacking a suspected Loyalist looks Rebel
        belief_.lordAffinity[actorSeat] += sign * static_cast<float>(weight) * 0.55f;
    }
    // Clamp
    if (belief_.lordAffinity[actorSeat] > 10.0f) belief_.lordAffinity[actorSeat] = 10.0f;
    if (belief_.lordAffinity[actorSeat] < -10.0f) belief_.lordAffinity[actorSeat] = -10.0f;
}

bool GameEngine::isFriendlyGuess(int observerSeat, int targetSeat) const {
    if (observerSeat == targetSeat) return true;
    const Player& obs = players_[observerSeat];
    const Player& tgt = players_[targetSeat];

    if (obs.role == Role::Lord || obs.role == Role::Loyalist) {
        if (tgt.role == Role::Lord) return true;
        if (tgt.roleRevealed) return tgt.role == Role::Loyalist;
        int totalLoyalists = (numPlayers() == 5) ? 1 : 2;
        int knownLoyalists = (obs.role == Role::Loyalist) ? 1 : 0;
        for (const auto& p : players_) if (!p.alive && p.roleRevealed && p.role == Role::Loyalist) ++knownLoyalists;
        if (knownLoyalists >= totalLoyalists) return false;
        return belief_.lordAffinity[targetSeat] >= 1.0f;
    }
    if (obs.role == Role::Rebel) {
        if (tgt.role == Role::Lord) return false;
        if (tgt.roleRevealed) return tgt.role == Role::Rebel;
        return belief_.lordAffinity[targetSeat] <= -1.0f;
    }
    // Renegade: use PUBLIC dead-Rebel count (never peek at hidden roles!)
    int totalRebels = (numPlayers() == 5) ? 2 : 4;
    int deadRebels = 0;
    for (const auto& p : players_) if (!p.alive && p.roleRevealed && p.role == Role::Rebel) ++deadRebels;
    int rebelsLeft = std::max(0, totalRebels - deadRebels);
    if (rebelsLeft > 0 || aliveCount() > 2) {
        // Keep Lord healthy & protected while Rebels or Loyalists still exist (only flip in 1v1)
        return tgt.role == Role::Lord;
    }
    return false;
}

float GameEngine::hostilityScore(int observerSeat, int targetSeat) const {
    if (observerSeat == targetSeat || !players_[targetSeat].alive) return -100.0f;
    const Player& obs = players_[observerSeat];
    const Player& tgt = players_[targetSeat];
    float score = 0.0f;

    if (obs.role == Role::Lord || obs.role == Role::Loyalist) {
        if (tgt.role == Role::Lord) return -100.0f;
        int totalLoyalists = (numPlayers() == 5) ? 1 : 2;
        int knownLoyalists = (obs.role == Role::Loyalist) ? 1 : 0;
        for (const auto& p : players_) if (!p.alive && p.roleRevealed && p.role == Role::Loyalist) ++knownLoyalists;
        if (knownLoyalists >= totalLoyalists) {
            score = 8.0f;
        } else {
            float aff = belief_.lordAffinity[targetSeat];
            if (aff < -0.25f) score = -aff * 2.0f + 1.5f;
            else if (aff > 0.25f) score = -aff * 2.0f;
            else score = 0.0f; // Hold fire on unrevealed seats (no Round-1 blind-snipe)
        }
    } else if (obs.role == Role::Rebel) {
        if (tgt.role == Role::Lord) score = 8.0f + (5 - tgt.hp) * 1.5f;
        else score = belief_.lordAffinity[targetSeat] * 2.0f;
    } else {
        // Renegade: use PUBLIC dead-Rebel count; kill Loyalists BEFORE killing Lord!
        int totalRebels = (numPlayers() == 5) ? 2 : 4;
        int deadRebels = 0;
        for (const auto& p : players_) if (!p.alive && p.roleRevealed && p.role == Role::Rebel) ++deadRebels;
        int rebelsLeft = std::max(0, totalRebels - deadRebels);
        if (rebelsLeft == 0) {
            bool soloVsLord = (aliveCount() <= 2);
            if (tgt.role == Role::Lord) {
                score = soloVsLord ? 12.0f : -10.0f; // Never kill Lord while a Loyalist still lives!
            } else {
                score = 12.0f; // Eliminate remaining Loyalist first
            }
        } else if (tgt.role == Role::Lord) {
            score = (tgt.hp <= 3 ? -8.0f : -2.0f);
        } else {
            float aff = belief_.lordAffinity[targetSeat];
            if (aff <= -0.5f) score = 2.0f - aff * 1.5f;
            else if (aff >= 1.5f && rebelsLeft <= 1) score = 2.0f;
            else score = 0.0f;
        }
    }
    // Low-HP finish bonus
    if (score > 0.0f && tgt.hp <= 1) score += 4.0f;
    else if (score > 0.0f && tgt.hp == 2) score += 1.5f;
    return score;
}

Card GameEngine::performJudgment(int seat, JudgeReason reason, const char* reasonZh, const char* reasonEn, bool discardResult) {
    Card j = drawOneCard();
    pushTableCard(j);
    addLog(std::string(generalDef(players_[seat].general).nameZh) + "【" + reasonZh + "】判定：" + formatCardShort(j, Lang::ZH),
           std::string(generalDef(players_[seat].general).nameEn) + " [" + reasonEn + "] Judge: " + formatCardShort(j, Lang::EN),
           seat);

    // SimaYi 鬼才 / ZhangJiao 鬼道 retrial (SmartAI across all judgment types; ZhangJiao can also use black equips)
    for (int i = 0; i < numPlayers(); ++i) {
        int s = (seat + i) % numPlayers();
        Player& p = players_[s];
        if (!p.alive) continue;
        bool isSima = p.hasGeneral(GeneralId::SimaYi);
        bool isJiao = p.hasGeneral(GeneralId::ZhangJiao);
        if (!isSima && !isJiao) continue;
        if (p.hand.empty() && (!isJiao || p.totalEquips() == 0)) continue;

        int swapIdx = aiChooseRetrialCard(s, seat, reason, j);
        if (swapIdx >= 0 && cardAtIndex(s, swapIdx) != nullptr) {
            Card rep = takeCardAtIndex(s, swapIdx);
            if (isJiao) p.hand.push_back(j);
            else discardCard(j);
            j = rep;
            pushTableCard(j);
            emitCardPass(s, seat, j);
            const char* skillZh = isSima ? "【鬼才】" : "【鬼道】";
            const char* skillEn = isSima ? " [Guicai]" : " [Sorcery]";
            addLog(std::string(generalDef(p.general).nameZh) + skillZh + "改判为 " + formatCardShort(j, Lang::ZH),
                   std::string(generalDef(p.general).nameEn) + skillEn + " swaps Judge -> " + formatCardShort(j, Lang::EN), s, seat);
            bool helped = isFriendlyGuess(s, seat);
            recordActionBelief(s, seat, !helped, 2);
        }
    }

    Card orig = j;

    // XiaoQiao 红颜: Spades count as Hearts for Xiao Qiao's judgments (without mutating deck card)
    if (players_[seat].alive && players_[seat].hasGeneral(GeneralId::XiaoQiao) && j.suit == Suit::Spade) {
        j.suit = Suit::Heart;
        addLog(actorZh(seat) + "【红颜】将判定黑桃视为红桃", actorEn(seat) + " [Rosy]: Spade counts as Heart", seat);
    }

    // GuoJia 天妒: keep original judgment card
    if (players_[seat].alive && players_[seat].hasGeneral(GeneralId::GuoJia)) {
        players_[seat].hand.push_back(orig);
        addLog(actorZh(seat) + "【天妒】获得判定牌 " + formatCardShort(orig, Lang::ZH),
               actorEn(seat) + " [Envy]: takes " + formatCardShort(orig, Lang::EN), seat);
    } else if (discardResult) {
        discardCard(orig);
    }
    return j;
}

static bool hasBuquDuplicate(const Player& p) {
    for (size_t i = 0; i < p.buquCards.size(); ++i) {
        for (size_t j = i + 1; j < p.buquCards.size(); ++j) {
            if (p.buquCards[i].rank == p.buquCards[j].rank) return true;
        }
    }
    return false;
}

void GameEngine::healPlayer(int seat, int amount) {
    if (seat < 0 || seat >= numPlayers() || !players_[seat].alive || amount <= 0) return;
    Player& p = players_[seat];
    for (int k = 0; k < amount; ++k) {
        if (p.hasGeneral(GeneralId::ZhouTai) && !p.buquCards.empty()) {
            // Prefer removing a duplicate rank card first so 1 Peach rescues Zhou Tai cleanly!
            int dropIdx = static_cast<int>(p.buquCards.size()) - 1;
            for (int i = static_cast<int>(p.buquCards.size()) - 1; i >= 0; --i) {
                bool dup = false;
                for (int j = 0; j < static_cast<int>(p.buquCards.size()); ++j) {
                    if (i != j && p.buquCards[i].rank == p.buquCards[j].rank) { dup = true; break; }
                }
                if (dup) { dropIdx = i; break; }
            }
            Card dropped = p.buquCards[dropIdx];
            discardCard(dropped);
            p.buquCards.erase(p.buquCards.begin() + dropIdx);
            if (p.hp < p.maxHp) p.hp++;
            addLog(actorZh(seat) + "【不屈】移除 " + formatCardShort(dropped, Lang::ZH),
                   actorEn(seat) + " [Unyielding] removes " + formatCardShort(dropped, Lang::EN), seat);
        } else if (p.hp < p.maxHp) {
            p.hp++;
        }
    }
}

void GameEngine::triggerZhangJiaoThunder(int zjSeat, int preferredTarget) {
    if (zjSeat < 0 || zjSeat >= numPlayers() || !players_[zjSeat].alive ||
        !players_[zjSeat].hasGeneral(GeneralId::ZhangJiao)) return;
    if (players_[zjSeat].isHuman) {
        PendingResolution lj{};
        lj.type = PendingResolution::Type::LeiJiChoice;
        lj.sourceSeat = zjSeat;
        lj.targetSeat = preferredTarget;
        resStack_.push_back(lj);
        return;
    }
    int tgt = -1;
    float bestScore = -1e9f;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == zjSeat || !players_[i].alive) continue;
        float sc = hostilityScore(zjSeat, i);
        if (i == preferredTarget && sc > 0.0f) sc += 0.25f;
        if (sc > bestScore) { bestScore = sc; tgt = i; }
    }
    if (tgt < 0 || bestScore <= 0.0f) return;
    Card lj = performJudgment(tgt, JudgeReason::Thunder, "雷击", "Thunder");
    if (lj.suit == Suit::Spade) {
        dealDamage(zjSeat, tgt, 2, DamageType::Thunder);
    } else {
        addLog(actorZh(zjSeat) + "【雷击】未命中", actorEn(zjSeat) + " [Thunder]: misses", zjSeat, tgt);
    }
}

void GameEngine::triggerGuZheng(int discardSeat) {
    if (turnDiscards_.empty()) return;
    std::vector<Card> dropped = turnDiscards_;
    turnDiscards_.clear();
    int zzSeat = -1;
    for (int i = 1; i < numPlayers(); ++i) {
        int s = (discardSeat + i) % numPlayers();
        if (players_[s].alive && players_[s].hasGeneral(GeneralId::ZhangZhaoZhangHong)) {
            zzSeat = s;
            break;
        }
    }
    if (zzSeat < 0 || !players_[discardSeat].alive) return;
    // Check which discarded cards are still in discardPile_
    std::vector<Card> reclaimed;
    for (const auto& dc : dropped) {
        for (int i = static_cast<int>(discardPile_.size()) - 1; i >= 0; --i) {
            if (discardPile_[i].id == dc.id) {
                reclaimed.push_back(discardPile_[i]);
                break;
            }
        }
    }
    if (reclaimed.empty()) return;
    bool friendly = isFriendlyGuess(zzSeat, discardSeat);
    // Optional skill: AI declines if only 1 card was discarded by an enemy (nets 0 cards)
    if (!players_[zzSeat].isHuman) {
        if (reclaimed.size() <= 1 && !friendly) return;
    } else {
        guzhengPendingCards_ = reclaimed;
        guzhengDiscardSeat_ = discardSeat;
        guzhengZzSeat_ = zzSeat;
        prompt_ = PendingPrompt{};
        prompt_.kind = PromptKind::SkillChoice;
        prompt_.skillPrompt = SkillPromptId::GuZheng;
        prompt_.playerSeat = zzSeat;
        prompt_.sourceSeat = discardSeat;
        prompt_.canSkip = true;
        prompt_.okLabelZh = "固 政";
        prompt_.okLabelEn = "Stabilize";
        prompt_.msgZh = "【固政】" + actorZh(discardSeat) + "弃置了" + std::to_string(reclaimed.size()) + "张牌，返还1张并获得其余" + std::to_string(reclaimed.size() - 1) + "张？";
        prompt_.msgEn = "[Stabilize] Return 1 of " + actorEn(discardSeat) + "'s " + std::to_string(reclaimed.size()) + " discard(s) & take rest?";
        return;
    }
    // Remove reclaimed cards from discardPile_
    for (const auto& dc : reclaimed) {
        for (int i = static_cast<int>(discardPile_.size()) - 1; i >= 0; --i) {
            if (discardPile_[i].id == dc.id) {
                discardPile_.erase(discardPile_.begin() + i);
                break;
            }
        }
    }
    int pickIdx = 0;
    int bestVal = aiCardKeepValue(*this, discardSeat, reclaimed[0]);
    for (int i = 1; i < static_cast<int>(reclaimed.size()); ++i) {
        int kv = aiCardKeepValue(*this, discardSeat, reclaimed[i]);
        if (friendly ? (kv > bestVal) : (kv < bestVal)) { bestVal = kv; pickIdx = i; }
    }
    Card back = reclaimed[pickIdx];
    reclaimed.erase(reclaimed.begin() + pickIdx);
    players_[discardSeat].hand.push_back(back);
    for (const auto& keep : reclaimed) players_[zzSeat].hand.push_back(keep);
    addLog(actorZh(zzSeat) + "【固政】返还 " + actorZh(discardSeat) + " " + formatCardShort(back, Lang::ZH) + "，获得其余" + std::to_string(reclaimed.size()) + "张弃牌！",
           actorEn(zzSeat) + " [Stabilize]: returns " + formatCardShort(back, Lang::EN) + " to " + actorEn(discardSeat) + ", claims " + std::to_string(reclaimed.size()) + "!",
           zzSeat, discardSeat);
}

void GameEngine::pushNullifyCheck(PendingResolution::NullifyAction action, int targetSeat,
                                  const Card& trickCard, int sourceSeat, int targetSeat2) {
    PendingResolution nr{};
    nr.type = PendingResolution::Type::NullifyCheck;
    nr.nullifyAction = action;
    nr.sourceSeat = sourceSeat;
    nr.targetSeat = targetSeat;
    nr.targetSeat2 = targetSeat2;
    nr.card = trickCard;
    nr.nullifyRound = 0;
    nr.nullifyCursor = 0;
    nr.nullifyLastSeat = -1;
    nr.nullifyCancelled = false;
    nr.nullifyPlayedThisRound = false;
    resStack_.push_back(nr);
}

void GameEngine::applyNullificationPlay(int s, int nullIdx, PendingResolution& nr) {
    int n = numPlayers();
    Player& p = players_[s];
    bool isCounter = nr.nullifyCancelled;
    Card nc = removeHandCard(s, nullIdx);
    bool usedKanPo = (nc.kind != CardKind::Nullification);
    discardCard(nc);
    pushTableCard(nc);

    // Animate Nullification toward the trick caster (or previous nullifier on counter-nullify; fallback to targetSeat for delayed tricks)
    int animTo = (nr.nullifyLastSeat >= 0) ? nr.nullifyLastSeat
               : (nr.sourceSeat >= 0 ? nr.sourceSeat : nr.targetSeat);
    emitCardPass(s, animTo, nc, false, true);
    nr.nullifyLastSeat = s;
    nr.nullifyCancelled = !nr.nullifyCancelled;
    nr.nullifyPlayedThisRound = true;

    const char* trickZh = cardInfo(nr.card.kind).nameZh;
    const char* trickEn = cardInfo(nr.card.kind).nameEn;
    const std::string tgtZh = (nr.targetSeat >= 0 && nr.targetSeat < n) ? generalDef(players_[nr.targetSeat].general).nameZh : "";
    const std::string tgtEn = (nr.targetSeat >= 0 && nr.targetSeat < n) ? generalDef(players_[nr.targetSeat].general).nameEn : "";
    std::string actZh = generalDef(p.general).nameZh;
    std::string actEn = generalDef(p.general).nameEn;
    std::string tagZh = usedKanPo ? "【看破】" : "";
    std::string tagEn = usedKanPo ? " [See Through]" : "";
    if (!isCounter) {
        addLog(actZh + tagZh + " 对 " + tgtZh + " 的【" + trickZh + "】打出【无懈可击】！",
               actEn + tagEn + " plays [Nullification] on " + tgtEn + "'s " + trickEn + "!", s, nr.targetSeat);
    } else {
        addLog(actZh + tagZh + " 打出反【无懈可击】，令【" + trickZh + "】重新生效！",
               actEn + tagEn + " counter-nullifies: " + trickEn + " resumes!", s, nr.targetSeat);
    }
    bool beneficialTrick = (nr.card.kind == CardKind::ExNihilo || nr.card.kind == CardKind::PeachGarden ||
                            nr.card.kind == CardKind::AmazingGrace);
    bool helpedTarget = isCounter ? beneficialTrick : !beneficialTrick;
    if (nr.targetSeat >= 0 && nr.targetSeat < n && s != nr.targetSeat) {
        recordActionBelief(s, nr.targetSeat, !helpedTarget, 2);
    }
    if (p.hasGeneral(GeneralId::HuangYueying)) {
        drawCards(s, 1);
        addLog(actorZh(s) + "【集智】摸1张牌", actorEn(s) + " [Wisdom]: draws 1", s);
    }
}

void GameEngine::passLightningToNext(int fromSeat, const Card& dc) {
    int n = numPlayers();
    int next = (fromSeat + 1) % n;
    for (int tries = 0; tries < n; ++tries) {
        if (players_[next].alive) {
            bool blocked = (dc.isBlack() && players_[next].hasGeneral(GeneralId::JiaXu));
            bool hasLightning = false;
            for (const auto& jc : players_[next].judgeZone) {
                if (jc.kind == CardKind::Lightning) { hasLightning = true; break; }
            }
            if (!blocked && !hasLightning) break;
        }
        next = (next + 1) % n;
    }
    if (next == fromSeat) {
        // Push to bottom of judgeZone (front) so any remaining Indulgence/SupplyShortage above still judges!
        players_[next].judgeZone.insert(players_[next].judgeZone.begin(), dc);
        lightningPassedToSelf_ = true;
    } else {
        players_[next].judgeZone.push_back(dc);
    }
    addLog("【闪电】传给 " + actorZh(next),
           "Lightning passes to " + actorEn(next), fromSeat, next);
}

void GameEngine::beginTurn(int seat) {
    if (state_ != GameState::Playing) return;
    currentSeat_ = seat;
    ++turnCount_;
    lightningPassedToSelf_ = false;
    endPhaseDone_ = false;
    shensuAsked_ = false;
    shensu2Asked_ = false;
    drawSkillAskedMask_ = 0;
    haoshiActiveThisTurn_ = false;
    jushouAsked_ = false;
    benghuaiAsked_ = false;
    huashenStartAsked_ = false;
    huashenEndAsked_ = false;
    huashenPreviewIdx_ = 0;
    qiaobianDiscardAsked_ = false;
    fangquanTarget_ = -1;
    fangquanDropAsked_ = false;
    Player& p = players_[seat];

    // Flipped (CaoRen / CaoPi): flip back and skip entire turn
    if (p.flipped) {
        p.flipped = false;
        addLog(std::string(generalDef(p.general).nameZh) + "翻回正面，跳过本回合",
               std::string(generalDef(p.general).nameEn) + " flips back, skipping turn", seat);
        advanceToNextAliveTurn();
        return;
    }

    // Reset per-turn flags
    p.slashesUsed = 0;
    p.slashLimit = 1;
    p.wineActive = false;
    p.wineUsedThisTurn = false;
    p.luoyiActive = false;
    p.tianyiWon = false;
    p.shuangxiongActive = false;
    p.rendeGiven = 0;
    p.zhihengUsed = false;
    p.qingnangUsed = false;
    p.lijianUsed = false;
    p.fanjianUsed = false;
    p.jieyinUsed = false;
    p.qiangxiUsed = false;
    p.tiaoxinUsed = false;
    p.dimengUsed = false;
    p.tianyiUsed = false;
    p.quhuUsed = false;
    p.slashPlayedThisTurn = false;
    p.playedCardThisTurn = false;
    judgeSkipDraw_ = false;
    judgeSkipPlay_ = false;

    phase_ = TurnPhase::Start;
}

void GameEngine::runStartPhase() {
    Player& p = players_[currentSeat_];

    // ZuoCi 化身: smart incarnation selection (human prompt to cycle/pick or keep, AI auto-picks)
    if (p.general == GeneralId::ZuoCi && !p.skillDisabled && !p.zuociPool.empty()) {
        if (p.isHuman && !huashenStartAsked_ && p.zuociPool.size() >= 2) {
            huashenStartAsked_ = true;
            huashenPreviewIdx_ = 0;
            for (size_t k = 0; k < p.zuociPool.size(); ++k) {
                if (p.zuociPool[k] == p.zuociMask) {
                    huashenPreviewIdx_ = static_cast<int>((k + 1) % p.zuociPool.size());
                    break;
                }
            }
            GeneralId nextMask = p.zuociPool[huashenPreviewIdx_];
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::HuaShenPick;
            prompt_.playerSeat = currentSeat_;
            prompt_.sourceSeat = 0; // 0 = Start Phase
            prompt_.canSkip = true;
            prompt_.okLabelZh = std::string("选:") + generalDef(nextMask).nameZh;
            prompt_.okLabelEn = std::string("-> ") + generalDef(nextMask).nameEn;
            if (p.zuociPool.size() > 2) {
                prompt_.altLabelZh = "换下个";
                prompt_.altLabelEn = "Next";
            }
            prompt_.msgZh = "【化身】当前：" + std::string(generalDef(p.zuociMask).nameZh) + " -> 候选：" + generalDef(nextMask).nameZh +
                            "（" + generalDef(nextMask).skillNameZh + "）[" + std::to_string(huashenPreviewIdx_ + 1) + "/" + std::to_string(p.zuociPool.size()) + "]";
            prompt_.msgEn = "[Incarnate] Cur: " + std::string(generalDef(p.zuociMask).nameEn) + " -> " + generalDef(nextMask).nameEn +
                            " [" + std::to_string(huashenPreviewIdx_ + 1) + "/" + std::to_string(p.zuociPool.size()) + "]";
            return;
        }
        if (!p.isHuman) {
            GeneralId picked = aiPickZuoCiMask(currentSeat_);
            setZuoCiMask(currentSeat_, picked);
            addLog("左慈【化身】获得 " + std::string(generalDef(p.zuociMask).nameZh) + " 技能",
                   "Zuo Ci [Incarnate]: " + std::string(generalDef(p.zuociMask).nameEn), currentSeat_);
            if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return;
        }
    }

    // ZhugeLiang / Awakened JiangWei 观星: smart deck-top stacking (self judge, self draw, next seat judge/draw)
    if (p.hasGeneral(GeneralId::ZhugeLiang) || (p.hasGeneral(GeneralId::JiangWei) && p.awakened)) {
        aiRunGuanXing(currentSeat_);
    }

    // SunCe 魂姿 awakening at 1 HP
    if (p.hasGeneral(GeneralId::SunCe) && !p.awakened && p.hp == 1) {
        p.awakened = true;
        p.maxHp = std::max(1, p.maxHp - 1);
        if (p.hp > p.maxHp) p.hp = p.maxHp;
        addLog(actorZh(currentSeat_) + "觉醒【魂姿】减1上限，获得【英姿】【英魂】！",
               actorEn(currentSeat_) + " awakens [Spirit] (-1 max HP, gains [Heroic] & [Hero Soul])!", currentSeat_);
    }

    // DengAi 凿险 awakening at >= 3 Fields (-1 maxHp, unlocks 急袭)
    if (p.hasGeneral(GeneralId::DengAi) && !p.awakened && p.tianCards.size() >= 3) {
        p.awakened = true;
        p.maxHp = std::max(1, p.maxHp - 1);
        if (p.hp > p.maxHp) p.hp = p.maxHp;
        addLog(actorZh(currentSeat_) + "觉醒【凿险】减1上限获得【急袭】！",
               actorEn(currentSeat_) + " awakens [Blaze Trail] (-1 max HP, gains [Rapid Raid])!", currentSeat_);
    }

    // JiangWei 志继 awakening at 0 hand cards
    if (p.hasGeneral(GeneralId::JiangWei) && !p.awakened && p.hand.empty()) {
        p.awakened = true;
        p.maxHp = std::max(1, p.maxHp - 1);
        if (p.hp > p.maxHp) p.hp = p.maxHp;
        bool canHeal = (p.hp < p.maxHp);
        if (p.isHuman && canHeal) {
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::ZhiJi;
            prompt_.playerSeat = currentSeat_;
            prompt_.canSkip = false;
            prompt_.okLabelZh = "回1血";
            prompt_.okLabelEn = "+1 HP";
            prompt_.altLabelZh = "摸2牌";
            prompt_.altLabelEn = "+2 Cards";
            prompt_.msgZh = "【志继】觉醒！减1上限并获得【观星】，选择回复1点体力或摸2张牌：";
            prompt_.msgEn = "[Legacy] Awakened! Choose +1 HP or draw 2 cards:";
            return;
        }
        if (canHeal) {
            healPlayer(currentSeat_, 1);
            addLog(actorZh(currentSeat_) + "觉醒【志继】减1上限获【观星】，回复1点体力！",
                   actorEn(currentSeat_) + " awakens [Legacy] (-1 max HP, gains [Stargaze], +1 HP)!", currentSeat_);
        } else {
            drawCards(currentSeat_, 2);
            addLog(actorZh(currentSeat_) + "觉醒【志继】减1上限获【观星】，摸2张牌！",
                   actorEn(currentSeat_) + " awakens [Legacy] (-1 max HP, gains [Stargaze], +2 cards)!", currentSeat_);
        }
    }

    // ZhenJi 洛神: draw while judging Black (no artificial 4-card cap)
    if (p.hasGeneral(GeneralId::ZhenJi)) {
        int drew = 0;
        for (int tries = 0; tries < 20; ++tries) {
            Card j = performJudgment(currentSeat_, JudgeReason::Goddess, "洛神", "Goddess", false);
            if (j.isBlack()) {
                p.hand.push_back(j);
                ++drew;
            } else {
                discardCard(j);
                break;
            }
        }
        if (drew > 0) {
            addLog(actorZh(currentSeat_) + "【洛神】获得" + std::to_string(drew) + "张黑牌",
                   actorEn(currentSeat_) + " [Goddess]: +" + std::to_string(drew) + " black cards", currentSeat_);
        }
    }

    // SunJian / Awakened SunCe 英魂 (Human prompt OR SmartAI)
    if ((p.hasGeneral(GeneralId::SunJian) || (p.hasGeneral(GeneralId::SunCe) && p.awakened)) && p.hp < p.maxHp) {
        int lost = p.maxHp - p.hp;
        if (p.isHuman) {
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != currentSeat_ && players_[i].alive) vt.push_back(i);
            }
            if (!vt.empty()) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::YingHun;
                prompt_.playerSeat = currentSeat_;
                prompt_.minTargets = 1;
                prompt_.maxTargets = 1;
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "摸" + std::to_string(lost) + "弃1";
                prompt_.okLabelEn = "Draw " + std::to_string(lost);
                if (lost > 1) {
                    prompt_.altLabelZh = "摸1弃" + std::to_string(lost);
                    prompt_.altLabelEn = "Drop " + std::to_string(lost);
                }
                prompt_.msgZh = "【英魂】选1名角色：摸" + std::to_string(lost) + "弃1" + (lost > 1 ? " 或 摸1弃" + std::to_string(lost) : "");
                prompt_.msgEn = "[Hero Soul] Pick 1 target (draw/drop " + std::to_string(lost) + ")";
                return;
            }
        }
        bool drawMode = true;
        int tgt = aiPickSunJianTarget(currentSeat_, lost, drawMode);
        if (tgt >= 0) {
            int toDraw = drawMode ? lost : 1;
            int toDrop = drawMode ? 1 : lost;
            drawCards(tgt, toDraw);
            std::string dropZh, dropEn;
            int dropped = 0;
            for (int d = 0; d < toDrop && !players_[tgt].hand.empty(); ++d) {
                int worst = 0, worstKv = aiCardKeepValue(*this, tgt, players_[tgt].hand[0]);
                for (int k = 1; k < static_cast<int>(players_[tgt].hand.size()); ++k) {
                    int kv = aiCardKeepValue(*this, tgt, players_[tgt].hand[k]);
                    if (kv < worstKv) { worstKv = kv; worst = k; }
                }
                Card dc = removeHandCard(tgt, worst, true);
                discardCard(dc);
                if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                dropZh += formatCardShort(dc, Lang::ZH);
                dropEn += formatCardShort(dc, Lang::EN);
                ++dropped;
            }
            if (dropped > 0 && tgt != currentSeat_) onLoseCardOffTurn(tgt);
            recordActionBelief(currentSeat_, tgt, !drawMode, 2);
            addLog(actorZh(currentSeat_) + "【英魂】令" +
                   actorZh(tgt) + "摸" + std::to_string(toDraw) + "弃" + std::to_string(dropped) +
                   (dropped > 0 ? "（" + dropZh + "）" : ""),
                   actorEn(currentSeat_) + " [Hero Soul]: " +
                   actorEn(tgt) + " draws " + std::to_string(toDraw) + ", drops " + std::to_string(dropped) +
                   (dropped > 0 ? " (" + dropEn + ")" : ""), currentSeat_, tgt);
        }
    }

    phase_ = TurnPhase::Judge;
}

void GameEngine::runJudgePhase() {
    Player& p = players_[currentSeat_];

    // XiahouYuan 神速: skip Judge & Draw phases for a range-free virtual Slash on any hero
    if (p.alive && p.hasGeneral(GeneralId::XiahouYuan) && !shensuAsked_) {
        if (p.isHuman) {
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i == currentSeat_ || !players_[i].alive) continue;
                if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
                vt.push_back(i);
            }
            if (!vt.empty()) {
                shensuAsked_ = true;
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::ShenSu;
                prompt_.playerSeat = currentSeat_;
                prompt_.minTargets = 1;
                prompt_.maxTargets = 1;
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "神 速";
                prompt_.okLabelEn = "Godspeed";
                prompt_.msgZh = "【神速】跳过判定与摸牌，选1目标视为无距离【杀】？";
                prompt_.msgEn = "[Godspeed] Skip Judge & Draw for a range-free Slash?";
                return;
            }
        }
        int bestTgt = -1;
        float bestSc = -1e9f;
        for (int i = 0; i < numPlayers(); ++i) {
            if (i == currentSeat_ || !players_[i].alive) continue;
            if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
            float sc = hostilityScore(currentSeat_, i);
            if (players_[i].hp <= 1) sc += 3.0f;
            if (distance(currentSeat_, i) > attackRange(currentSeat_)) sc += 1.0f;
            if (sc > bestSc) { bestSc = sc; bestTgt = i; }
        }
        bool hasDelay = !p.judgeZone.empty();
        bool wantsShenSu = (bestTgt >= 0) && (hasDelay || bestSc >= 4.0f || (players_[bestTgt].hp <= 2 && bestSc >= 1.5f));
        if (wantsShenSu) {
            judgeSkipDraw_ = true;
            phase_ = TurnPhase::Play; // Advance phase BEFORE Slash so resumePendingResolution never re-enters Judge!
            Card vSlash{0, CardKind::Slash, Suit::None, 1};
            addLog(actorZh(currentSeat_) + "发动【神速】跳过判定与摸牌，视为无距离【杀】！",
                   actorEn(currentSeat_) + " [Godspeed]: skips Judge & Draw for range-free Slash!", currentSeat_, bestTgt);
            executeSlash(currentSeat_, vSlash, bestTgt, true);
            if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return;
            if (!p.alive) { advanceToNextAliveTurn(); return; }
            enterPlayPhase();
            return;
        }
    }

    // Process judgeZone in LIFO order (authentic Sanguosha rule!)
    const int judgeSeat = currentSeat_;
    while (!p.judgeZone.empty() && p.alive && state_ == GameState::Playing &&
           resStack_.empty() && prompt_.kind == PromptKind::None &&
           phase_ == TurnPhase::Judge && currentSeat_ == judgeSeat) {
        if (lightningPassedToSelf_ && p.judgeZone.back().kind == CardKind::Lightning) break;
        Card dc = p.judgeZone.back();
        p.judgeZone.pop_back();
        pushNullifyCheck(PendingResolution::NullifyAction::JudgeDelayed, judgeSeat, dc, -1);
        resumePendingResolution();
        if (!resStack_.empty() || prompt_.kind != PromptKind::None ||
            phase_ != TurnPhase::Judge || currentSeat_ != judgeSeat) return;
    }

    if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None ||
        phase_ != TurnPhase::Judge || currentSeat_ != judgeSeat) return;
    if (!p.alive) {
        advanceToNextAliveTurn();
        return;
    }
    if (judgeSkipDraw_) {
        phase_ = judgeSkipPlay_ ? TurnPhase::Discard : TurnPhase::Play;
        if (phase_ == TurnPhase::Play) enterPlayPhase();
        else enterDiscardPhase();
        return;
    }

    phase_ = TurnPhase::Draw;
    runDrawPhase();
    if (state_ != GameState::Playing || !p.alive || !resStack_.empty() || prompt_.kind != PromptKind::None) return;
    if (judgeSkipPlay_) {
        enterDiscardPhase();
    } else {
        enterPlayPhase();
    }
}

void GameEngine::runDrawPhase() {
    Player& p = players_[currentSeat_];
    int drawN = 2;

    // ZhouYu / Awakened SunCe 英姿: draw +1
    if (p.hasGeneral(GeneralId::ZhouYu) || (p.hasGeneral(GeneralId::SunCe) && p.awakened)) {
        drawN += 1;
        if (drawSkillAskedMask_ == 0) {
            addLog(actorZh(currentSeat_) + "发动【英姿】多摸1张牌", actorEn(currentSeat_) + " [Heroic]: +1 draw", currentSeat_);
        }
    }

    // LuSu 好施: OPTIONAL +2 draw (if >5 hand, give half to lowest-hand hero)
    if (p.hasGeneral(GeneralId::LuSu) && !(drawSkillAskedMask_ & 16)) {
        drawSkillAskedMask_ |= 16;
        if (p.isHuman) {
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::HaoShi;
            prompt_.playerSeat = currentSeat_;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "好 施";
            prompt_.okLabelEn = "Generosity";
            prompt_.msgZh = "【好施】多摸2张牌(摸牌后若超5张须分一半给手牌最少者)？";
            prompt_.msgEn = "[Generosity] Draw +2 cards (if >5 hand, give half to lowest)?";
            return;
        }
        bool willSplit = (static_cast<int>(p.hand.size()) + drawN + 2 > 5);
        int ally = willSplit ? aiPickHaoShiAlly(currentSeat_) : -1;
        bool wantsHaoShi = !willSplit || (ally >= 0 && isFriendlyGuess(currentSeat_, ally));
        if (wantsHaoShi) {
            haoshiActiveThisTurn_ = true;
            addLog(actorZh(currentSeat_) + "发动【好施】多摸2张牌", actorEn(currentSeat_) + " [Generosity]: +2 draw", currentSeat_);
        }
    }
    if (haoshiActiveThisTurn_) {
        drawN += 2;
    }

    // MengHuo 再起: if wounded, reveal `lost` cards; Hearts heal 1 HP, rest go to hand
    if (p.hasGeneral(GeneralId::MengHuo) && p.hp < p.maxHp && !(drawSkillAskedMask_ & 1)) {
        int lost = p.maxHp - p.hp;
        if (p.isHuman) {
            drawSkillAskedMask_ |= 1;
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::ZaiQi;
            prompt_.playerSeat = currentSeat_;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "发 动";
            prompt_.okLabelEn = "Use";
            prompt_.msgZh = "【再起】跳过摸牌，亮出" + std::to_string(lost) + "张牌(红桃回血，其余收入手牌)？";
            prompt_.msgEn = "[Rise Again] Skip draw, reveal " + std::to_string(lost) + " (Hearts heal)?";
            return;
        }
        if (lost >= 2) {
            int healed = 0, kept = 0;
            std::string revZh, revEn;
            for (int k = 0; k < lost; ++k) {
                Card c = drawOneCard();
                pushTableCard(c);
                if (!revZh.empty()) { revZh += "、"; revEn += ", "; }
                revZh += formatCardShort(c, Lang::ZH);
                revEn += formatCardShort(c, Lang::EN);
                if (c.suit == Suit::Heart) {
                    healPlayer(currentSeat_, 1);
                    discardCard(c);
                    ++healed;
                } else {
                    p.hand.push_back(c);
                    ++kept;
                }
            }
            addLog(actorZh(currentSeat_) + "发动【再起】亮出(" + revZh + ")：回" + std::to_string(healed) + "血，收" + std::to_string(kept) + "牌！",
                   actorEn(currentSeat_) + " [Rise Again] reveals (" + revEn + "): +" + std::to_string(healed) + " HP, +" + std::to_string(kept) + " cards!",
                   currentSeat_);
            return;
        }
    }

    // YanLiangWenChou 双雄: judge & keep card instead of Draw; opposite-color cards = Duel this turn
    if (p.hasGeneral(GeneralId::YanLiangWenChou) && !(drawSkillAskedMask_ & 2)) {
        if (p.isHuman) {
            drawSkillAskedMask_ |= 2;
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::ShuangXiong;
            prompt_.playerSeat = currentSeat_;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "发 动";
            prompt_.okLabelEn = "Use";
            prompt_.msgZh = "【双雄】跳过摸牌，判定并收入手牌，本回合异色手牌当【决斗】？";
            prompt_.msgEn = "[Twin Heroes] Skip draw, judge & keep card (opposite color = Duel)?";
            return;
        }
        if (p.hand.size() >= 2) {
            Card j = performJudgment(currentSeat_, JudgeReason::ShuangXiong, "双雄", "Twin Heroes", false);
            p.hand.push_back(j);
            p.shuangxiongActive = true;
            p.shuangxiongRed = j.isRed();
            addLog(actorZh(currentSeat_) + "发动【双雄】获得" + formatCardShort(j, Lang::ZH) + "，本回合" +
                   std::string(p.shuangxiongRed ? "黑色" : "红色") + "手牌当【决斗】！",
                   actorEn(currentSeat_) + " [Twin Heroes]: keeps " + formatCardShort(j, Lang::EN) + ", " +
                   std::string(p.shuangxiongRed ? "Black" : "Red") + " hand = Duel!", currentSeat_);
            return;
        }
    }

    // ZhangHe 巧变 (Draw): discard 1 hand card to skip Draw & steal 1 hand card from up to 2 foes
    if (p.hasGeneral(GeneralId::ZhangHe) && !p.hand.empty() && !(drawSkillAskedMask_ & 32)) {
        if (p.isHuman) {
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != currentSeat_ && players_[i].alive && !players_[i].hand.empty()) vt.push_back(i);
            }
            if (!vt.empty()) {
                drawSkillAskedMask_ |= 32;
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::QiaoBianDraw;
                prompt_.playerSeat = currentSeat_;
                prompt_.minCards = 1;
                prompt_.maxCards = 1;
                prompt_.minTargets = 1;
                prompt_.maxTargets = std::min(2, static_cast<int>(vt.size()));
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "巧 变";
                prompt_.okLabelEn = "Adapt";
                prompt_.msgZh = "【巧变】弃1张手牌跳过摸牌，选1-2名角色各偷1张手牌？";
                prompt_.msgEn = "[Adaptable] Drop 1 hand card to skip Draw & steal from 1-2 targets?";
                return;
            }
        } else if (p.hand.size() >= 2) {
            auto targets = aiPickZhangLiaoTargets(currentSeat_);
            if (targets.size() >= 2) {
                int worst = 0, worstKv = aiCardKeepValue(*this, currentSeat_, p.hand[0]);
                for (int i = 1; i < static_cast<int>(p.hand.size()); ++i) {
                    int kv = aiCardKeepValue(*this, currentSeat_, p.hand[i]);
                    if (kv < worstKv) { worstKv = kv; worst = i; }
                }
                Card dropped = removeHandCard(currentSeat_, worst);
                discardCard(dropped);
                std::string tgtZh, tgtEn;
                for (int t : targets) {
                    if (players_[t].alive && !players_[t].hand.empty()) {
                        int idx = static_cast<int>(rng_() % players_[t].hand.size());
                        p.hand.push_back(removeHandCard(t, idx));
                        recordActionBelief(currentSeat_, t, true, 1);
                        if (!tgtZh.empty()) { tgtZh += "、"; tgtEn += ", "; }
                        tgtZh += actorZh(t);
                        tgtEn += actorEn(t);
                    }
                }
                addLog(actorZh(currentSeat_) + "发动【巧变】弃" + formatCardShort(dropped, Lang::ZH) + "，偷取 " + tgtZh + " 各1张手牌！",
                       actorEn(currentSeat_) + " [Adaptable] drops " + formatCardShort(dropped, Lang::EN) + ", steals from " + tgtEn + "!", currentSeat_);
                return;
            }
        }
    }

    // ZhangLiao 突袭: steal 1 card from up to 2 targets
    if (p.hasGeneral(GeneralId::ZhangLiao) && !(drawSkillAskedMask_ & 4)) {
        if (p.isHuman) {
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != currentSeat_ && players_[i].alive && !players_[i].hand.empty()) vt.push_back(i);
            }
            if (!vt.empty()) {
                drawSkillAskedMask_ |= 4;
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::TuXi;
                prompt_.playerSeat = currentSeat_;
                prompt_.minTargets = 1;
                prompt_.maxTargets = std::min(2, static_cast<int>(vt.size()));
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "突 袭";
                prompt_.okLabelEn = "Raid";
                prompt_.msgZh = "【突袭】跳过摸牌，选1-2名有手牌的角色各偷1张？";
                prompt_.msgEn = "[Raid] Skip draw, pick 1-2 targets to steal 1 hand card each?";
                return;
            }
        }
        auto targets = aiPickZhangLiaoTargets(currentSeat_);
        if (!targets.empty()) {
            std::string tgtZh, tgtEn;
            for (int t : targets) {
                int idx = static_cast<int>(rng_() % players_[t].hand.size());
                Card stolen = removeHandCard(t, idx);
                p.hand.push_back(stolen);
                recordActionBelief(currentSeat_, t, true, 1);
                if (!tgtZh.empty()) { tgtZh += "、"; tgtEn += ", "; }
                tgtZh += actorZh(t);
                tgtEn += actorEn(t);
            }
            addLog(actorZh(currentSeat_) + "发动【突袭】从 " + tgtZh + " 偷取手牌",
                   actorEn(currentSeat_) + " [Raid]: steals from " + tgtEn, currentSeat_);
            return;
        }
    }

    // XuChu 裸衣: draw 1 fewer card for +1 Slash/Duel damage this turn
    if (p.hasGeneral(GeneralId::XuChu) && !(drawSkillAskedMask_ & 8)) {
        if (p.isHuman) {
            drawSkillAskedMask_ |= 8;
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::LuoYi;
            prompt_.playerSeat = currentSeat_;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "裸 衣";
            prompt_.okLabelEn = "Bare Chest";
            prompt_.msgZh = "【裸衣】少摸1张牌，本回合【杀】与【决斗】伤害+1？";
            prompt_.msgEn = "[Bare Chest] Draw 1 fewer card for +1 Slash/Duel damage?";
            return;
        }
        bool hasPlayableOffense = false;
        bool hasSafety = (p.hp >= 2);
        for (const auto& c : p.hand) {
            if (c.kind == CardKind::Peach || c.kind == CardKind::Dodge) hasSafety = true;
            if ((c.isSlash() || c.kind == CardKind::Duel) && aiPickBestTarget(*this, currentSeat_, c) >= 0) {
                hasPlayableOffense = true;
            }
        }
        if (hasPlayableOffense && hasSafety) {
            drawN = std::max(1, drawN - 1);
            p.luoyiActive = true;
            addLog(actorZh(currentSeat_) + "发动【裸衣】本回合杀/决斗伤害+1", actorEn(currentSeat_) + " [Bare Chest]: +1 Slash/Duel dmg", currentSeat_);
        }
    }

    drawCards(currentSeat_, drawN);
    addLog(actorZh(currentSeat_) + " 摸了" + std::to_string(drawN) + "张牌",
           actorEn(currentSeat_) + " draws " + std::to_string(drawN) + " card(s)", currentSeat_);

    // LuSu 好施 split if >5 (human picks exact cards & fewest-hand recipient; AI uses SmartAI)
    if (haoshiActiveThisTurn_ && p.hand.size() > 5) {
        int giveN = static_cast<int>(p.hand.size()) / 2;
        if (p.isHuman) {
            int minHand = 9999;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != currentSeat_ && players_[i].alive) {
                    minHand = std::min(minHand, static_cast<int>(players_[i].hand.size()));
                }
            }
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != currentSeat_ && players_[i].alive && static_cast<int>(players_[i].hand.size()) == minHand) {
                    vt.push_back(i);
                }
            }
            if (!vt.empty()) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::HaoShiSplit;
                prompt_.playerSeat = currentSeat_;
                prompt_.minCards = giveN;
                prompt_.maxCards = giveN;
                prompt_.minTargets = 1;
                prompt_.maxTargets = 1;
                prompt_.canSkip = false;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "交出" + std::to_string(giveN) + "牌";
                prompt_.okLabelEn = "Give " + std::to_string(giveN);
                prompt_.msgZh = "【好施】手牌>5，请选" + std::to_string(giveN) + "张手牌交给手牌最少角色：";
                prompt_.msgEn = "[Generosity] Hand > 5: pick " + std::to_string(giveN) + " card(s) + fewest-hand hero:";
                return;
            }
        }
        int ally = aiPickHaoShiAlly(currentSeat_);
        if (ally >= 0) {
            auto giveIdxs = aiPickHaoShiCards(currentSeat_, ally, giveN);
            int given = 0;
            for (int idx : giveIdxs) {
                if (idx >= 0 && idx < static_cast<int>(p.hand.size())) {
                    Card c = removeHandCard(currentSeat_, idx);
                    players_[ally].hand.push_back(c);
                    ++given;
                }
            }
            if (given > 0) {
                recordActionBelief(currentSeat_, ally, false, 1);
                addLog(actorZh(currentSeat_) + "【好施】将" + std::to_string(given) + "张手牌交给 " + actorZh(ally),
                       actorEn(currentSeat_) + " [Generosity]: gives " + std::to_string(given) + " cards to " + actorEn(ally),
                       currentSeat_, ally);
            }
        }
    }
}

void GameEngine::enterPlayPhase() {
    phase_ = TurnPhase::Play;
    Player& p = players_[currentSeat_];
    // XiahouYuan 神速 phase-2: discard 1 equip (hand or equipped) to skip Play Phase for a range-free virtual Slash
    if (p.alive && p.hasGeneral(GeneralId::XiahouYuan) && !shensu2Asked_) {
        bool hasEquip = (p.totalEquips() > 0);
        if (!hasEquip) {
            for (const auto& c : p.hand) if (c.category() >= CardCat::Weapon) { hasEquip = true; break; }
        }
        if (hasEquip) {
            shensu2Asked_ = true;
            if (p.isHuman) {
                std::vector<int> vt;
                for (int i = 0; i < numPlayers(); ++i) {
                    if (i == currentSeat_ || !players_[i].alive) continue;
                    if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
                    vt.push_back(i);
                }
                if (!vt.empty()) {
                    prompt_ = PendingPrompt{};
                    prompt_.kind = PromptKind::SkillChoice;
                    prompt_.skillPrompt = SkillPromptId::ShenSu2;
                    prompt_.playerSeat = currentSeat_;
                    prompt_.minCards = 1;
                    prompt_.maxCards = 1;
                    prompt_.minTargets = 1;
                    prompt_.maxTargets = 1;
                    prompt_.canSkip = true;
                    prompt_.validTargets = std::move(vt);
                    prompt_.okLabelZh = "神 速";
                    prompt_.okLabelEn = "Godspeed";
                    prompt_.msgZh = "【神速】弃1张装备牌跳过出牌阶段，对任意角色视为无距离【杀】？";
                    prompt_.msgEn = "[Godspeed 2] Drop 1 Equip to skip Play for range-free Slash?";
                    return;
                }
            } else if (p.hand.size() <= 2) {
                // AI uses ShenSu2 when it has a spare equip and an out-of-range low-HP enemy
                int equipIdx = -1;
                for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
                    if (p.hand[i].category() >= CardCat::Weapon) { equipIdx = i; break; }
                }
                int bestTgt = -1;
                float bestSc = -1e9f;
                for (int i = 0; i < numPlayers(); ++i) {
                    if (i == currentSeat_ || !players_[i].alive) continue;
                    if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
                    if (distance(currentSeat_, i) <= attackRange(currentSeat_)) continue;
                    float sc = hostilityScore(currentSeat_, i);
                    if (players_[i].hp <= 1) sc += 4.0f;
                    if (sc > bestSc) { bestSc = sc; bestTgt = i; }
                }
                if (equipIdx >= 0 && bestTgt >= 0 && bestSc >= 4.0f) {
                    Card eq = takeCardAtIndex(currentSeat_, equipIdx);
                    discardCard(eq);
                    Card vSlash{0, CardKind::Slash, Suit::None, 1};
                    addLog(actorZh(currentSeat_) + "发动【神速】弃置" + formatCardShort(eq, Lang::ZH) + "跳过出牌阶段，视为无距离【杀】！",
                           actorEn(currentSeat_) + " [Godspeed] drops " + formatCardShort(eq, Lang::EN) + ", skips Play for range-free Slash!", currentSeat_, bestTgt);
                    phase_ = TurnPhase::Discard;
                    executeSlash(currentSeat_, vSlash, bestTgt, true);
                    if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return;
                    if (!p.alive) { advanceToNextAliveTurn(); return; }
                    enterDiscardPhase();
                    return;
                }
            }
        }
    }
    if (p.isHuman) {
        prompt_ = PendingPrompt{};
        prompt_.kind = PromptKind::PlayPhase;
        prompt_.playerSeat = currentSeat_;
        prompt_.msgZh = "你的出牌阶段：选牌出牌或点结束";
        prompt_.msgEn = "Play Phase: play cards or End Turn";
    }
}

void GameEngine::enterDiscardPhase() {
    phase_ = TurnPhase::Discard;
    Player& p = players_[currentSeat_];
    // LuMeng 克己: if no Slash played this turn, skip Discard!
    if (p.hasGeneral(GeneralId::LuMeng) && !p.slashPlayedThisTurn) {
        addLog(actorZh(currentSeat_) + "发动【克己】跳过弃牌阶段", actorEn(currentSeat_) + " [Restraint]: skips Discard", currentSeat_);
        runEndPhase();
        return;
    }
    int limit = std::max(0, p.hp);
    // ZhangHe 巧变 (Discard): discard 1 hand card to skip Discard when overflow >= 2 (human prompted whenever overflow >= 1)
    if (p.hasGeneral(GeneralId::ZhangHe) && static_cast<int>(p.hand.size()) > limit && !qiaobianDiscardAsked_) {
        if (p.isHuman) {
            qiaobianDiscardAsked_ = true;
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::QiaoBianDiscard;
            prompt_.playerSeat = currentSeat_;
            prompt_.minCards = 1;
            prompt_.maxCards = 1;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "巧变跳过";
            prompt_.okLabelEn = "Adapt";
            prompt_.msgZh = "【巧变】弃1张手牌跳过弃牌阶段，或跳过正常弃牌？";
            prompt_.msgEn = "[Adaptable] Discard 1 hand card to skip Discard Phase, or Skip?";
            return;
        }
        if (static_cast<int>(p.hand.size()) > limit + 1) {
            int worst = 0, worstKv = aiCardKeepValue(*this, currentSeat_, p.hand[0]);
            for (int i = 1; i < static_cast<int>(p.hand.size()); ++i) {
                int kv = aiCardKeepValue(*this, currentSeat_, p.hand[i]);
                if (kv < worstKv) { worstKv = kv; worst = i; }
            }
            Card qbDrop = removeHandCard(currentSeat_, worst);
            discardCard(qbDrop);
            addLog(actorZh(currentSeat_) + "发动【巧变】弃 " + formatCardShort(qbDrop, Lang::ZH) + " 跳过弃牌阶段！",
                   actorEn(currentSeat_) + " [Adaptable]: discards " + formatCardShort(qbDrop, Lang::EN) + " to skip Discard!", currentSeat_);
            runEndPhase();
            return;
        }
    }
    if (static_cast<int>(p.hand.size()) <= limit) {
        runEndPhase();
        return;
    }
    if (p.isHuman) {
        int need = static_cast<int>(p.hand.size()) - limit;
        prompt_ = PendingPrompt{};
        prompt_.kind = PromptKind::DiscardPhase;
        prompt_.playerSeat = currentSeat_;
        prompt_.neededCount = need;
        prompt_.msgZh = "弃牌阶段：请弃置 " + std::to_string(need) + " 张牌";
        prompt_.msgEn = "Discard Phase: discard " + std::to_string(need) + " card(s)";
    }
}

void GameEngine::runEndPhase() {
    phase_ = TurnPhase::End;
    if (endPhaseDone_) {
        if (state_ == GameState::Playing) advanceToNextAliveTurn();
        return;
    }
    Player& p = players_[currentSeat_];

    // LiuShan 放权: discard 1 hand card in End Phase to grant the chosen ally an extra turn!
    if (p.alive && fangquanTarget_ >= 0 && fangquanTarget_ < numPlayers() && players_[fangquanTarget_].alive &&
        !p.hand.empty() && !fangquanDropAsked_) {
        fangquanDropAsked_ = true;
        if (p.isHuman) {
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::FangQuanDrop;
            prompt_.playerSeat = currentSeat_;
            prompt_.sourceSeat = fangquanTarget_;
            prompt_.minCards = 1;
            prompt_.maxCards = 1;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "弃牌放权";
            prompt_.okLabelEn = "Delegate";
            prompt_.msgZh = "【放权】弃置1张手牌，令 " + actorZh(fangquanTarget_) + " 获得额外回合？";
            prompt_.msgEn = "[Delegate] Discard 1 hand card to grant " + actorEn(fangquanTarget_) + " an extra turn?";
            return;
        }
        int worst = 0, wKv = aiCardKeepValue(*this, currentSeat_, p.hand[0]);
        for (int i = 1; i < static_cast<int>(p.hand.size()); ++i) {
            int kv = aiCardKeepValue(*this, currentSeat_, p.hand[i]);
            if (kv < wKv) { wKv = kv; worst = i; }
        }
        Card dc = removeHandCard(currentSeat_, worst);
        discardCard(dc);
        pushTableCard(dc);
        emitCardPass(currentSeat_, -1, dc);
        extraTurnSeat_ = fangquanTarget_;
        recordActionBelief(currentSeat_, fangquanTarget_, false, 3);
        addLog(actorZh(currentSeat_) + "【放权】弃置 " + formatCardShort(dc, Lang::ZH) + "，赐予 " +
               actorZh(fangquanTarget_) + " 额外回合！",
               actorEn(currentSeat_) + " [Delegate] discards " + formatCardShort(dc, Lang::EN) + ", grants " +
               actorEn(fangquanTarget_) + " an extra turn!", currentSeat_, fangquanTarget_);
        fangquanTarget_ = -1;
    }

    // CaoRen 据守: at turn end, draw 3 cards and flip face-down (skip next turn)
    if (p.alive && p.hasGeneral(GeneralId::CaoRen) && !p.flipped && !jushouAsked_) {
        if (p.isHuman) {
            jushouAsked_ = true;
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::JuShou;
            prompt_.playerSeat = currentSeat_;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "据 守";
            prompt_.okLabelEn = "Fortify";
            prompt_.msgZh = "【据守】摸3张牌并将武将牌翻面(跳过下回合)？";
            prompt_.msgEn = "[Fortify] Draw 3 cards & flip face-down (skip next turn)?";
            return;
        }
        if (p.hand.size() <= 2 || p.hp <= 2) {
            drawCards(currentSeat_, 3);
            p.flipped = true;
            addLog(actorZh(currentSeat_) + "发动【据守】摸3张牌并翻面！", actorEn(currentSeat_) + " [Fortify]: draws 3 & flips face-down!", currentSeat_);
        }
    }

    // DongZhuo 崩坏: if not lowest HP, choose to lose 1 HP or 1 max HP
    if (p.alive && p.hasGeneral(GeneralId::DongZhuo) && !benghuaiAsked_) {
        bool isLowest = true;
        for (const auto& o : players_) {
            if (o.alive && o.hp < p.hp) isLowest = false;
        }
        if (!isLowest) {
            benghuaiAsked_ = true;
            if (p.isHuman) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::BengHuai;
                prompt_.playerSeat = currentSeat_;
                prompt_.canSkip = false;
                prompt_.okLabelZh = "失1血";
                prompt_.okLabelEn = "-1 HP";
                prompt_.altLabelZh = "减1上限";
                prompt_.altLabelEn = "-1 MaxHP";
                prompt_.msgZh = "【崩坏】你不是体力最少角色，选择失去1点体力或1点体力上限：";
                prompt_.msgEn = "[Collapse] Not lowest HP: lose 1 HP or 1 max HP:";
                return;
            }
            if ((p.hp <= 2 || p.hp == p.maxHp) && p.maxHp > 1) {
                p.maxHp -= 1;
                if (p.hp > p.maxHp) p.hp = p.maxHp;
                addLog(actorZh(currentSeat_) + "【崩坏】失去1点体力上限 (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")",
                       actorEn(currentSeat_) + " [Collapse]: loses 1 max HP (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")", currentSeat_);
            } else {
                p.hp -= 1;
                addLog(actorZh(currentSeat_) + "【崩坏】失去1点体力 (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")",
                       actorEn(currentSeat_) + " [Collapse]: loses 1 HP (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")", currentSeat_);
                if (p.hp <= 0) {
                    handleDying(currentSeat_, -1);
                    if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return;
                }
            }
        }
    }

    // ZuoCi 化身: End Phase incarnation switch (human prompt to cycle/pick or keep, AI re-picks)
    if (p.alive && p.general == GeneralId::ZuoCi && !p.skillDisabled && p.zuociPool.size() >= 2 && !huashenEndAsked_) {
        huashenEndAsked_ = true;
        if (p.isHuman) {
            huashenPreviewIdx_ = 0;
            for (size_t k = 0; k < p.zuociPool.size(); ++k) {
                if (p.zuociPool[k] == p.zuociMask) {
                    huashenPreviewIdx_ = static_cast<int>((k + 1) % p.zuociPool.size());
                    break;
                }
            }
            GeneralId nextMask = p.zuociPool[huashenPreviewIdx_];
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::HuaShenPick;
            prompt_.playerSeat = currentSeat_;
            prompt_.sourceSeat = 1; // 1 = End Phase
            prompt_.canSkip = true;
            prompt_.okLabelZh = std::string("选:") + generalDef(nextMask).nameZh;
            prompt_.okLabelEn = std::string("-> ") + generalDef(nextMask).nameEn;
            if (p.zuociPool.size() > 2) {
                prompt_.altLabelZh = "换下个";
                prompt_.altLabelEn = "Next";
            }
            prompt_.msgZh = "【化身】结束阶段：当前 " + std::string(generalDef(p.zuociMask).nameZh) + " -> 候选：" + generalDef(nextMask).nameZh +
                            "（" + generalDef(nextMask).skillNameZh + "）[" + std::to_string(huashenPreviewIdx_ + 1) + "/" + std::to_string(p.zuociPool.size()) + "]";
            prompt_.msgEn = "[Incarnate] End: " + std::string(generalDef(p.zuociMask).nameEn) + " -> " + generalDef(nextMask).nameEn +
                            " [" + std::to_string(huashenPreviewIdx_ + 1) + "/" + std::to_string(p.zuociPool.size()) + "]";
            return;
        }
        GeneralId endMask = aiPickZuoCiMask(currentSeat_);
        if (endMask != p.zuociMask) {
            setZuoCiMask(currentSeat_, endMask);
            addLog("左慈回合结束【化身】切换为 " + std::string(generalDef(p.zuociMask).nameZh),
                   "Zuo Ci [Incarnate] end-phase switch -> " + std::string(generalDef(p.zuociMask).nameEn), currentSeat_);
            if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return;
        }
    }

    endPhaseDone_ = true;

    // DiaoChan 闭月: draw 1 at end
    if (p.alive && p.hasGeneral(GeneralId::DiaoChan)) {
        drawCards(currentSeat_, 1);
        addLog(actorZh(currentSeat_) + "发动【闭月】摸1张牌", actorEn(currentSeat_) + " [Moonlight]: draws 1", currentSeat_);
    }

    if (state_ == GameState::Playing) {
        advanceToNextAliveTurn();
    }
}

void GameEngine::advanceToNextAliveTurn() {
    prompt_ = PendingPrompt{};
    int n = numPlayers();
    if (extraTurnSeat_ >= 0 && extraTurnSeat_ < n && players_[extraTurnSeat_].alive) {
        int extra = extraTurnSeat_;
        extraTurnSeat_ = -1;
        if (normalNextSeat_ < 0) {
            normalNextSeat_ = (currentSeat_ + 1) % n;
        }
        beginTurn(extra);
        return;
    }
    extraTurnSeat_ = -1;
    int next = (normalNextSeat_ >= 0) ? normalNextSeat_ : ((currentSeat_ + 1) % n);
    normalNextSeat_ = -1;
    for (int i = 0; i < n; ++i) {
        if (players_[next].alive) {
            beginTurn(next);
            return;
        }
        next = (next + 1) % n;
    }
}

bool GameEngine::canPlayCardAsResponse(int seat, int handIdx, PromptKind kind) const {
    const Player& p = players_[seat];
    const Card* cp = cardAtIndex(seat, handIdx);
    if (!cp) return false;
    bool isHand = (handIdx >= 0 && handIdx < static_cast<int>(p.hand.size()));
    const Card& c = *cp;
    switch (kind) {
        case PromptKind::RespondDodge:
            if (!isHand) return false;
            if (c.kind == CardKind::Dodge) return true;
            if (p.hasGeneral(GeneralId::ZhaoYun) && c.isSlash()) return true;
            if (p.hasGeneral(GeneralId::ZhenJi) && effectiveIsBlack(seat, c)) return true;
            if (p.hasGeneral(GeneralId::YuJi) && effectiveSuit(seat, c) == Suit::Heart) return true;
            return false;
        case PromptKind::RespondSlash:
            if (isHand && c.isSlash()) return true;
            if (p.hasGeneral(GeneralId::GuanYu) && effectiveIsRed(seat, c)) return true;
            if (isHand && p.hasGeneral(GeneralId::ZhaoYun) && c.kind == CardKind::Dodge) return true;
            if (isHand && p.hasGeneral(GeneralId::YuJi) && effectiveSuit(seat, c) == Suit::Heart) return true;
            return false;
        case PromptKind::RespondPeach:
            if (isHand && c.kind == CardKind::Peach) return true;
            if (isHand && !resStack_.empty() && resStack_.back().type == PendingResolution::Type::DyingNextSaver &&
                seat == resStack_.back().dyingVictim &&
                (c.kind == CardKind::Wine || (p.hasGeneral(GeneralId::DongZhuo) && effectiveSuit(seat, c) == Suit::Spade))) return true;
            if (seat != currentSeat_ && p.hasGeneral(GeneralId::HuaTuo) && effectiveIsRed(seat, c)) return true;
            if (isHand && p.hasGeneral(GeneralId::YuJi) && effectiveSuit(seat, c) == Suit::Heart) return true;
            return false;
        case PromptKind::RespondNullify:
            if (!isHand) return false;
            if (c.kind == CardKind::Nullification) return true;
            if (p.hasGeneral(GeneralId::WolongZhuge) && effectiveIsBlack(seat, c)) return true;
            return false;
        default:
            return false;
    }
}

bool GameEngine::playerHasAnyResponse(int seat, PromptKind kind) const {
    const Player& p = players_[seat];
    for (int i = 0; i < static_cast<int>(p.hand.size()); ++i) {
        if (canPlayCardAsResponse(seat, i, kind)) return true;
    }
    static constexpr int kEqIdxs[4] = {kEquipIdxWeapon, kEquipIdxArmor, kEquipIdxHorseMinus, kEquipIdxHorsePlus};
    for (int eqIdx : kEqIdxs) {
        if (canPlayCardAsResponse(seat, eqIdx, kind)) return true;
    }
    if (kind == PromptKind::RespondSlash && p.weapon && p.weapon->kind == CardKind::Spear && p.hand.size() >= 2) {
        return true;
    }
    return false;
}

bool GameEngine::stealOrDiscardFrom(int actorSeat, int targetSeat, bool steal, bool allowJudge) {
    Player& tgt = players_[targetSeat];
    if (!tgt.alive) return false;
    Card taken{};
    bool got = false;
    bool lostEquip = false;
    int zone = aiPickStealZone(actorSeat, targetSeat, steal, allowJudge);
    if (allowJudge && zone == 0 && !tgt.judgeZone.empty()) {
        taken = tgt.judgeZone.back();
        tgt.judgeZone.pop_back();
        got = true;
    } else if (zone == 1 && tgt.armor.has_value()) {
        taken = *tgt.armor; tgt.armor.reset(); got = true; lostEquip = true;
    } else if (zone == 2 && tgt.horsePlus.has_value()) {
        taken = *tgt.horsePlus; tgt.horsePlus.reset(); got = true; lostEquip = true;
    } else if (zone == 3 && tgt.weapon.has_value()) {
        taken = *tgt.weapon; tgt.weapon.reset(); got = true; lostEquip = true;
    } else if (zone == 4 && !tgt.hand.empty()) {
        int idx = static_cast<int>(rng_() % tgt.hand.size());
        taken = removeHandCard(targetSeat, idx);
        got = true;
    } else if (zone == 5 && tgt.horseMinus.has_value()) {
        taken = *tgt.horseMinus; tgt.horseMinus.reset(); got = true; lostEquip = true;
    }
    if (!got) return false;
    if (steal) {
        CardKind shownKind = taken.kind;
        if (taken.id != 0) taken.kind = taken.origKind;
        players_[actorSeat].hand.push_back(taken);
        if (zone == 4) {
            addLog(actorZh(actorSeat) + " 获得了 " + actorZh(targetSeat) + " 的1张手牌",
                   actorEn(actorSeat) + " takes a hand card from " + actorEn(targetSeat),
                   actorSeat, targetSeat);
        } else {
            addLog(actorZh(actorSeat) + " 获得了 " + actorZh(targetSeat) + " 的【" + cardInfo(shownKind).nameZh + "】",
                   actorEn(actorSeat) + " takes " + cardInfo(shownKind).nameEn + " from " + actorEn(targetSeat),
                   actorSeat, targetSeat);
        }
    } else {
        discardCard(taken);
        addLog(actorZh(actorSeat) + " 弃置了 " + actorZh(targetSeat) + " 的 " + formatCardShort(taken, Lang::ZH),
               actorEn(actorSeat) + " discards " + actorEn(targetSeat) + "'s " + formatCardShort(taken, Lang::EN),
               actorSeat, targetSeat);
    }
    if (lostEquip) {
        onLoseEquip(targetSeat, taken);
    } else if (zone == 0 && targetSeat != currentSeat_) {
        onLoseCardOffTurn(targetSeat);
    }
    return true;
}

std::vector<int> GameEngine::validLiuLiTargets(int defSeat, int atkSeat) const {
    std::vector<int> out;
    if (defSeat < 0 || defSeat >= numPlayers() || !players_[defSeat].alive) return out;
    int rng = attackRange(defSeat);
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == defSeat || i == atkSeat || !players_[i].alive) continue;
        // Zhuge Liang 空城: immune to Slash when empty-handed
        if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
        if (distance(defSeat, i) <= rng) out.push_back(i);
    }
    return out;
}

bool GameEngine::executeSlash(int seat, Card card, int targetSeat, bool isFreeSlash, bool isDeferredExtra, const Card* card2) {
    Player& atk = players_[seat];
    Player& def = players_[targetSeat];
    if (!def.alive) return false;

    if (!isFreeSlash) {
        atk.slashesUsed++;
        atk.slashPlayedThisTurn = true;
    }

    int dmg = 1;
    if (atk.wineActive) { dmg += 1; atk.wineActive = false; }
    if (atk.luoyiActive) { dmg += 1; }
    DamageType dtype = DamageType::Normal;
    if (card.kind == CardKind::FireSlash) dtype = DamageType::Fire;
    else if (card.kind == CardKind::ThunderSlash) dtype = DamageType::Thunder;

    bool ignoreArmor = (atk.weapon && atk.weapon->kind == CardKind::Qinggang);

    recordActionBelief(seat, targetSeat, true, 2);
    emitCardPass(seat, targetSeat, card);
    addLog(actorZh(seat) + " 对 " + actorZh(targetSeat) + " 使用 " + formatCardShort(card, Lang::ZH),
           actorEn(seat) + " uses " + formatCardShort(card, Lang::EN) + " on " + actorEn(targetSeat),
           seat, targetSeat);

    // DaQiao 流离: when targeted by Slash, may discard 1 card (hand or equip) to redirect Slash in attack range
    if (def.hasGeneral(GeneralId::DaQiao) && (!def.hand.empty() || def.totalEquips() > 0)) {
        auto liuliTargets = validLiuLiTargets(targetSeat, seat);
        if (!liuliTargets.empty()) {
            if (def.isHuman) {
                PendingResolution lr{};
                lr.type = PendingResolution::Type::LiuLiChoice;
                lr.sourceSeat = seat;
                lr.targetSeat = targetSeat;
                lr.damage = dmg;
                lr.dmgType = dtype;
                lr.card = card;
                if (card2) { lr.card2 = *card2; lr.hasCauseCard2 = true; }
                lr.ignoreArmor = ignoreArmor;
                lr.isFreeSlash = isDeferredExtra;
                resStack_.push_back(lr);
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::RespondLiuLi;
                prompt_.playerSeat = targetSeat;
                prompt_.sourceSeat = seat;
                prompt_.triggerCard = card.kind;
                prompt_.msgZh = std::string(generalDef(atk.general).nameZh) + "对你出杀！【流离】选1牌+攻击范围内目标转移，或跳过";
                prompt_.msgEn = std::string(generalDef(atk.general).nameEn) + " Slashes! [Exile] pick 1 card + target in range, or Skip";
                return true;
            }
            // AI Da Qiao 流离 decision
            int bestTgt = -1;
            float bestScore = -1e9f;
            for (int cand : liuliTargets) {
                float sc = hostilityScore(targetSeat, cand);
                if (players_[cand].hp <= dmg) sc += 2.0f;
                if (sc > bestScore) { bestScore = sc; bestTgt = cand; }
            }
            bool hasDodge = playerHasAnyResponse(targetSeat, PromptKind::RespondDodge);
            bool wantsRedirect = (bestTgt >= 0) &&
                (bestScore >= 1.0f || (!hasDodge && (def.hp <= dmg || def.hp <= 2) && bestScore >= 0.0f));
            if (wantsRedirect && !def.hand.empty()) {
                int discardIdx = 0;
                int lowestVal = 999;
                for (int i = 0; i < static_cast<int>(def.hand.size()); ++i) {
                    const Card& hc = def.hand[i];
                    int v = 10;
                    if (hc.kind == CardKind::Peach) v = (def.hp <= 2 ? 90 : 60);
                    else if (hc.kind == CardKind::Nullification) v = 50;
                    else if (hc.kind == CardKind::Dodge) v = 40;
                    else if (hc.kind == CardKind::Wine) v = 35;
                    else if (hc.category() >= CardCat::Weapon) v = 15;
                    if (v < lowestVal) { lowestVal = v; discardIdx = i; }
                }
                Card dc = removeHandCard(targetSeat, discardIdx);
                discardCard(dc);
                pushTableCard(dc);
                emitCardPass(targetSeat, -1, dc);
                emitCardPass(targetSeat, bestTgt, card);
                addLog(actorZh(targetSeat) + "【流离】弃置【" + cardInfo(dc.kind).nameZh + "】，将【" + cardInfo(card.kind).nameZh + "】转移给 " + actorZh(bestTgt) + "！",
                       actorEn(targetSeat) + " [Exile] discards " + cardInfo(dc.kind).nameEn + ", redirects " + cardInfo(card.kind).nameEn + " to " + actorEn(bestTgt) + "!",
                       targetSeat, bestTgt);
                resolveSlashAfterLiuLi(seat, card, bestTgt, dmg, dtype, ignoreArmor, isDeferredExtra, card2);
                return true;
            }
        }
    }

    resolveSlashAfterLiuLi(seat, card, targetSeat, dmg, dtype, ignoreArmor, isDeferredExtra, card2);
    return true;
}

int GameEngine::findBestCollateralVictim(int actorSeat, int armedSeat) const {
    if (armedSeat < 0 || armedSeat >= numPlayers() || !players_[armedSeat].alive) return -1;
    int rng = attackRange(armedSeat);
    int best = -1;
    float bestSc = -1e9f;
    for (int i = 0; i < numPlayers(); ++i) {
        if (i == armedSeat || !players_[i].alive) continue;
        if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
        if (distance(armedSeat, i) > rng) continue;
        float sc = (i == actorSeat) ? -50.0f : hostilityScore(actorSeat, i);
        if (sc > bestSc) { bestSc = sc; best = i; }
    }
    return best;
}

void GameEngine::onSlashHit(int src, int targetSeat, int dmg, DamageType dt, bool ignArmor, const Card& card, const Card* card2) {
    if (targetSeat < 0 || targetSeat >= numPlayers() || !players_[targetSeat].alive) return;
    Player& def = players_[targetSeat];
    // Guding Blade (+1 vs empty hand) — checked on actual Slash hit (after Dodge/8 Diagrams!)
    if (src >= 0 && src < numPlayers() && players_[src].alive &&
        players_[src].weapon && players_[src].weapon->kind == CardKind::GudingBlade && def.hand.empty()) {
        dmg += 1;
        addLog(actorZh(src) + "【古锭刀】触发，伤害+1！",
               actorEn(src) + " Guding Blade: +1 dmg!", src, targetSeat);
    }
    // IceSword 寒冰剑: prevent damage to discard up to 2 cards from target (hand/equips only)
    if (src >= 0 && src < numPlayers() && players_[src].alive &&
        players_[src].weapon && players_[src].weapon->kind == CardKind::IceSword) {
        bool hasCards = !def.hand.empty() || def.totalEquips() > 0;
        if (hasCards) {
            if (players_[src].isHuman) {
                PendingResolution ic{};
                ic.type = PendingResolution::Type::IceSwordChoice;
                ic.sourceSeat = src;
                ic.targetSeat = targetSeat;
                ic.damage = dmg;
                ic.dmgType = dt;
                ic.ignoreArmor = ignArmor;
                ic.card = card;
                if (card2) { ic.card2 = *card2; ic.hasCauseCard2 = true; }
                resStack_.push_back(ic);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::IceSword;
                prompt_.playerSeat = src;
                prompt_.sourceSeat = targetSeat;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "寒冰剑";
                prompt_.okLabelEn = "Ice Sword";
                prompt_.msgZh = "【寒冰剑】防止对 " + actorZh(targetSeat) + " 的伤害，改为弃置其至多2张牌？";
                prompt_.msgEn = "[Ice Sword] Prevent dmg to " + actorEn(targetSeat) + " & discard up to 2 cards?";
                return;
            }
            bool isMasochist = def.hasGeneral(GeneralId::GuoJia) || def.hasGeneral(GeneralId::CaoCao) ||
                               def.hasGeneral(GeneralId::SimaYi) || def.hasGeneral(GeneralId::XiahouDun) ||
                               def.hasGeneral(GeneralId::CaoPi) || def.hasGeneral(GeneralId::XunYu);
            bool wantsIce = dmg < def.hp &&
                            (isMasochist || def.armor.has_value() || def.hand.size() <= 2);
            if (wantsIce) {
                addLog(actorZh(src) + " 发动【寒冰剑】防止伤害，弃置 " + actorZh(targetSeat) + " 至多2张牌！",
                       actorEn(src) + " [Ice Sword] prevents dmg & discards up to 2 from " + actorEn(targetSeat) + "!", src, targetSeat);
                stealOrDiscardFrom(src, targetSeat, false, false);
                if (players_[targetSeat].alive) stealOrDiscardFrom(src, targetSeat, false, false);
                return;
            }
        }
    }
    dealDamage(src, targetSeat, dmg, dt, &card, true, ignArmor, false, false, card2);
}

void GameEngine::onSlashDodged(int src, int targetSeat, int dmg, DamageType dt, bool ignArmor, const Card& card, const Card* card2) {
    if (src < 0 || src >= numPlayers() || !players_[src].alive ||
        targetSeat < 0 || targetSeat >= numPlayers() || !players_[targetSeat].alive) return;
    Player& atk = players_[src];
    Player& def = players_[targetSeat];

    // PangDe 猛进: discard 1 card from target (hand/equips only)
    if (atk.hasGeneral(GeneralId::PangDe) && (!def.hand.empty() || def.totalEquips() > 0)) {
        addLog(actorZh(src) + "发动【猛进】！", actorEn(src) + " [Fierce Push]!", src, targetSeat);
        stealOrDiscardFrom(src, targetSeat, false, false);
        if (!def.alive || state_ != GameState::Playing) return;
    }

    // Axe 贯石斧: discard 2 cards (hand or other equips) to force the dodged Slash to hit!
    int otherEquips = (atk.armor ? 1 : 0) + (atk.horseMinus ? 1 : 0) + (atk.horsePlus ? 1 : 0);
    if (atk.weapon && atk.weapon->kind == CardKind::Axe &&
        static_cast<int>(atk.hand.size()) + otherEquips >= 2) {
        if (atk.isHuman) {
            PendingResolution ar{};
            ar.type = PendingResolution::Type::AxeChoice;
            ar.sourceSeat = src;
            ar.targetSeat = targetSeat;
            ar.damage = dmg;
            ar.dmgType = dt;
            ar.ignoreArmor = ignArmor;
            ar.card = card;
            if (card2) { ar.card2 = *card2; ar.hasCauseCard2 = true; }
            resStack_.push_back(ar);

            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::AxeForce;
            prompt_.playerSeat = src;
            prompt_.sourceSeat = targetSeat;
            prompt_.minCards = 2;
            prompt_.maxCards = 2;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "贯石斧";
            prompt_.okLabelEn = "Force Hit";
            prompt_.msgZh = "【贯石斧】弃置2张牌（手牌或其它装备）强制【杀】命中，或跳过？";
            prompt_.msgEn = "[Rock Axe] Discard 2 cards (hand/other equip) to force Slash hit, or Skip?";
            return;
        }
        bool highVal = (dmg >= def.hp) || (def.hp <= 2 && hostilityScore(src, targetSeat) >= 2.0f);
        if (highVal) {
            std::string dropZh, dropEn;
            int dropped = 0;
            // Discard lowest-keep hand cards first, then non-weapon equips if needed
            while (dropped < 2 && !atk.hand.empty()) {
                int worst = 0, wKv = aiCardKeepValue(*this, src, atk.hand[0]);
                for (int i = 1; i < static_cast<int>(atk.hand.size()); ++i) {
                    int kv = aiCardKeepValue(*this, src, atk.hand[i]);
                    if (kv < wKv) { wKv = kv; worst = i; }
                }
                Card dc = removeHandCard(src, worst);
                discardCard(dc);
                if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                dropZh += formatCardShort(dc, Lang::ZH);
                dropEn += formatCardShort(dc, Lang::EN);
                ++dropped;
            }
            auto dropEquipSlot = [&](std::optional<Card>& slot) {
                if (dropped >= 2 || !slot) return;
                Card eq = *slot;
                slot.reset();
                discardCard(eq);
                if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                dropZh += formatCardShort(eq, Lang::ZH);
                dropEn += formatCardShort(eq, Lang::EN);
                ++dropped;
                onLoseEquip(src, eq);
            };
            dropEquipSlot(atk.horseMinus);
            dropEquipSlot(atk.horsePlus);
            dropEquipSlot(atk.armor);
            addLog(actorZh(src) + " 发动【贯石斧】弃置(" + dropZh + ")强制命中！",
                   actorEn(src) + " [Rock Axe] discards (" + dropEn + ") to force Slash hit!", src, targetSeat);
            onSlashHit(src, targetSeat, dmg, dt, ignArmor, card, card2);
            return;
        }
    }

    // Blade 青龙偃月刀: chase with another Slash on Dodge (respecting Zhuge Liang 空城)!
    if (atk.weapon && atk.weapon->kind == CardKind::Blade &&
        !(def.hasGeneral(GeneralId::ZhugeLiang) && def.hand.empty())) {
        if (atk.isHuman) {
            bool hasSlash = false;
            for (int i = 0; i < static_cast<int>(atk.hand.size()); ++i) {
                if (canPlayCardAsResponse(src, i, PromptKind::RespondSlash)) { hasSlash = true; break; }
            }
            if (!hasSlash) {
                static constexpr int kEqs[4] = {kEquipIdxWeapon, kEquipIdxArmor, kEquipIdxHorseMinus, kEquipIdxHorsePlus};
                for (int eqi : kEqs) {
                    if (canPlayCardAsResponse(src, eqi, PromptKind::RespondSlash)) { hasSlash = true; break; }
                }
            }
            if (hasSlash) {
                PendingResolution br{};
                br.type = PendingResolution::Type::BladeChoice;
                br.sourceSeat = src;
                br.targetSeat = targetSeat;
                resStack_.push_back(br);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::BladeChase;
                prompt_.playerSeat = src;
                prompt_.sourceSeat = targetSeat;
                prompt_.minCards = 1;
                prompt_.maxCards = 1;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "追击杀";
                prompt_.okLabelEn = "Chase Slash";
                prompt_.msgZh = "【青龙偃月刀】对 " + actorZh(targetSeat) + " 再出一张【杀】，或跳过？";
                prompt_.msgEn = "[Green Dragon Blade] Play another Slash on " + actorEn(targetSeat) + ", or Skip?";
                return;
            }
        } else if (hostilityScore(src, targetSeat) > 0.0f) {
            int slashIdx = -1, bestKv = 999;
            for (int i = 0; i < static_cast<int>(atk.hand.size()); ++i) {
                if (atk.hand[i].isSlash()) {
                    int kv = aiCardKeepValue(*this, src, atk.hand[i]);
                    if (kv < bestKv) { bestKv = kv; slashIdx = i; }
                }
            }
            if (slashIdx >= 0) {
                Card follow = removeHandCard(src, slashIdx);
                discardCard(follow);
                pushTableCard(follow);
                addLog(actorZh(src) + " 发动【青龙偃月刀】追击出 " + formatCardShort(follow, Lang::ZH) + "！",
                       actorEn(src) + " [Green Dragon Blade] chases with " + formatCardShort(follow, Lang::EN) + "!", src, targetSeat);
                executeSlash(src, follow, targetSeat, true);
            }
        }
    }
}

void GameEngine::resolveSlashAfterLiuLi(int seat, Card card, int targetSeat, int dmg, DamageType dtype, bool ignoreArmor, bool isDeferredExtra, const Card* card2) {
    if (seat < 0 || seat >= numPlayers() || targetSeat < 0 || targetSeat >= numPlayers()) return;
    Player& atk = players_[seat];
    Player& def = players_[targetSeat];
    if (!def.alive) return;

    // SunCe 激昂: triggers on target designation (BEFORE LiuShan 享乐!)
    if (effectiveIsRed(seat, card) && (atk.hasGeneral(GeneralId::SunCe) || def.hasGeneral(GeneralId::SunCe))) {
        if (!isDeferredExtra && atk.hasGeneral(GeneralId::SunCe)) {
            drawCards(seat, 1);
            addLog(actorZh(seat) + "【激昂】摸1张牌", actorEn(seat) + " [Roar]: draws 1", seat);
        }
        if (def.hasGeneral(GeneralId::SunCe)) {
            drawCards(targetSeat, 1);
            addLog(actorZh(targetSeat) + "【激昂】摸1张牌", actorEn(targetSeat) + " [Roar]: draws 1", targetSeat);
        }
    }

    // LiuShan 享乐: attacker must discard 1 Basic card or Slash is cancelled
    if (def.hasGeneral(GeneralId::LiuShan)) {
        if (atk.isHuman) {
            bool hasBasic = false;
            for (const auto& hc : atk.hand) {
                if (hc.category() == CardCat::Basic) { hasBasic = true; break; }
            }
            if (hasBasic) {
                PendingResolution xr{};
                xr.type = PendingResolution::Type::XiangLeResume;
                xr.sourceSeat = seat;
                xr.targetSeat = targetSeat;
                xr.card = card;
                if (card2) { xr.card2 = *card2; xr.hasCauseCard2 = true; }
                xr.damage = dmg;
                xr.dmgType = dtype;
                xr.ignoreArmor = ignoreArmor;
                xr.isFreeSlash = isDeferredExtra;
                resStack_.push_back(xr);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::XiangLe;
                prompt_.playerSeat = seat;
                prompt_.sourceSeat = targetSeat;
                prompt_.minCards = 1;
                prompt_.maxCards = 1;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "弃基本牌";
                prompt_.okLabelEn = "Discard";
                prompt_.msgZh = actorZh(targetSeat) + "【享乐】弃置1张基本牌，否则此【杀】无效";
                prompt_.msgEn = actorEn(targetSeat) + " [Hedonism]: discard 1 Basic card or Slash fails";
                return;
            }
            addLog(actorZh(targetSeat) + "【享乐】生效，【" + std::string(cardInfo(card.kind).nameZh) + "】无效！",
                   actorEn(targetSeat) + " [Hedonism] cancels " + std::string(cardInfo(card.kind).nameEn) + "!", targetSeat);
            return;
        }
        int basicIdx = -1;
        int lowestKv = 999;
        for (int i = 0; i < static_cast<int>(atk.hand.size()); ++i) {
            if (atk.hand[i].category() == CardCat::Basic) {
                int kv = aiCardKeepValue(*this, seat, atk.hand[i]);
                if (kv < lowestKv) { lowestKv = kv; basicIdx = i; }
            }
        }
        if (basicIdx >= 0 && lowestKv < 85) {
            Card bc = removeHandCard(seat, basicIdx);
            discardCard(bc);
            pushTableCard(bc);
            emitCardPass(seat, -1, bc);
            addLog(actorZh(seat) + " 弃置【" + cardInfo(bc.kind).nameZh + "】应对" + actorZh(targetSeat) + "【享乐】",
                   actorEn(seat) + " discards " + cardInfo(bc.kind).nameEn + " for " + actorEn(targetSeat) + " [Hedonism]",
                   seat, targetSeat);
        } else {
            addLog(actorZh(targetSeat) + "【享乐】生效，【" + std::string(cardInfo(card.kind).nameZh) + "】无效！",
                   actorEn(targetSeat) + " [Hedonism] cancels " + std::string(cardInfo(card.kind).nameEn) + "!", targetSeat);
            return;
        }
    }
    executeSlashAfterXiangLe(seat, card, targetSeat, dmg, dtype, ignoreArmor, isDeferredExtra, card2);
}

void GameEngine::executeSlashAfterXiangLe(int seat, Card card, int targetSeat, int dmg, DamageType dtype, bool ignoreArmor, bool isDeferredExtra, const Card* card2) {
    if (seat < 0 || seat >= numPlayers() || targetSeat < 0 || targetSeat >= numPlayers()) return;
    Player& atk = players_[seat];
    Player& def = players_[targetSeat];
    if (!def.alive) return;

    // DoubleSwords 雌雄双股剑: opposite-gender target discards 1 hand card or attacker draws 1
    if (atk.weapon && atk.weapon->kind == CardKind::DoubleSwords && atk.isMale() != def.isMale()) {
        if (def.isHuman && !def.hand.empty()) {
            PendingResolution dsr{};
            dsr.type = PendingResolution::Type::DoubleSwordsChoice;
            dsr.sourceSeat = seat;
            dsr.targetSeat = targetSeat;
            dsr.damage = dmg;
            dsr.dmgType = dtype;
            dsr.ignoreArmor = ignoreArmor;
            dsr.isFreeSlash = isDeferredExtra;
            dsr.card = card;
            if (card2) { dsr.card2 = *card2; dsr.hasCauseCard2 = true; }
            resStack_.push_back(dsr);

            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::DoubleSwordsDrop;
            prompt_.playerSeat = targetSeat;
            prompt_.sourceSeat = seat;
            prompt_.minCards = 1;
            prompt_.maxCards = 1;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "弃1手牌";
            prompt_.okLabelEn = "Discard 1";
            prompt_.msgZh = actorZh(seat) + "【雌雄双股剑】弃置1张手牌，或跳过令对方摸1张牌";
            prompt_.msgEn = actorEn(seat) + " [Double Swords]: discard 1 hand card, or Skip so attacker draws 1";
            return;
        }
        int dropIdx = -1, worstKv = 999;
        for (int i = 0; i < static_cast<int>(def.hand.size()); ++i) {
            int kv = aiCardKeepValue(*this, targetSeat, def.hand[i]);
            if (kv < worstKv) { worstKv = kv; dropIdx = i; }
        }
        if (dropIdx >= 0 && worstKv <= 62) {
            Card dc = removeHandCard(targetSeat, dropIdx);
            discardCard(dc);
            addLog(actorZh(targetSeat) + " 因【雌雄双股剑】弃置 " + formatCardShort(dc, Lang::ZH),
                   actorEn(targetSeat) + " discards " + formatCardShort(dc, Lang::EN) + " (Double Swords)", targetSeat);
        } else {
            drawCards(seat, 1);
            addLog(actorZh(seat) + "【雌雄双股剑】摸1张牌",
                   actorEn(seat) + " draws 1 (Double Swords)", seat);
        }
    }

    // FeatherFan 朱雀羽扇: optional convert Normal Slash to Fire Slash
    if (dtype == DamageType::Normal && card.kind == CardKind::Slash &&
        atk.weapon && atk.weapon->kind == CardKind::FeatherFan) {
        if (atk.isHuman) {
            PendingResolution ff{};
            ff.type = PendingResolution::Type::FeatherFanChoice;
            ff.sourceSeat = seat;
            ff.targetSeat = targetSeat;
            ff.damage = dmg;
            ff.dmgType = dtype;
            ff.ignoreArmor = ignoreArmor;
            ff.isFreeSlash = isDeferredExtra;
            ff.card = card;
            if (card2) { ff.card2 = *card2; ff.hasCauseCard2 = true; }
            resStack_.push_back(ff);

            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::FeatherFan;
            prompt_.playerSeat = seat;
            prompt_.sourceSeat = targetSeat;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "火 杀";
            prompt_.okLabelEn = "Fire Slash";
            prompt_.msgZh = "【朱雀羽扇】将此普通【杀】转为【火杀】？";
            prompt_.msgEn = "[Feather Fan] Convert this normal Slash to Fire Slash?";
            return;
        }
        bool wantsFire = (def.armor && def.armor->kind == CardKind::VineArmor);
        if (!wantsFire && def.chained) {
            // Only convert on chained target if net hostility of other chained players is positive and no friendly Lord is chained
            float chainNet = 0.0f;
            bool hurtsFriendlyLord = false;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i == targetSeat || !players_[i].alive || !players_[i].chained) continue;
                if (i == lordSeat_ && isFriendlyGuess(seat, i)) hurtsFriendlyLord = true;
                chainNet += hostilityScore(seat, i);
            }
            if (!hurtsFriendlyLord && chainNet > 0.0f) wantsFire = true;
        }
        if (wantsFire) {
            dtype = DamageType::Fire;
            addLog(actorZh(seat) + "【朱雀羽扇】将【杀】转为【火杀】！",
                   actorEn(seat) + " Feather Fan converts to Fire Slash!", seat);
        }
    }

    executeSlashAfterFeatherFan(seat, card, targetSeat, dmg, dtype, ignoreArmor, isDeferredExtra, card2);
}

void GameEngine::executeSlashAfterFeatherFan(int seat, Card card, int targetSeat, int dmg, DamageType dtype, bool ignoreArmor, bool isDeferredExtra, const Card* card2) {
    (void)isDeferredExtra;
    if (seat < 0 || seat >= numPlayers() || targetSeat < 0 || targetSeat >= numPlayers()) return;
    Player& atk = players_[seat];
    Player& def = players_[targetSeat];
    if (!def.alive) return;

    // Armor immunities (respecting XiaoQiao 红颜)
    if (!ignoreArmor && def.armor) {
        if (def.armor->kind == CardKind::RenwangShield && effectiveIsBlack(seat, card)) {
            addLog(actorZh(targetSeat) + "【仁王盾】令黑色【杀】无效！",
                   actorEn(targetSeat) + " Renwang Shield blocks Black Slash!", targetSeat);
            return;
        }
        if (def.armor->kind == CardKind::VineArmor && dtype == DamageType::Normal) {
            addLog(actorZh(targetSeat) + "【藤甲】令普通【杀】无效！",
                   actorEn(targetSeat) + " Vine Armor blocks Normal Slash!", targetSeat);
            return;
        }
    }

    // MaChao 铁骑 / HuangZhong 烈弓 undodgeable check
    bool undodgeable = false;
    if (atk.hasGeneral(GeneralId::MaChao)) {
        Card j = performJudgment(seat, JudgeReason::IronCav, "铁骑", "Iron Cav");
        if (j.isRed()) {
            undodgeable = true;
            addLog(actorZh(seat) + "【铁骑】命中，不可闪避！", actorEn(seat) + " [Iron Cav]: undodgeable!", seat, targetSeat);
        } else {
            addLog(actorZh(seat) + "【铁骑】未中（黑色）", actorEn(seat) + " [Iron Cav]: misses (Black)", seat);
        }
    }
    if (seat == currentSeat_ && atk.hasGeneral(GeneralId::HuangZhong)) {
        int hs = static_cast<int>(def.hand.size());
        if (hs >= atk.hp || hs <= attackRange(seat)) {
            undodgeable = true;
            addLog(actorZh(seat) + "【烈弓】触发，不可闪避！", actorEn(seat) + " [Fierce Bow]: undodgeable!", seat, targetSeat);
        }
    }

    // LuBu 无双 OR DongZhuo 肉林 (Slash vs/from females needs 2 Dodges)
    bool roulin = (atk.hasGeneral(GeneralId::DongZhuo) && !def.isMale()) ||
                  (def.hasGeneral(GeneralId::DongZhuo) && !atk.isMale());
    int dodgesNeeded = (atk.hasGeneral(GeneralId::LuBu) || roulin) ? 2 : 1;

    // Eight Diagrams / Wolong 八阵 free Dodge check (up to dodgesNeeded attempts vs Lu Bu 无双 / Dong Zhuo 肉林!)
    int zjEightDiagramsDodges = 0;
    if (!undodgeable && !ignoreArmor &&
        ((def.armor && def.armor->kind == CardKind::EightDiagrams) ||
         (def.hasGeneral(GeneralId::WolongZhuge) && !def.armor))) {
        int attempts = dodgesNeeded;
        for (int att = 0; att < attempts && dodgesNeeded > 0 && def.alive; ++att) {
            Card j = performJudgment(targetSeat, JudgeReason::EightDiagrams, "八卦阵", "8 Diagrams");
            if (j.isRed()) {
                dodgesNeeded--;
                addLog(actorZh(targetSeat) + "【八卦阵】判定红色，视为打出【闪】！",
                       actorEn(targetSeat) + " Eight Diagrams: Red -> Dodge!", targetSeat);
                if (def.hasGeneral(GeneralId::ZhangJiao)) {
                    zjEightDiagramsDodges++;
                }
            } else {
                addLog(actorZh(targetSeat) + "【八卦阵】判定黑色，未生效",
                       actorEn(targetSeat) + " Eight Diagrams: Black (fails)", targetSeat);
                break;
            }
        }
    }

    if (undodgeable || dodgesNeeded <= 0) {
        for (int z = 0; z < zjEightDiagramsDodges && state_ == GameState::Playing; ++z) {
            triggerZhangJiaoThunder(targetSeat, seat);
        }
        if (state_ != GameState::Playing) return;
        if (undodgeable && players_[targetSeat].alive) {
            onSlashHit(seat, targetSeat, dmg, dtype, ignoreArmor, card, card2);
        } else if (dodgesNeeded <= 0 && players_[targetSeat].alive) {
            onSlashDodged(seat, targetSeat, dmg, dtype, ignoreArmor, card, card2);
        }
        if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && !resStack_.empty()) {
            resumePendingResolution();
        }
        return;
    }

    // Push SlashTarget BEFORE Zhang Jiao Thunder Strike so any DyingNextSaver/LeiJiChoice pushes ON TOP of SlashTarget!
    PendingResolution pr{};
    pr.type = PendingResolution::Type::SlashTarget;
    pr.sourceSeat = seat;
    pr.targetSeat = targetSeat;
    pr.damage = dmg;
    pr.dmgType = dtype;
    pr.card = card;
    if (card2) { pr.card2 = *card2; pr.hasCauseCard2 = true; }
    pr.ignoreArmor = ignoreArmor;
    pr.dodgesNeeded = dodgesNeeded;
    resStack_.push_back(pr);

    for (int z = 0; z < zjEightDiagramsDodges && state_ == GameState::Playing; ++z) {
        triggerZhangJiaoThunder(targetSeat, seat);
    }

    resumePendingResolution();
}

bool GameEngine::executeCard(int seat, Card card, int targetSeat, int targetSeat2, bool wasLastHandCard, const Card* card2) {
    Player& p = players_[seat];
    if (seat == currentSeat_ && phase_ == TurnPhase::Play) p.playedCardThisTurn = true;
    pushTableCard(card);

    // HuangYueying 集智: non-delay trick draws 1 (not on IronChain recast!)
    bool isIronChainRecast = (card.kind == CardKind::IronChain && targetSeat < 0);
    if (card.category() == CardCat::Trick && !isIronChainRecast && p.hasGeneral(GeneralId::HuangYueying)) {
        drawCards(seat, 1);
        addLog(actorZh(seat) + "【集智】摸1张牌", actorEn(seat) + " [Wisdom]: draws 1", seat);
    }

    // Equipment: log new equip and emit pass BEFORE onLoseEquip() so logs & animations stay in order!
    if (card.category() == CardCat::Weapon || card.category() == CardCat::Armor ||
        card.category() == CardCat::HorseMinus || card.category() == CardCat::HorsePlus) {
        std::optional<Card> replaced;
        if (card.category() == CardCat::Weapon) {
            if (p.weapon) { replaced = *p.weapon; discardCard(*replaced); }
            p.weapon = card;
        } else if (card.category() == CardCat::Armor) {
            if (p.armor) { replaced = *p.armor; discardCard(*replaced); }
            p.armor = card;
        } else if (card.category() == CardCat::HorseMinus) {
            if (p.horseMinus) { replaced = *p.horseMinus; discardCard(*replaced); }
            p.horseMinus = card;
        } else {
            if (p.horsePlus) { replaced = *p.horsePlus; discardCard(*replaced); }
            p.horsePlus = card;
        }
        emitCardPass(seat, seat, card, true);
        addLog(actorZh(seat) + " 装备 " + formatCardShort(card, Lang::ZH),
               actorEn(seat) + " equips " + formatCardShort(card, Lang::EN), seat);
        if (replaced) onLoseEquip(seat, *replaced);
        return true;
    }

    // Basic
    if (card.isSlash()) {
        if (card.id != 0 && (discardPile_.empty() || discardPile_.back().id != card.id)) {
            discardCard(card);
        }
        std::vector<int> extraTargets;
        if (p.tianyiWon && targetSeat2 >= 0 && targetSeat2 != targetSeat &&
            targetSeat2 < numPlayers() && players_[targetSeat2].alive) {
            extraTargets.push_back(targetSeat2);
        }
        // Halberd 方天画戟: when playing Slash as the LAST hand card, target up to 2 extra enemies in range!
        if (p.weapon && p.weapon->kind == CardKind::Halberd && wasLastHandCard) {
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i == seat || i == targetSeat || !players_[i].alive) continue;
                if (std::find(extraTargets.begin(), extraTargets.end(), i) != extraTargets.end()) continue;
                if (players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty()) continue;
                if (distance(seat, i) > attackRange(seat)) continue;
                vt.push_back(i);
            }
            if (p.isHuman && !vt.empty()) {
                PendingResolution hr{};
                hr.type = PendingResolution::Type::HalberdChoice;
                hr.sourceSeat = seat;
                hr.targetSeat = targetSeat;
                hr.targetSeat2 = extraTargets.empty() ? -1 : extraTargets[0];
                hr.card = card;
                if (card2) { hr.card2 = *card2; hr.hasCauseCard2 = true; }
                hr.damage = p.wineActive ? 1 : 0;
                resStack_.push_back(hr);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::HalberdExtra;
                prompt_.playerSeat = seat;
                prompt_.minTargets = 1;
                prompt_.maxTargets = std::min(2, static_cast<int>(vt.size()));
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "方天画戟";
                prompt_.okLabelEn = "Halberd";
                prompt_.msgZh = "【方天画戟】选1-2名额外目标一并出【杀】，或跳过只杀当前目标";
                prompt_.msgEn = "[Halberd] Pick 1-2 extra Slash targets, or Skip";
                return true;
            }
            int halberdAdded = 0;
            std::vector<std::pair<float, int>> cands;
            for (int i : vt) {
                float h = hostilityScore(seat, i);
                if (h > 0.0f) cands.push_back({h, i});
            }
            std::sort(cands.begin(), cands.end(), [](const auto& a, const auto& b) { return a.first > b.first; });
            for (size_t k = 0; k < cands.size() && halberdAdded < 2; ++k) {
                extraTargets.push_back(cands[k].second);
                ++halberdAdded;
            }
            if (halberdAdded > 0) {
                addLog(actorZh(seat) + " 发动【方天画戟】追加" + std::to_string(halberdAdded) + "名目标！",
                       actorEn(seat) + " [Sky Piercer Halberd] adds " + std::to_string(halberdAdded) + " target(s)!", seat);
            }
        }
        // Queue extra targets in reverse order underneath target 1 on resStack_
        int wineFlag = p.wineActive ? 1 : 0;
        for (int k = static_cast<int>(extraTargets.size()) - 1; k >= 0; --k) {
            PendingResolution defPr{};
            defPr.type = PendingResolution::Type::DeferredSlash;
            defPr.sourceSeat = seat;
            defPr.targetSeat = extraTargets[k];
            defPr.card = card;
            if (card2) { defPr.card2 = *card2; defPr.hasCauseCard2 = true; }
            defPr.damage = wineFlag;
            resStack_.push_back(defPr);
        }
        bool ok = executeSlash(seat, card, targetSeat, false, false, card2);
        if (!ok) {
            for (size_t k = 0; k < extraTargets.size(); ++k) {
                if (!resStack_.empty() && resStack_.back().type == PendingResolution::Type::DeferredSlash) {
                    resStack_.pop_back();
                }
            }
        }
        if (ok && !extraTargets.empty() && state_ == GameState::Playing && prompt_.kind == PromptKind::None) {
            resumePendingResolution();
        }
        return ok;
    }
    if (card.kind == CardKind::Peach) {
        discardCard(card);
        emitCardPass(seat, -1, card);
        if (p.hp < p.maxHp || !p.buquCards.empty()) {
            healPlayer(seat, 1);
            addLog(actorZh(seat) + " 使用 " + formatCardShort(card, Lang::ZH) + " 回复1点体力",
                   actorEn(seat) + " uses " + formatCardShort(card, Lang::EN) + " (+1 HP)", seat);
        }
        return true;
    }
    if (card.kind == CardKind::Wine) {
        discardCard(card);
        emitCardPass(seat, -1, card);
        p.wineActive = true;
        p.wineUsedThisTurn = true;
        addLog(actorZh(seat) + " 饮 " + formatCardShort(card, Lang::ZH) + " 下张杀伤害+1",
               actorEn(seat) + " drinks " + formatCardShort(card, Lang::EN) + " (next Slash +1)", seat);
        return true;
    }

    // Delay tricks
    if (card.kind == CardKind::Indulgence || card.kind == CardKind::SupplyShortage) {
        players_[targetSeat].judgeZone.push_back(card);
        recordActionBelief(seat, targetSeat, true, 2);
        emitCardPass(seat, targetSeat, card);
        addLog(actorZh(seat) + " 对 " + actorZh(targetSeat) + " 使用 " + formatCardShort(card, Lang::ZH),
               actorEn(seat) + " puts " + formatCardShort(card, Lang::EN) + " on " + actorEn(targetSeat),
               seat, targetSeat);
        return true;
    }
    if (card.kind == CardKind::Lightning) {
        p.judgeZone.push_back(card);
        emitCardPass(seat, -1, card);
        addLog(actorZh(seat) + " 挂出 " + formatCardShort(card, Lang::ZH) + "！",
               actorEn(seat) + " places " + formatCardShort(card, Lang::EN) + "!", seat);
        return true;
    }

    // Immediate tricks
    if (card.kind == CardKind::Collateral) {
        int victim = (targetSeat2 >= 0 && targetSeat2 < numPlayers() && targetSeat2 != targetSeat &&
                      players_[targetSeat2].alive && distance(targetSeat, targetSeat2) <= attackRange(targetSeat) &&
                      !(players_[targetSeat2].hasGeneral(GeneralId::ZhugeLiang) && players_[targetSeat2].hand.empty()))
                     ? targetSeat2 : findBestCollateralVictim(seat, targetSeat);
        if (victim < 0) { discardCard(card); return false; }
        discardCard(card);
        recordActionBelief(seat, targetSeat, true, 1);
        emitCardPass(seat, targetSeat, card);
        addLog(actorZh(seat) + " 对 " + actorZh(targetSeat) + " 使用【借刀杀人】令其杀 " + actorZh(victim),
               actorEn(seat) + " uses Collateral on " + actorEn(targetSeat) + " -> Slash " + actorEn(victim),
               seat, targetSeat);
        pushNullifyCheck(PendingResolution::NullifyAction::Collateral, targetSeat, card, seat, victim);
        resumePendingResolution();
        return true;
    }
    discardCard(card);
    switch (card.kind) {
        case CardKind::ExNihilo:
            emitCardPass(seat, -1, card);
            addLog(actorZh(seat) + " 使用 " + formatCardShort(card, Lang::ZH),
                   actorEn(seat) + " plays " + formatCardShort(card, Lang::EN), seat);
            pushNullifyCheck(PendingResolution::NullifyAction::ExNihilo, seat, card, seat);
            resumePendingResolution();
            return true;

        case CardKind::Dismantle:
        case CardKind::Snatch: {
            bool isSnatch = (card.kind == CardKind::Snatch);
            bool isRescue = (!players_[targetSeat].judgeZone.empty() && aiPickStealZone(seat, targetSeat, isSnatch) == 0);
            recordActionBelief(seat, targetSeat, !isRescue, 1);
            emitCardPass(seat, targetSeat, card);
            addLog(actorZh(seat) + " 对 " + actorZh(targetSeat) + " 使用 " + formatCardShort(card, Lang::ZH),
                   actorEn(seat) + " uses " + formatCardShort(card, Lang::EN) + " on " + actorEn(targetSeat),
                   seat, targetSeat);
            pushNullifyCheck(isSnatch ? PendingResolution::NullifyAction::Snatch : PendingResolution::NullifyAction::Dismantle,
                             targetSeat, card, seat);
            resumePendingResolution();
            return true;
        }

        case CardKind::Duel: {
            recordActionBelief(seat, targetSeat, true, 2);
            emitCardPass(seat, targetSeat, card);
            addLog(actorZh(seat) + " 对 " + actorZh(targetSeat) + " 使用 " + formatCardShort(card, Lang::ZH) + "！",
                   actorEn(seat) + " plays " + formatCardShort(card, Lang::EN) + " on " + actorEn(targetSeat) + "!",
                   seat, targetSeat);
            if (p.hasGeneral(GeneralId::SunCe)) {
                drawCards(seat, 1);
                addLog(actorZh(seat) + "【激昂】摸1张牌", actorEn(seat) + " [Roar]: draws 1", seat);
            }
            if (players_[targetSeat].hasGeneral(GeneralId::SunCe)) {
                drawCards(targetSeat, 1);
                addLog(actorZh(targetSeat) + "【激昂】摸1张牌", actorEn(targetSeat) + " [Roar]: draws 1", targetSeat);
            }
            pushNullifyCheck(PendingResolution::NullifyAction::Duel, targetSeat, card, seat);
            resumePendingResolution();
            return true;
        }

        case CardKind::SavageAssault:
        case CardKind::ArcheryAttack: {
            emitCardPass(seat, -1, card);
            addLog(std::string(generalDef(p.general).nameZh) + " 发动【" + cardInfo(card.kind).nameZh + "】！",
                   std::string(generalDef(p.general).nameEn) + " unleashes " + cardInfo(card.kind).nameEn + "!", seat);
            int dmgSrc = seat;
            if (card.kind == CardKind::SavageAssault) {
                // MengHuo 祸首: Meng Huo is treated as the damage source of Savage Assault
                for (int i = 0; i < numPlayers(); ++i) {
                    if (players_[i].alive && players_[i].hasGeneral(GeneralId::MengHuo)) {
                        dmgSrc = i;
                        break;
                    }
                }
            }
            PendingResolution pr{};
            pr.type = PendingResolution::Type::AoeNextTarget;
            pr.sourceSeat = dmgSrc;
            pr.aoeOriginSeat = seat;
            pr.card = card;
            if (card2) { pr.card2 = *card2; pr.hasCauseCard2 = true; }
            pr.aoeCursor = 1;
            resStack_.push_back(pr);
            return true;
        }

        case CardKind::PeachGarden: {
            emitCardPass(seat, -1, card);
            addLog(std::string(generalDef(p.general).nameZh) + " 发动【桃园结义】",
                   std::string(generalDef(p.general).nameEn) + " plays Peach Garden", seat);
            // Push in reverse turn order so resStack_ pops in forward turn order
            for (int off = numPlayers() - 1; off >= 0; --off) {
                int s = (seat + off) % numPlayers();
                if (players_[s].alive && players_[s].hp < players_[s].maxHp) {
                    pushNullifyCheck(PendingResolution::NullifyAction::PeachGardenSeat, s, card, seat);
                }
            }
            resumePendingResolution();
            return true;
        }

        case CardKind::AmazingGrace: {
            emitCardPass(seat, -1, card);
            addLog(std::string(generalDef(p.general).nameZh) + " 发动【五谷丰登】",
                   std::string(generalDef(p.general).nameEn) + " plays Amazing Grace", seat);
            gracePool_.clear();
            int nAlive = aliveCount();
            for (int i = 0; i < nAlive; ++i) gracePool_.push_back(drawOneCard());
            PendingResolution pr{};
            pr.type = PendingResolution::Type::GraceNextPicker;
            pr.sourceSeat = seat;
            pr.card = card;
            pr.aoeCursor = 0;
            resStack_.push_back(pr);
            resumePendingResolution();
            return true;
        }

        case CardKind::IronChain: {
            if (targetSeat2 == targetSeat) targetSeat2 = -1;
            if (targetSeat < 0) {
                // Recast: draw 1
                emitCardPass(seat, -1, card);
                drawCards(seat, 1);
                addLog(std::string(generalDef(p.general).nameZh) + " 重铸【铁索连环】摸1牌",
                       std::string(generalDef(p.general).nameEn) + " recasts Iron Chain (+1)", seat);
            } else {
                emitCardPass(seat, targetSeat, card);
                addLog(std::string(generalDef(p.general).nameZh) + " 发动【铁索连环】",
                       std::string(generalDef(p.general).nameEn) + " plays Iron Chain", seat, targetSeat);
                int targets[2] = {targetSeat2, targetSeat}; // Reverse order for LIFO stack
                for (int t : targets) {
                    if (t >= 0 && t < numPlayers() && players_[t].alive &&
                        !(effectiveIsBlack(seat, card) && players_[t].hasGeneral(GeneralId::JiaXu))) {
                        pushNullifyCheck(PendingResolution::NullifyAction::IronChainSeat, t, card, seat);
                    }
                }
                resumePendingResolution();
            }
            return true;
        }

        case CardKind::FireAttack: {
            recordActionBelief(seat, targetSeat, true, 2);
            emitCardPass(seat, targetSeat, card);
            addLog(std::string(generalDef(p.general).nameZh) + " 对 " + generalDef(players_[targetSeat].general).nameZh + " 发动【火攻】",
                   std::string(generalDef(p.general).nameEn) + " Fire Attacks " + generalDef(players_[targetSeat].general).nameEn,
                   seat, targetSeat);
            pushNullifyCheck(PendingResolution::NullifyAction::FireAttack, targetSeat, card, seat);
            resumePendingResolution();
            return true;
        }

        default:
            return true;
    }
}

void GameEngine::resumePendingResolution() {
    while (state_ == GameState::Playing && !resStack_.empty() && prompt_.kind == PromptKind::None) {
        PendingResolution::Type topType = resStack_.back().type;

        if (topType == PendingResolution::Type::PostDamage) {
            PendingResolution pd = resStack_.back();
            resStack_.pop_back();
            runPostDamageEffects(pd.sourceSeat, pd.targetSeat, pd.damage, pd.dmgType,
                                 pd.hasCauseCard ? &pd.card : nullptr, pd.wasChained, pd.fromSlash, pd.tianXiangDraw,
                                 pd.hasCauseCard2 ? &pd.card2 : nullptr);
            continue;
        }

        if (topType == PendingResolution::Type::NullifyCheck) {
            int n = numPlayers();
            bool resolved = false;
            while (!resolved) {
                PendingResolution& nr = resStack_.back();
                if (nr.nullifyRound >= 8) {
                    resolved = true;
                    break;
                }
                if (nr.nullifyCursor >= n) {
                    if (!nr.nullifyPlayedThisRound) {
                        resolved = true;
                        break;
                    }
                    nr.nullifyRound++;
                    nr.nullifyCursor = 0;
                    nr.nullifyPlayedThisRound = false;
                    continue;
                }
                int s = (currentSeat_ + nr.nullifyCursor) % n;
                nr.nullifyCursor++;
                Player& p = players_[s];
                if (!p.alive) continue;

                if (p.isHuman) {
                    if (!playerHasAnyResponse(s, PromptKind::RespondNullify)) continue;
                    const char* trickZh = cardInfo(nr.card.kind).nameZh;
                    const char* trickEn = cardInfo(nr.card.kind).nameEn;
                    const std::string tgtZh = (nr.targetSeat >= 0 && nr.targetSeat < n) ? generalDef(players_[nr.targetSeat].general).nameZh : "";
                    const std::string tgtEn = (nr.targetSeat >= 0 && nr.targetSeat < n) ? generalDef(players_[nr.targetSeat].general).nameEn : "";
                    prompt_ = PendingPrompt{};
                    prompt_.kind = PromptKind::RespondNullify;
                    prompt_.playerSeat = s;
                    prompt_.sourceSeat = nr.sourceSeat;
                    prompt_.triggerCard = nr.card.kind;
                    if (!nr.nullifyCancelled) {
                        prompt_.msgZh = "是否对 " + tgtZh + " 的【" + trickZh + "】打出【无懈可击】？";
                        prompt_.msgEn = "Play Nullification vs " + std::string(trickEn) + " on " + tgtEn + "?";
                    } else {
                        prompt_.msgZh = "是否打出反【无懈可击】，令【" + std::string(trickZh) + "】重新生效？";
                        prompt_.msgEn = "Counter-Nullify so " + std::string(trickEn) + " resumes?";
                    }
                    return;
                }

                // AI: prefer real Nullify, or low-keep Wolong black card <= 66
                int nullIdx = -1;
                int bestBlackKv = 999;
                for (int k = 0; k < static_cast<int>(p.hand.size()); ++k) {
                    if (p.hand[k].kind == CardKind::Nullification) { nullIdx = k; break; }
                    if (p.hasGeneral(GeneralId::WolongZhuge) && p.hand[k].isBlack()) {
                        int kv = aiCardKeepValue(*this, s, p.hand[k]);
                        if (kv <= 66 && kv < bestBlackKv) { bestBlackKv = kv; nullIdx = k; }
                    }
                }
                if (nullIdx < 0) continue;

                bool want = !nr.nullifyCancelled
                    ? aiWantsNullify(s, nr.targetSeat, nr.card.kind, nr.sourceSeat)
                    : aiWantsCounterNullify(s, nr.targetSeat, nr.card.kind, nr.sourceSeat);
                if (want) {
                    applyNullificationPlay(s, nullIdx, nr);
                    nr.nullifyRound++;
                    nr.nullifyCursor = 0;
                    nr.nullifyPlayedThisRound = false;
                }
            }

            PendingResolution nc = resStack_.back();
            resStack_.pop_back();
            const char* trickZh = cardInfo(nc.card.kind).nameZh;
            const char* trickEn = cardInfo(nc.card.kind).nameEn;
            if (nc.nullifyCancelled) {
                const std::string tZh = (nc.targetSeat >= 0 && nc.targetSeat < n) ? ("对 " + actorZh(nc.targetSeat) + " 的") : "";
                const std::string tEn = (nc.targetSeat >= 0 && nc.targetSeat < n) ? (" on " + actorEn(nc.targetSeat)) : "";
                addLog(tZh + "【" + std::string(trickZh) + "】被【无懈可击】抵消",
                       std::string(trickEn) + tEn + " is cancelled by Nullification", -1, nc.targetSeat);
                if (nc.nullifyAction == PendingResolution::NullifyAction::JudgeDelayed) {
                    if (nc.card.kind == CardKind::Lightning) {
                        passLightningToNext(nc.targetSeat, nc.card);
                    } else {
                        discardCard(nc.card);
                    }
                } else if (nc.nullifyAction == PendingResolution::NullifyAction::AoeSeat) {
                    return; // One AOE target per beat
                }
                continue;
            }

            // Not cancelled: execute trick effect
            int src = nc.sourceSeat;
            int tgt = nc.targetSeat;
            switch (nc.nullifyAction) {
                case PendingResolution::NullifyAction::JudgeDelayed: {
                    if (tgt < 0 || tgt >= n || !players_[tgt].alive) {
                        discardCard(nc.card);
                        break;
                    }
                    Player& jp = players_[tgt];
                    if (nc.card.kind == CardKind::Indulgence) {
                        Card j = performJudgment(tgt, JudgeReason::Indulgence, "乐不思蜀", "Indulgence");
                        discardCard(nc.card);
                        if (j.suit != Suit::Heart) {
                            judgeSkipPlay_ = true;
                            addLog(std::string(generalDef(jp.general).nameZh) + "【乐不思蜀】生效，跳过出牌阶段！",
                                   std::string(generalDef(jp.general).nameEn) + " Indulgence hits: skip Play!", tgt);
                        } else {
                            addLog(std::string(generalDef(jp.general).nameZh) + "【乐不思蜀】失效（红桃）",
                                   std::string(generalDef(jp.general).nameEn) + " Indulgence fails (Heart)", tgt);
                        }
                    } else if (nc.card.kind == CardKind::SupplyShortage) {
                        Card j = performJudgment(tgt, JudgeReason::SupplyShortage, "兵粮寸断", "Supply Shortage");
                        discardCard(nc.card);
                        if (j.suit != Suit::Club) {
                            judgeSkipDraw_ = true;
                            addLog(std::string(generalDef(jp.general).nameZh) + "【兵粮寸断】生效，跳过摸牌阶段！",
                                   std::string(generalDef(jp.general).nameEn) + " Supply Shortage hits: skip Draw!", tgt);
                        } else {
                            addLog(std::string(generalDef(jp.general).nameZh) + "【兵粮寸断】失效（梅花）",
                                   std::string(generalDef(jp.general).nameEn) + " Supply Shortage fails (Club)", tgt);
                        }
                    } else if (nc.card.kind == CardKind::Lightning) {
                        Card j = performJudgment(tgt, JudgeReason::Lightning, "闪电", "Lightning");
                        if (j.suit == Suit::Spade && j.rank >= 2 && j.rank <= 9) {
                            discardCard(nc.card);
                            addLog(std::string(generalDef(jp.general).nameZh) + "遭【闪电】劈中，受3点雷伤！",
                                   std::string(generalDef(jp.general).nameEn) + " struck by Lightning (3 thunder dmg)!", tgt);
                            dealDamage(-1, tgt, 3, DamageType::Thunder, &nc.card);
                        } else {
                            passLightningToNext(tgt, nc.card);
                        }
                    } else {
                        discardCard(nc.card);
                    }
                    break;
                }
                case PendingResolution::NullifyAction::ExNihilo:
                    if (src >= 0 && src < n && players_[src].alive) {
                        drawCards(src, 2);
                        addLog(std::string(generalDef(players_[src].general).nameZh) + "【无中生有】摸2张牌",
                               std::string(generalDef(players_[src].general).nameEn) + " draws 2 (Ex Nihilo)", src);
                    }
                    break;
                case PendingResolution::NullifyAction::Dismantle:
                case PendingResolution::NullifyAction::Snatch:
                    if (src >= 0 && src < n && players_[src].alive && tgt >= 0 && tgt < n && players_[tgt].alive) {
                        stealOrDiscardFrom(src, tgt, nc.nullifyAction == PendingResolution::NullifyAction::Snatch);
                    }
                    break;
                case PendingResolution::NullifyAction::Duel:
                    if (src >= 0 && src < n && players_[src].alive && tgt >= 0 && tgt < n && players_[tgt].alive) {
                        PendingResolution pr{};
                        pr.type = PendingResolution::Type::DuelStep;
                        pr.sourceSeat = src;
                        pr.targetSeat = tgt;
                        pr.card = nc.card;
                        pr.duelAttacker = tgt;
                        pr.duelDefender = src;
                        pr.duelSlashesNeed = players_[src].hasGeneral(GeneralId::LuBu) ? 2 : 1;
                        resStack_.push_back(pr);
                    }
                    break;
                case PendingResolution::NullifyAction::FireAttack:
                    if (src >= 0 && src < n && players_[src].alive && tgt >= 0 && tgt < n && players_[tgt].alive &&
                        !players_[tgt].hand.empty()) {
                        if (players_[tgt].isHuman) {
                            PendingResolution fp{};
                            fp.type = PendingResolution::Type::FireAttackShowChoice;
                            fp.sourceSeat = src;
                            fp.targetSeat = tgt;
                            fp.card = nc.card;
                            resStack_.push_back(fp);

                            prompt_ = PendingPrompt{};
                            prompt_.kind = PromptKind::SkillChoice;
                            prompt_.skillPrompt = SkillPromptId::FireAttackShow;
                            prompt_.playerSeat = tgt;
                            prompt_.sourceSeat = src;
                            prompt_.minCards = 1;
                            prompt_.maxCards = 1;
                            prompt_.canSkip = false;
                            prompt_.okLabelZh = "展 示";
                            prompt_.okLabelEn = "Reveal";
                            prompt_.msgZh = "【火攻】请选择1张手牌展示";
                            prompt_.msgEn = "[Fire Attack] Pick 1 hand card to reveal";
                            return;
                        }
                        int showIdx = aiPickFireAttackShowCard(tgt, src);
                        if (showIdx < 0 || showIdx >= static_cast<int>(players_[tgt].hand.size())) showIdx = 0;
                        Card shown = players_[tgt].hand[showIdx];
                        Suit effSuit = (players_[tgt].hasGeneral(GeneralId::XiaoQiao) && shown.suit == Suit::Spade) ? Suit::Heart : shown.suit;
                        addLog(std::string(generalDef(players_[tgt].general).nameZh) + " 展示手牌 " + formatCardShort(shown, Lang::ZH),
                               std::string(generalDef(players_[tgt].general).nameEn) + " reveals " + formatCardShort(shown, Lang::EN), tgt);
                        if (players_[src].isHuman) {
                            bool hasMatch = false;
                            for (const auto& hc : players_[src].hand) {
                                Suit hcEff = (players_[src].hasGeneral(GeneralId::XiaoQiao) && hc.suit == Suit::Spade) ? Suit::Heart : hc.suit;
                                if (hcEff == effSuit) { hasMatch = true; break; }
                            }
                            if (hasMatch) {
                                PendingResolution fp{};
                                fp.type = PendingResolution::Type::FireAttackDiscardChoice;
                                fp.sourceSeat = src;
                                fp.targetSeat = tgt;
                                fp.card = nc.card;
                                fp.damage = static_cast<int>(effSuit);
                                resStack_.push_back(fp);

                                prompt_ = PendingPrompt{};
                                prompt_.kind = PromptKind::SkillChoice;
                                prompt_.skillPrompt = SkillPromptId::FireAttackDiscard;
                                prompt_.playerSeat = src;
                                prompt_.sourceSeat = tgt;
                                prompt_.minCards = 1;
                                prompt_.maxCards = 1;
                                prompt_.canSkip = true;
                                prompt_.requiredSuit = effSuit;
                                prompt_.okLabelZh = "弃牌火攻";
                                prompt_.okLabelEn = "Discard";
                                prompt_.msgZh = "【火攻】对方展示 " + formatCardShort(shown, Lang::ZH) + "，弃1张" + suitSymbol(effSuit) + "牌造成1点火焰伤害？";
                                prompt_.msgEn = "[Fire Attack] Revealed " + formatCardShort(shown, Lang::EN) + ": discard " + suitSymbol(effSuit) + " for 1 fire dmg?";
                                return;
                            }
                            addLog(std::string(generalDef(players_[src].general).nameZh) + " 未弃同花色，【火攻】未生效",
                                   std::string(generalDef(players_[src].general).nameEn) + " has no match: Fire Attack fails", src);
                            break;
                        }
                        int matchIdx = aiPickFireAttackDiscard(src, tgt, effSuit);
                        if (matchIdx >= 0 && matchIdx < static_cast<int>(players_[src].hand.size())) {
                            Card dc = removeHandCard(src, matchIdx);
                            discardCard(dc);
                            addLog(std::string(generalDef(players_[src].general).nameZh) + " 弃置 " + formatCardShort(dc, Lang::ZH) + " 发动【火攻】命中！",
                                   std::string(generalDef(players_[src].general).nameEn) + " discards " + formatCardShort(dc, Lang::EN) + ": Fire Attack hits!", src);
                            dealDamage(src, tgt, 1, DamageType::Fire, &nc.card);
                        } else {
                            addLog(std::string(generalDef(players_[src].general).nameZh) + " 未弃同花色，【火攻】未生效",
                                   std::string(generalDef(players_[src].general).nameEn) + " has no match: Fire Attack fails", src);
                        }
                    } else if (src >= 0 && src < n && players_[src].alive && tgt >= 0 && tgt < n && players_[tgt].alive &&
                               players_[tgt].hand.empty()) {
                        addLog(actorZh(tgt) + " 无手牌，【火攻】失效",
                               actorEn(tgt) + " has no hand cards: Fire Attack fizzles", src, tgt);
                    }
                    break;
                case PendingResolution::NullifyAction::Collateral:
                    if (src >= 0 && src < n && players_[src].alive && tgt >= 0 && tgt < n && players_[tgt].alive &&
                        players_[tgt].weapon.has_value()) {
                        int victim = (nc.targetSeat2 >= 0 && nc.targetSeat2 < n && nc.targetSeat2 != tgt &&
                                      players_[nc.targetSeat2].alive && distance(tgt, nc.targetSeat2) <= attackRange(tgt))
                                     ? nc.targetSeat2 : findBestCollateralVictim(src, tgt);
                        if (victim >= 0) {
                            PendingResolution cpr{};
                            cpr.type = PendingResolution::Type::CollateralSlash;
                            cpr.sourceSeat = src;
                            cpr.targetSeat = tgt;
                            cpr.targetSeat2 = victim;
                            cpr.card = nc.card;
                            resStack_.push_back(cpr);
                        } else {
                            Card wp = *players_[tgt].weapon;
                            players_[tgt].weapon.reset();
                            players_[src].hand.push_back(wp);
                            addLog(std::string(generalDef(players_[tgt].general).nameZh) + " 交出【" + cardInfo(wp.kind).nameZh + "】",
                                   std::string(generalDef(players_[tgt].general).nameEn) + " hands over " + cardInfo(wp.kind).nameEn, tgt);
                            onLoseEquip(tgt, wp);
                        }
                    }
                    break;
                case PendingResolution::NullifyAction::AmazingGraceSeat:
                    if (tgt >= 0 && tgt < n && players_[tgt].alive && !gracePool_.empty()) {
                        if (players_[tgt].isHuman) {
                            prompt_ = PendingPrompt{};
                            prompt_.kind = PromptKind::PickGraceCard;
                            prompt_.playerSeat = tgt;
                            prompt_.msgZh = "五谷丰登：请点击挑选一张牌";
                            prompt_.msgEn = "Amazing Grace: click a card";
                            return;
                        }
                        int pick = aiPickGraceCard(tgt);
                        if (pick >= 0 && pick < static_cast<int>(gracePool_.size())) {
                            Card chosen = gracePool_[pick];
                            players_[tgt].hand.push_back(chosen);
                            gracePool_.erase(gracePool_.begin() + pick);
                            addLog(actorZh(tgt) + " 选走了 " + formatCardShort(chosen, Lang::ZH),
                                   actorEn(tgt) + " picks " + formatCardShort(chosen, Lang::EN), tgt);
                        }
                    }
                    break;
                case PendingResolution::NullifyAction::PeachGardenSeat:
                    if (tgt >= 0 && tgt < n && players_[tgt].alive && players_[tgt].hp < players_[tgt].maxHp) {
                        healPlayer(tgt, 1);
                        addLog(std::string(generalDef(players_[tgt].general).nameZh) + "【桃园结义】回复1点体力",
                               std::string(generalDef(players_[tgt].general).nameEn) + " recovers 1 HP (Peach Garden)", tgt);
                    }
                    break;
                case PendingResolution::NullifyAction::IronChainSeat:
                    if (tgt >= 0 && tgt < n && players_[tgt].alive) {
                        players_[tgt].chained = !players_[tgt].chained;
                        addLog(std::string(generalDef(players_[tgt].general).nameZh) + (players_[tgt].chained ? " 进入【铁索连环】" : " 解除【铁索连环】"),
                               std::string(generalDef(players_[tgt].general).nameEn) + (players_[tgt].chained ? " is Chained (Iron Chain)" : " is Unchained (Iron Chain)"), tgt);
                    }
                    break;
                case PendingResolution::NullifyAction::AoeSeat: {
                    if (tgt < 0 || tgt >= n || !players_[tgt].alive) return;
                    Player& def = players_[tgt];
                    const std::string defZh = generalDef(def.general).nameZh;
                    const std::string defEn = generalDef(def.general).nameEn;
                    const std::string aoeZh = cardInfo(nc.card.kind).nameZh;
                    const std::string aoeEn = cardInfo(nc.card.kind).nameEn;
                    PromptKind need = (nc.card.kind == CardKind::SavageAssault) ? PromptKind::RespondSlash : PromptKind::RespondDodge;
                    if (need == PromptKind::RespondDodge &&
                        ((def.armor && def.armor->kind == CardKind::EightDiagrams) ||
                         (def.hasGeneral(GeneralId::WolongZhuge) && !def.armor))) {
                        Card j = performJudgment(tgt, JudgeReason::EightDiagrams, "八卦阵", "Eight Diagrams");
                        if (j.isRed()) {
                            addLog(defZh + "【八卦阵】抵消【" + aoeZh + "】",
                                   defEn + " Eight Diagrams blocks " + aoeEn, tgt);
                            if (def.alive && def.hasGeneral(GeneralId::ZhangJiao)) {
                                triggerZhangJiaoThunder(tgt, src);
                            }
                            return;
                        } else {
                            addLog(defZh + "【八卦阵】判定黑色，未生效",
                                   defEn + " Eight Diagrams: Black (fails)", tgt);
                        }
                    }
                    if (def.isHuman && playerHasAnyResponse(tgt, need)) {
                        prompt_ = PendingPrompt{};
                        prompt_.kind = need;
                        prompt_.playerSeat = tgt;
                        prompt_.sourceSeat = src;
                        prompt_.neededCount = 1;
                        prompt_.triggerCard = nc.card.kind;
                        prompt_.msgZh = (need == PromptKind::RespondSlash) ? "南蛮入侵：请打出【杀】或取消受1伤" : "万箭齐发：请打出【闪】或取消受1伤";
                        prompt_.msgEn = (need == PromptKind::RespondSlash) ? "Savages: play Slash or take 1 dmg" : "Archery: play Dodge or take 1 dmg";
                        return;
                    }
                    int idx = def.isHuman ? -1 : aiChooseResponseCard(tgt, need, src, nc.card.kind);
                    if (idx >= 0) {
                        Card rc = takeCardAtIndex(tgt, idx);
                        discardCard(rc);
                        pushTableCard(rc);
                        emitCardPass(tgt, -1, rc);
                        bool exact = (need == PromptKind::RespondSlash) ? rc.isSlash() : (rc.kind == CardKind::Dodge);
                        const char* reqZh = (need == PromptKind::RespondSlash) ? "【杀】" : "【闪】";
                        const char* reqEn = (need == PromptKind::RespondSlash) ? "Slash" : "Dodge";
                        if (exact) {
                            addLog(defZh + " 打出 " + formatCardShort(rc, Lang::ZH) + " 响应【" + aoeZh + "】",
                                   defEn + " plays " + formatCardShort(rc, Lang::EN) + " vs " + aoeEn, tgt);
                        } else {
                            addLog(defZh + " 将 " + formatCardShort(rc, Lang::ZH) + " 当" + reqZh + "响应【" + aoeZh + "】",
                                   defEn + " plays " + formatCardShort(rc, Lang::EN) + " as " + reqEn + " vs " + aoeEn, tgt);
                        }
                        if (need == PromptKind::RespondDodge && def.alive && def.hasGeneral(GeneralId::ZhangJiao)) {
                            triggerZhangJiaoThunder(tgt, src);
                        }
                        return;
                    } else if (!def.isHuman && need == PromptKind::RespondSlash &&
                               def.weapon && def.weapon->kind == CardKind::Spear && def.hand.size() >= 2 &&
                               (def.hp <= 2 || def.hand.size() >= 3)) {
                        // AI Serpent Spear response to Savage Assault
                        int w1 = 0, w2 = 1;
                        if (aiCardKeepValue(*this, tgt, def.hand[w2]) < aiCardKeepValue(*this, tgt, def.hand[w1])) std::swap(w1, w2);
                        for (int k = 2; k < static_cast<int>(def.hand.size()); ++k) {
                            int kv = aiCardKeepValue(*this, tgt, def.hand[k]);
                            if (kv < aiCardKeepValue(*this, tgt, def.hand[w1])) { w2 = w1; w1 = k; }
                            else if (kv < aiCardKeepValue(*this, tgt, def.hand[w2])) { w2 = k; }
                        }
                        if (w1 < w2) std::swap(w1, w2);
                        Card c1 = removeHandCard(tgt, w1, true);
                        Card c2 = removeHandCard(tgt, w2, true);
                        if (tgt != currentSeat_) onLoseCardOffTurn(tgt);
                        discardCard(c1); discardCard(c2);
                        pushTableCard(c1);
                        addLog(defZh + "【丈八蛇矛】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【杀】响应【" + aoeZh + "】",
                               defEn + " [Serpent Spear] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Slash vs " + aoeEn, tgt);
                        return;
                    } else {
                        dealDamage(src, tgt, 1, DamageType::Normal, &nc.card, false, false, false, false, nc.hasCauseCard2 ? &nc.card2 : nullptr);
                        if (!resStack_.empty() && resStack_.back().type == PendingResolution::Type::AoeNextTarget) {
                            return;
                        }
                    }
                    break;
                }
                default:
                    break;
            }
            continue;
        }

        if (topType == PendingResolution::Type::IronChainNext) {
            int n = numPlayers();
            if (resStack_.back().aoeCursor >= n) {
                resStack_.pop_back();
                continue;
            }
            int origin = (resStack_.back().aoeOriginSeat >= 0) ? resStack_.back().aoeOriginSeat : currentSeat_;
            int from = resStack_.back().sourceSeat;
            int dmg = resStack_.back().damage;
            DamageType dt = resStack_.back().dmgType;
            int s = (origin + resStack_.back().aoeCursor) % n;
            resStack_.back().aoeCursor++;
            if (players_[s].alive && players_[s].chained) {
                // Do NOT unchain before dealDamage: XiaoQiao 天香 may prevent damage and stay chained!
                // Passing fromIronChain=true prevents nested IronChainNext while unchaining inside dealDamageAfterTianXiang.
                addLog("【铁索连环】传导属性伤害至 " + actorZh(s),
                       "Iron Chain propagates elemental dmg to " + actorEn(s), -1, s);
                dealDamage(from, s, dmg, dt, nullptr, false, false, false, true);
            }
            continue;
        }

        if (topType == PendingResolution::Type::KuRouDraw) {
            int s = resStack_.back().sourceSeat;
            resStack_.pop_back();
            if (players_[s].alive) {
                drawCards(s, 2);
                addLog(actorZh(s) + "【苦肉】摸2张牌", actorEn(s) + " [Self-Harm]: draws 2", s);
            }
            continue;
        }

        if (topType == PendingResolution::Type::QiangXiDamage) {
            int s = resStack_.back().sourceSeat;
            int t = resStack_.back().targetSeat;
            resStack_.pop_back();
            if (players_[s].alive && players_[t].alive) {
                dealDamage(s, t, 1, DamageType::Normal);
            }
            continue;
        }

        if (topType == PendingResolution::Type::LiuLiChoice) {
            PendingResolution lr = resStack_.back();
            Player& def = players_[lr.targetSeat];
            if (!def.alive) { resStack_.pop_back(); continue; }
            auto liuliTargets = validLiuLiTargets(lr.targetSeat, lr.sourceSeat);
            if (def.isHuman && (!def.hand.empty() || def.totalEquips() > 0) && !liuliTargets.empty()) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::RespondLiuLi;
                prompt_.playerSeat = lr.targetSeat;
                prompt_.sourceSeat = lr.sourceSeat;
                prompt_.triggerCard = lr.card.kind;
                prompt_.msgZh = std::string(generalDef(players_[lr.sourceSeat].general).nameZh) + "对你出杀！【流离】选1牌+攻击范围内目标转移，或跳过";
                prompt_.msgEn = std::string(generalDef(players_[lr.sourceSeat].general).nameEn) + " Slashes! [Exile] pick 1 card + target in range, or Skip";
                return;
            }
            resStack_.pop_back();
            resolveSlashAfterLiuLi(lr.sourceSeat, lr.card, lr.targetSeat, lr.damage, lr.dmgType, lr.ignoreArmor, lr.isFreeSlash, lr.hasCauseCard2 ? &lr.card2 : nullptr);
            continue;
        }

        if (topType == PendingResolution::Type::SlashTarget) {
            int t = resStack_.back().targetSeat;
            Player& def = players_[t];
            if (!def.alive) { resStack_.pop_back(); continue; }

            if (def.isHuman && playerHasAnyResponse(t, PromptKind::RespondDodge)) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::RespondDodge;
                prompt_.playerSeat = t;
                prompt_.sourceSeat = resStack_.back().sourceSeat;
                prompt_.neededCount = resStack_.back().dodgesNeeded;
                prompt_.triggerCard = resStack_.back().card.kind;
                prompt_.msgZh = std::string(generalDef(players_[resStack_.back().sourceSeat].general).nameZh) + "对你出杀，请出【闪】(需" + std::to_string(resStack_.back().dodgesNeeded) + "张)";
                prompt_.msgEn = std::string(generalDef(players_[resStack_.back().sourceSeat].general).nameEn) + " Slashes! Play Dodge (" + std::to_string(resStack_.back().dodgesNeeded) + ")";
                return;
            }
            int idx = def.isHuman ? -1 : aiChooseResponseCard(t, PromptKind::RespondDodge, resStack_.back().sourceSeat, resStack_.back().card.kind);
            if (idx >= 0) {
                Card dc = takeCardAtIndex(t, idx);
                discardCard(dc);
                pushTableCard(dc);
                emitCardPass(t, -1, dc);
                resStack_.back().dodgesNeeded--;
                int src = resStack_.back().sourceSeat;
                int dmg = resStack_.back().damage;
                DamageType dt = resStack_.back().dmgType;
                bool ignArmor = resStack_.back().ignoreArmor;
                Card cc = resStack_.back().card;
                bool hasC2 = resStack_.back().hasCauseCard2;
                Card cc2 = resStack_.back().card2;
                bool done = (resStack_.back().dodgesNeeded <= 0);
                if (done) {
                    resStack_.pop_back();
                }
                if (dc.kind == CardKind::Dodge) {
                    addLog(actorZh(t) + " 打出 " + formatCardShort(dc, Lang::ZH),
                           actorEn(t) + " plays " + formatCardShort(dc, Lang::EN), t);
                } else {
                    addLog(actorZh(t) + " 将 " + formatCardShort(dc, Lang::ZH) + " 当【闪】打出",
                           actorEn(t) + " plays " + formatCardShort(dc, Lang::EN) + " as Dodge", t);
                }
                // ZhangJiao 雷击 on Dodge
                if (def.alive && def.hasGeneral(GeneralId::ZhangJiao)) {
                    triggerZhangJiaoThunder(t, src);
                }
                // Eight Diagrams / Wolong 八阵: if a 2nd Dodge is still needed (e.g. Lu Bu / Dong Zhuo), allow a fresh judgment!
                if (!done && def.alive && !ignArmor &&
                    ((def.armor && def.armor->kind == CardKind::EightDiagrams) ||
                     (def.hasGeneral(GeneralId::WolongZhuge) && !def.armor))) {
                    Card ej = performJudgment(t, JudgeReason::EightDiagrams, "八卦阵", "8 Diagrams");
                    if (ej.isRed()) {
                        resStack_.back().dodgesNeeded--;
                        addLog(actorZh(t) + "【八卦阵】判定红色，视为打出【闪】！",
                               actorEn(t) + " Eight Diagrams: Red -> Dodge!", t);
                        if (def.hasGeneral(GeneralId::ZhangJiao)) {
                            triggerZhangJiaoThunder(t, src);
                        }
                        if (resStack_.back().dodgesNeeded <= 0) {
                            resStack_.pop_back();
                            done = true;
                        }
                    } else {
                        addLog(actorZh(t) + "【八卦阵】判定黑色，未生效",
                               actorEn(t) + " Eight Diagrams: Black (fails)", t);
                    }
                }
                if (done && state_ == GameState::Playing) {
                    onSlashDodged(src, t, dmg, dt, ignArmor, cc, hasC2 ? &cc2 : nullptr);
                }
            } else {
                // Hit!
                int src = resStack_.back().sourceSeat;
                int dmg = resStack_.back().damage;
                DamageType dt = resStack_.back().dmgType;
                bool ignArmor = resStack_.back().ignoreArmor;
                Card cc = resStack_.back().card;
                bool hasC2 = resStack_.back().hasCauseCard2;
                Card cc2 = resStack_.back().card2;
                resStack_.pop_back();
                onSlashHit(src, t, dmg, dt, ignArmor, cc, hasC2 ? &cc2 : nullptr);
            }
            continue;
        }

        if (topType == PendingResolution::Type::AoeNextTarget) {
            int n = numPlayers();
            int src = resStack_.back().sourceSeat;
            int origin = (resStack_.back().aoeOriginSeat >= 0) ? resStack_.back().aoeOriginSeat : src;
            Card aoeCard = resStack_.back().card;
            if (resStack_.back().aoeCursor >= n) {
                resStack_.pop_back();
                // ZhuRong 巨象: claim Savage Assault card after resolution
                if (aoeCard.kind == CardKind::SavageAssault && aoeCard.id != 0) {
                    for (int i = 0; i < n; ++i) {
                        if (i != origin && players_[i].alive && players_[i].hasGeneral(GeneralId::ZhuRong)) {
                            for (int di = static_cast<int>(discardPile_.size()) - 1; di >= 0; --di) {
                                if (discardPile_[di].id == aoeCard.id) {
                                    Card claimed = discardPile_[di];
                                    discardPile_.erase(discardPile_.begin() + di);
                                    players_[i].hand.push_back(claimed);
                                    addLog(actorZh(i) + "【巨象】收走了【南蛮入侵】！", actorEn(i) + " [Giant Elephant]: claims Savage Assault!", i);
                                    break;
                                }
                            }
                            break;
                        }
                    }
                }
                continue;
            }
            int t = (origin + resStack_.back().aoeCursor) % n;
            resStack_.back().aoeCursor++;
            Player& def = players_[t];
            if (!def.alive) continue;

            const std::string defZh = generalDef(def.general).nameZh;
            const std::string defEn = generalDef(def.general).nameEn;
            const std::string aoeZh = cardInfo(aoeCard.kind).nameZh;
            const std::string aoeEn = cardInfo(aoeCard.kind).nameEn;

            // MengHuo / ZhuRong immune to Savage Assault
            if (aoeCard.kind == CardKind::SavageAssault &&
                (def.hasGeneral(GeneralId::MengHuo) || def.hasGeneral(GeneralId::ZhuRong))) {
                addLog(defZh + " 免疫【" + aoeZh + "】",
                       defEn + " immune to " + aoeEn, t);
                return;
            }
            // Vine Armor immune to Savages & Archery
            if (def.armor && def.armor->kind == CardKind::VineArmor) {
                addLog(defZh + "【藤甲】免疫【" + aoeZh + "】",
                       defEn + " Vine Armor blocks " + aoeEn, t);
                return;
            }
            // JiaXu 帷幕 immune to black Savages (respecting XiaoQiao 红颜)
            if (effectiveIsBlack(origin, aoeCard) && def.hasGeneral(GeneralId::JiaXu)) {
                addLog(defZh + "【帷幕】免疫【" + aoeZh + "】",
                       defEn + " Curtain blocks " + aoeEn, t);
                return;
            }
            pushNullifyCheck(PendingResolution::NullifyAction::AoeSeat, t, aoeCard, src);
            if (resStack_.size() >= 2 && resStack_[resStack_.size() - 2].hasCauseCard2) {
                resStack_.back().card2 = resStack_[resStack_.size() - 2].card2;
                resStack_.back().hasCauseCard2 = true;
            }
            continue;
        }

        if (topType == PendingResolution::Type::DuelStep) {
            int responder = resStack_.back().duelAttacker;
            int other = resStack_.back().duelDefender;
            Player& p = players_[responder];
            if (!p.alive || !players_[other].alive) {
                resStack_.pop_back();
                continue;
            }
            if (p.isHuman && playerHasAnyResponse(responder, PromptKind::RespondSlash)) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::RespondSlash;
                prompt_.playerSeat = responder;
                prompt_.sourceSeat = other;
                prompt_.neededCount = resStack_.back().duelSlashesNeed;
                prompt_.triggerCard = CardKind::Duel;
                prompt_.msgZh = "决斗：请打出【杀】或取消受1伤";
                prompt_.msgEn = "Duel: play Slash or take 1 dmg";
                return;
            }
            int idx = p.isHuman ? -1 : aiChooseResponseCard(responder, PromptKind::RespondSlash, other, CardKind::Duel);
            if (idx >= 0) {
                Card rc = takeCardAtIndex(responder, idx);
                discardCard(rc);
                pushTableCard(rc);
                emitCardPass(responder, -1, rc);
                if (responder == currentSeat_ && phase_ == TurnPhase::Play) p.slashPlayedThisTurn = true;
                if (rc.isSlash()) {
                    addLog(actorZh(responder) + " 打出 " + formatCardShort(rc, Lang::ZH) + " 响应【决斗】",
                           actorEn(responder) + " plays " + formatCardShort(rc, Lang::EN) + " (Duel)", responder);
                } else {
                    addLog(actorZh(responder) + " 将 " + formatCardShort(rc, Lang::ZH) + " 当【杀】响应【决斗】",
                           actorEn(responder) + " plays " + formatCardShort(rc, Lang::EN) + " as Slash (Duel)", responder);
                }
                resStack_.back().duelSlashesNeed--;
                if (resStack_.back().duelSlashesNeed <= 0) {
                    std::swap(resStack_.back().duelAttacker, resStack_.back().duelDefender);
                    resStack_.back().duelSlashesNeed = players_[resStack_.back().duelDefender].hasGeneral(GeneralId::LuBu) ? 2 : 1;
                }
            } else {
                int dmg = 1 + (players_[other].luoyiActive ? 1 : 0);
                Card cc = resStack_.back().card;
                resStack_.pop_back();
                dealDamage(other, responder, dmg, DamageType::Normal, &cc);
            }
            continue;
        }

        if (topType == PendingResolution::Type::GraceNextPicker) {
            int n = numPlayers();
            if (resStack_.back().aoeCursor >= n || gracePool_.empty()) {
                if (!gracePool_.empty()) {
                    std::string remZh, remEn;
                    for (const auto& c : gracePool_) {
                        if (!remZh.empty()) { remZh += "、"; remEn += ", "; }
                        remZh += formatCardShort(c, Lang::ZH);
                        remEn += formatCardShort(c, Lang::EN);
                        discardCard(c);
                    }
                    addLog("【五谷丰登】余牌弃置：" + remZh,
                           "Amazing Grace leftover discarded: " + remEn);
                }
                gracePool_.clear();
                resStack_.pop_back();
                continue;
            }
            int src = resStack_.back().sourceSeat;
            Card gCard = resStack_.back().card;
            int s = (src + resStack_.back().aoeCursor) % n;
            resStack_.back().aoeCursor++;
            if (!players_[s].alive) continue;
            pushNullifyCheck(PendingResolution::NullifyAction::AmazingGraceSeat, s, gCard, src);
            continue;
        }

        if (topType == PendingResolution::Type::CollateralSlash) {
            PendingResolution cpr = resStack_.back();
            int src = cpr.sourceSeat;
            int tgt = cpr.targetSeat;
            int victim = cpr.targetSeat2;
            if (tgt < 0 || tgt >= numPlayers() || !players_[tgt].alive || !players_[tgt].weapon.has_value()) {
                resStack_.pop_back();
                continue;
            }
            bool victimValid = (victim >= 0 && victim < numPlayers() && players_[victim].alive &&
                                distance(tgt, victim) <= attackRange(tgt) &&
                                !(players_[victim].hasGeneral(GeneralId::ZhugeLiang) && players_[victim].hand.empty()));
            if (players_[tgt].isHuman && victimValid && playerHasAnyResponse(tgt, PromptKind::RespondSlash)) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::RespondSlash;
                prompt_.playerSeat = tgt;
                prompt_.sourceSeat = src;
                prompt_.neededCount = 1;
                prompt_.triggerCard = CardKind::Collateral;
                prompt_.msgZh = "借刀杀人：对 " + std::string(generalDef(players_[victim].general).nameZh) + " 出【杀】，或取消交出武器";
                prompt_.msgEn = "Collateral: play Slash on " + std::string(generalDef(players_[victim].general).nameEn) + " or surrender weapon";
                return;
            }
            resStack_.pop_back();
            int slashIdx = -1;
            if (!players_[tgt].isHuman && victimValid) {
                int cand = aiChooseResponseCard(tgt, PromptKind::RespondSlash, src, CardKind::Collateral);
                if (cand >= 0) {
                    bool wantsSlash = (hostilityScore(tgt, victim) > 0.0f) ||
                                      (players_[tgt].weapon->kind == CardKind::Crossbow ||
                                       players_[tgt].weapon->kind == CardKind::Qinggang ||
                                       players_[tgt].weapon->kind == CardKind::Axe ||
                                       players_[tgt].weapon->kind == CardKind::Blade ||
                                       players_[tgt].weapon->kind == CardKind::Spear);
                    if (wantsSlash) slashIdx = cand;
                }
            }
            if (slashIdx >= 0) {
                Card sc = takeCardAtIndex(tgt, slashIdx);
                discardCard(sc);
                pushTableCard(sc);
                if (sc.isSlash()) {
                    addLog(actorZh(tgt) + " 打出 " + formatCardShort(sc, Lang::ZH) + " 响应【借刀杀人】！",
                           actorEn(tgt) + " plays " + formatCardShort(sc, Lang::EN) + " for Collateral!", tgt, victim);
                } else {
                    addLog(actorZh(tgt) + " 将 " + formatCardShort(sc, Lang::ZH) + " 当【杀】响应【借刀杀人】！",
                           actorEn(tgt) + " plays " + formatCardShort(sc, Lang::EN) + " as Slash for Collateral!", tgt, victim);
                    sc.kind = CardKind::Slash;
                }
                if (tgt == currentSeat_ && phase_ == TurnPhase::Play) players_[tgt].slashPlayedThisTurn = true;
                executeSlash(tgt, sc, victim, true);
                if (prompt_.kind != PromptKind::None) return;
            } else if (src >= 0 && src < numPlayers() && players_[src].alive && players_[tgt].weapon.has_value()) {
                Card wp = *players_[tgt].weapon;
                players_[tgt].weapon.reset();
                players_[src].hand.push_back(wp);
                addLog(std::string(generalDef(players_[tgt].general).nameZh) + " 交出【" + cardInfo(wp.kind).nameZh + "】",
                       std::string(generalDef(players_[tgt].general).nameEn) + " hands over " + cardInfo(wp.kind).nameEn, tgt);
                onLoseEquip(tgt, wp);
            }
            continue;
        }

        if (topType == PendingResolution::Type::DyingNextSaver) {
            int v = resStack_.back().dyingVictim;
            int killer = resStack_.back().dyingKiller;
            bool ztSaved = players_[v].hasGeneral(GeneralId::ZhouTai) && !players_[v].buquCards.empty() && !hasBuquDuplicate(players_[v]);
            if (!players_[v].alive || players_[v].hp > 0 || ztSaved) {
                resStack_.pop_back();
                continue;
            }
            int n = numPlayers();
            if (resStack_.back().aoeCursor >= n) {
                resStack_.pop_back();
                handleDeath(v, killer);
                continue;
            }
            int s = (currentSeat_ + resStack_.back().aoeCursor) % n;
            resStack_.back().aoeCursor++;
            Player& saver = players_[s];
            if (!saver.alive) continue;
            // JiaXu 完杀: on JiaXu's turn, only the dying hero can use Peach
            if (players_[currentSeat_].hasGeneral(GeneralId::JiaXu) && s != v) continue;

            if (saver.isHuman && playerHasAnyResponse(s, PromptKind::RespondPeach)) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::RespondPeach;
                prompt_.playerSeat = s;
                prompt_.dyingSeat = v;
                prompt_.neededCount = 1;
                prompt_.msgZh = std::string(generalDef(players_[v].general).nameZh) + "濒死！是否出【桃】救援？";
                prompt_.msgEn = std::string(generalDef(players_[v].general).nameEn) + " DYING! Play Peach?";
                return;
            }
            int idx = saver.isHuman ? -1 : aiChooseResponseCard(s, PromptKind::RespondPeach, v, CardKind::Peach);
            if (idx >= 0) {
                Card pc = takeCardAtIndex(s, idx);
                discardCard(pc);
                pushTableCard(pc);
                emitCardPass(s, v, pc);
                healPlayer(v, 1);
                recordActionBelief(s, v, false, 3);
                if (pc.kind == CardKind::Peach || (s == v && pc.kind == CardKind::Wine)) {
                    addLog(actorZh(s) + " 使用 " + formatCardShort(pc, Lang::ZH) + " 救回 " + actorZh(v),
                           actorEn(s) + " uses " + formatCardShort(pc, Lang::EN) + " to save " + actorEn(v) + "!", s, v);
                } else {
                    const char* asZh = (s == v && saver.hasGeneral(GeneralId::DongZhuo) && effectiveSuit(s, pc) == Suit::Spade) ? "【酒】" : "【桃】";
                    const char* asEn = (s == v && saver.hasGeneral(GeneralId::DongZhuo) && effectiveSuit(s, pc) == Suit::Spade) ? "Wine" : "Peach";
                    addLog(actorZh(s) + " 将 " + formatCardShort(pc, Lang::ZH) + " 当" + asZh + "救回 " + actorZh(v),
                           actorEn(s) + " plays " + formatCardShort(pc, Lang::EN) + " as " + asEn + " to save " + actorEn(v) + "!", s, v);
                }
                bool stillDying = players_[v].hp <= 0 &&
                    !(players_[v].hasGeneral(GeneralId::ZhouTai) && !players_[v].buquCards.empty() && !hasBuquDuplicate(players_[v]));
                if (stillDying) {
                    resStack_.back().aoeCursor--;
                }
            }
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::DeferredSlash) {
            PendingResolution pr = resStack_.back();
            resStack_.pop_back();
            if (pr.sourceSeat >= 0 && pr.sourceSeat < numPlayers() && players_[pr.sourceSeat].alive &&
                pr.targetSeat >= 0 && pr.targetSeat < numPlayers() && players_[pr.targetSeat].alive) {
                if (pr.damage > 0) players_[pr.sourceSeat].wineActive = true;
                executeSlash(pr.sourceSeat, pr.card, pr.targetSeat, true, true, pr.hasCauseCard2 ? &pr.card2 : nullptr);
                if (prompt_.kind != PromptKind::None) return;
            }
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::LeiJiChoice) {
            PendingResolution lr = resStack_.back();
            int zjSeat = lr.sourceSeat;
            if (zjSeat < 0 || zjSeat >= numPlayers() || !players_[zjSeat].alive || !players_[zjSeat].isHuman) {
                resStack_.pop_back();
                continue;
            }
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != zjSeat && players_[i].alive) vt.push_back(i);
            }
            if (vt.empty()) { resStack_.pop_back(); continue; }
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::LeiJi;
            prompt_.playerSeat = zjSeat;
            prompt_.minTargets = 1;
            prompt_.maxTargets = 1;
            prompt_.canSkip = true;
            prompt_.validTargets = std::move(vt);
            prompt_.okLabelZh = "雷 击";
            prompt_.okLabelEn = "Thunder";
            prompt_.msgZh = "【雷击】选1名角色进行判定(黑桃受2点雷电伤害)？";
            prompt_.msgEn = "[Thunder] Pick 1 target to judge (Spade = 2 thunder dmg)?";
            return;
        }

        if (resStack_.back().type == PendingResolution::Type::LuanWuNext) {
            int n = numPlayers();
            int src = resStack_.back().sourceSeat;
            if (resStack_.back().aoeCursor >= n) {
                resStack_.pop_back();
                continue;
            }
            int s = (src + resStack_.back().aoeCursor) % n;
            resStack_.back().aoeCursor++;
            if (s == src || !players_[s].alive) continue;
            // Find nearest alive other player(s) to seat s
            int minDist = 999;
            for (int i = 0; i < n; ++i) {
                if (i == s || !players_[i].alive) continue;
                int d = distance(s, i);
                if (d < minDist) minDist = d;
            }
            std::vector<int> nearest;
            for (int i = 0; i < n; ++i) {
                if (i == s || !players_[i].alive) continue;
                if (distance(s, i) == minDist && distance(s, i) <= attackRange(s) &&
                    !(players_[i].hasGeneral(GeneralId::ZhugeLiang) && players_[i].hand.empty())) {
                    nearest.push_back(i);
                }
            }
            if (players_[s].isHuman && !nearest.empty() && playerHasAnyResponse(s, PromptKind::RespondSlash)) {
                bool hasSpear = (players_[s].weapon && players_[s].weapon->kind == CardKind::Spear && players_[s].hand.size() >= 2);
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::LuanWuSlash;
                prompt_.playerSeat = s;
                prompt_.sourceSeat = src;
                prompt_.minCards = 1;
                prompt_.maxCards = hasSpear ? 2 : 1;
                prompt_.minTargets = 1;
                prompt_.maxTargets = 1;
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(nearest);
                prompt_.okLabelZh = "出 杀";
                prompt_.okLabelEn = "Slash";
                prompt_.msgZh = "【乱武】对距离最近的角色出【杀】，或跳过失去1点体力";
                prompt_.msgEn = "[Chaos] Play Slash on a nearest hero, or Skip to lose 1 HP";
                return;
            }
            int slashIdx = -1;
            int bestTgt = -1;
            if (!players_[s].isHuman && !nearest.empty()) {
                float bestH = -1e9f;
                for (int nt : nearest) {
                    float h = hostilityScore(s, nt);
                    if (h > bestH) { bestH = h; bestTgt = nt; }
                }
                if (bestTgt >= 0 && (bestH > 0.0f || players_[s].hp <= 2)) {
                    slashIdx = aiChooseResponseCard(s, PromptKind::RespondSlash, bestTgt, CardKind::Slash);
                }
            }
            if (slashIdx >= 0 && bestTgt >= 0) {
                Card sc = takeCardAtIndex(s, slashIdx);
                discardCard(sc);
                pushTableCard(sc);
                if (!sc.isSlash()) {
                    addLog(actorZh(s) + " 将 " + formatCardShort(sc, Lang::ZH) + " 当【杀】响应【乱武】",
                           actorEn(s) + " plays " + formatCardShort(sc, Lang::EN) + " as Slash ([Chaos])", s, bestTgt);
                    sc.kind = CardKind::Slash;
                }
                executeSlash(s, sc, bestTgt, true);
                if (prompt_.kind != PromptKind::None) return;
            } else {
                players_[s].hp -= 1;
                addLog(actorZh(s) + " 未出【杀】，因【乱武】失去1点体力 (HP:" + std::to_string(players_[s].hp) + ")",
                       actorEn(s) + " loses 1 HP to [Chaos] (HP:" + std::to_string(players_[s].hp) + ")", s);
                if (players_[s].hp <= 0) {
                    handleDying(s, -1);
                    if (prompt_.kind != PromptKind::None) return;
                }
            }
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::NirvanaChoice ||
            resStack_.back().type == PendingResolution::Type::FeatherFanChoice ||
            resStack_.back().type == PendingResolution::Type::IceSwordChoice ||
            resStack_.back().type == PendingResolution::Type::HalberdChoice ||
            resStack_.back().type == PendingResolution::Type::AxeChoice ||
            resStack_.back().type == PendingResolution::Type::BladeChoice ||
            resStack_.back().type == PendingResolution::Type::DoubleSwordsChoice) {
            return; // Waiting on SkillChoice prompt
        }

        if (resStack_.back().type == PendingResolution::Type::LieRenChoice) {
            PendingResolution& lr = resStack_.back();
            int zrSeat = lr.sourceSeat;
            int vicSeat = lr.targetSeat;
            if (zrSeat >= 0 && zrSeat < numPlayers() && players_[zrSeat].alive && players_[zrSeat].isHuman &&
                vicSeat >= 0 && vicSeat < numPlayers() && players_[vicSeat].alive &&
                !players_[zrSeat].hand.empty() && !players_[vicSeat].hand.empty()) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::LieRenClash;
                prompt_.playerSeat = zrSeat;
                prompt_.sourceSeat = vicSeat;
                prompt_.minCards = 1;
                prompt_.maxCards = 1;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "烈刃拼点";
                prompt_.okLabelEn = "Clash";
                prompt_.msgZh = "【烈刃】选1张手牌与 " + actorZh(vicSeat) + " 拼点（赢则抢1牌），或跳过？";
                prompt_.msgEn = "[Fierce Blade] Pick 1 hand card to clash with " + actorEn(vicSeat) + ", or Skip?";
                return;
            }
            resStack_.pop_back();
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::BaoNueChoice) {
            PendingResolution& bn = resStack_.back();
            int qSeat = bn.sourceSeat;
            int ldSeat = bn.targetSeat;
            if (bn.damage > 0 && qSeat >= 0 && qSeat < numPlayers() && players_[qSeat].alive && players_[qSeat].isHuman &&
                ldSeat >= 0 && ldSeat < numPlayers() && players_[ldSeat].alive &&
                players_[ldSeat].hp < players_[ldSeat].maxHp) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::BaoNueJudge;
                prompt_.playerSeat = qSeat;
                prompt_.sourceSeat = ldSeat;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "暴虐判定";
                prompt_.okLabelEn = "Judge";
                prompt_.msgZh = "【暴虐】是否为主公 " + actorZh(ldSeat) + " 判定（黑桃回1血，剩" + std::to_string(bn.damage) + "次）？";
                prompt_.msgEn = "[Tyranny] Judge for Lord " + actorEn(ldSeat) + " (Spade = +1 HP, " + std::to_string(bn.damage) + " left)?";
                return;
            }
            resStack_.pop_back();
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::BeiGeChoice) {
            PendingResolution& bg = resStack_.back();
            int cwjSeat = bg.sourceSeat;
            int vicSeat = bg.targetSeat;
            if (cwjSeat >= 0 && cwjSeat < numPlayers() && players_[cwjSeat].alive && players_[cwjSeat].isHuman &&
                vicSeat >= 0 && vicSeat < numPlayers() && players_[vicSeat].alive &&
                (!players_[cwjSeat].hand.empty() || players_[cwjSeat].totalEquips() > 0)) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::BeiGeDrop;
                prompt_.playerSeat = cwjSeat;
                prompt_.sourceSeat = vicSeat;
                prompt_.minCards = 1;
                prompt_.maxCards = 1;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "发动悲歌";
                prompt_.okLabelEn = "Lament";
                prompt_.msgZh = "【悲歌】" + actorZh(vicSeat) + "受【杀】伤，弃1张牌判定，或跳过？";
                prompt_.msgEn = "[Lament] " + actorEn(vicSeat) + " took Slash dmg: discard 1 card to judge, or Skip?";
                return;
            }
            resStack_.pop_back();
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::GangLieChoice) {
            PendingResolution& gr = resStack_.back();
            int xhdSeat = gr.sourceSeat;
            int vicSeat = gr.targetSeat;
            if (vicSeat >= 0 && vicSeat < numPlayers() && players_[vicSeat].alive &&
                players_[vicSeat].isHuman && players_[vicSeat].hand.size() >= 2) {
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::GangLie;
                prompt_.playerSeat = vicSeat;
                prompt_.sourceSeat = xhdSeat;
                prompt_.minCards = 2;
                prompt_.maxCards = 2;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "弃2张牌";
                prompt_.okLabelEn = "Discard 2";
                prompt_.msgZh = actorZh(xhdSeat) + "【刚烈】生效：弃置2张手牌，否则受到1点伤害";
                prompt_.msgEn = actorEn(xhdSeat) + " [Unyielding]: discard 2 cards or take 1 dmg";
                return;
            }
            resStack_.pop_back();
            if (vicSeat >= 0 && vicSeat < numPlayers() && players_[vicSeat].alive) {
                dealDamage(xhdSeat, vicSeat, 1, DamageType::Normal);
            }
            continue;
        }

        if (resStack_.back().type == PendingResolution::Type::JieMingChoice) {
            PendingResolution& jr = resStack_.back();
            int xySeat = jr.sourceSeat;
            if (jr.damage <= 0 || xySeat < 0 || xySeat >= numPlayers() || !players_[xySeat].alive || !players_[xySeat].isHuman) {
                resStack_.pop_back();
                continue;
            }
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (!players_[i].alive) continue;
                int cap = std::min(5, players_[i].maxHp);
                if (static_cast<int>(players_[i].hand.size()) < cap) vt.push_back(i);
            }
            if (vt.empty()) {
                resStack_.pop_back();
                continue;
            }
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::JieMing;
            prompt_.playerSeat = xySeat;
            prompt_.minTargets = 1;
            prompt_.maxTargets = 1;
            prompt_.canSkip = true;
            prompt_.validTargets = std::move(vt);
            prompt_.okLabelZh = "节 命";
            prompt_.okLabelEn = "Devotion";
            prompt_.msgZh = "【节命】选1名角色将手牌补至体力上限(至多5张)(剩" + std::to_string(jr.damage) + "次)";
            prompt_.msgEn = "[Devotion] Pick 1 target to draw up to maxHP (max 5) (" + std::to_string(jr.damage) + " left)";
            return;
        }

        if (resStack_.back().type == PendingResolution::Type::FangZhuChoice) {
            PendingResolution& fr = resStack_.back();
            int cpSeat = fr.sourceSeat;
            if (cpSeat < 0 || cpSeat >= numPlayers() || !players_[cpSeat].alive || !players_[cpSeat].isHuman) {
                resStack_.pop_back();
                continue;
            }
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != cpSeat && players_[i].alive) vt.push_back(i);
            }
            if (vt.empty()) {
                resStack_.pop_back();
                continue;
            }
            int drawCnt = std::max(1, players_[cpSeat].maxHp - players_[cpSeat].hp);
            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::FangZhu;
            prompt_.playerSeat = cpSeat;
            prompt_.minTargets = 1;
            prompt_.maxTargets = 1;
            prompt_.canSkip = true;
            prompt_.validTargets = std::move(vt);
            prompt_.okLabelZh = "放 逐";
            prompt_.okLabelEn = "Exile";
            prompt_.msgZh = "【放逐】选1名其他角色摸" + std::to_string(drawCnt) + "张牌并翻面？";
            prompt_.msgEn = "[Exile] Pick 1 other player to draw " + std::to_string(drawCnt) + " & flip?";
            return;
        }

        // Fallback safety
        resStack_.pop_back();
    }

    // If resolution stack is completely drained and no prompt is active:
    if (state_ == GameState::Playing && resStack_.empty() && prompt_.kind == PromptKind::None) {
        if (!players_[currentSeat_].alive) {
            advanceToNextAliveTurn();
        } else if (phase_ == TurnPhase::Judge) {
            runJudgePhase();
        } else if (phase_ == TurnPhase::Play && players_[currentSeat_].isHuman) {
            enterPlayPhase();
        } else if (phase_ == TurnPhase::End) {
            runEndPhase();
        }
    }
}

void GameEngine::dealDamage(int fromSeat, int toSeat, int amount, DamageType type, const Card* causeCard, bool fromSlash, bool ignoreArmor, bool tianXiangDraw, bool fromIronChain, const Card* causeCard2) {
    if (amount <= 0 || toSeat < 0 || toSeat >= numPlayers() || !players_[toSeat].alive) return;
    Player& tgt = players_[toSeat];

    // XiaoQiao 天香: redirect incoming damage BEFORE applying XiaoQiao's own armor modifiers or unchaining
    if (tgt.hasGeneral(GeneralId::XiaoQiao)) {
        if (tgt.isHuman) {
            bool hasRedHeart = false;
            for (const auto& hc : tgt.hand) {
                if (effectiveSuit(toSeat, hc) == Suit::Heart) { hasRedHeart = true; break; }
            }
            std::vector<int> vt;
            for (int i = 0; i < numPlayers(); ++i) {
                if (i != toSeat && players_[i].alive) vt.push_back(i);
            }
            if (hasRedHeart && !vt.empty()) {
                PendingResolution tr{};
                tr.type = PendingResolution::Type::TianXiangResume;
                tr.sourceSeat = fromSeat;
                tr.targetSeat = toSeat;
                tr.damage = amount;
                tr.dmgType = type;
                tr.hasCauseCard = (causeCard != nullptr);
                if (causeCard) tr.card = *causeCard;
                tr.hasCauseCard2 = (causeCard2 != nullptr);
                if (causeCard2) tr.card2 = *causeCard2;
                tr.fromSlash = fromSlash;
                tr.ignoreArmor = ignoreArmor;
                tr.tianXiangDraw = tianXiangDraw;
                tr.isIronChainProp = fromIronChain;
                resStack_.push_back(tr);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::TianXiang;
                prompt_.playerSeat = toSeat;
                prompt_.sourceSeat = fromSeat;
                prompt_.minCards = 1;
                prompt_.maxCards = 1;
                prompt_.minTargets = 1;
                prompt_.maxTargets = 1;
                prompt_.canSkip = true;
                prompt_.validTargets = std::move(vt);
                prompt_.okLabelZh = "天 香";
                prompt_.okLabelEn = "Fragrance";
                prompt_.msgZh = "【天香】弃1张红桃(或黑桃)牌并选1名角色转移此伤害？";
                prompt_.msgEn = "[Fragrance] Discard 1 Heart/Spade & pick target to redirect dmg?";
                return;
            }
        } else {
            int hIdx = aiPickTianXiangCard(toSeat);
            if (hIdx >= 0) {
                int redirect = aiPickTianXiangTarget(toSeat, fromSeat, amount);
                if (redirect >= 0) {
                    Card hc = removeHandCard(toSeat, hIdx);
                    discardCard(hc);
                    recordActionBelief(toSeat, redirect, true, 1);
                    addLog(actorZh(toSeat) + "发动【天香】弃 " + formatCardShort(hc, Lang::ZH) + " 将伤害转移给 " + actorZh(redirect),
                           actorEn(toSeat) + " [Fragrance] drops " + formatCardShort(hc, Lang::EN) + ", redirects dmg to " + actorEn(redirect), toSeat, redirect);
                    // Qinggang ignoreArmor does NOT carry over to TianXiang redirected target!
                    dealDamage(fromSeat, redirect, amount, type, causeCard, fromSlash, false, true, fromIronChain, causeCard2);
                    return;
                }
            }
        }
    }
    dealDamageAfterTianXiang(fromSeat, toSeat, amount, type, causeCard, fromSlash, ignoreArmor, tianXiangDraw, fromIronChain, causeCard2);
}

void GameEngine::dealDamageAfterTianXiang(int fromSeat, int toSeat, int amount, DamageType type, const Card* causeCard, bool fromSlash, bool ignoreArmor, bool tianXiangDraw, bool fromIronChain, const Card* causeCard2) {
    if (toSeat < 0 || toSeat >= numPlayers() || !players_[toSeat].alive || amount <= 0) return;
    Player& tgt = players_[toSeat];

    // Vine Armor: Fire damage +1 (bypassed by Qinggang)
    if (!ignoreArmor && type == DamageType::Fire && tgt.armor && tgt.armor->kind == CardKind::VineArmor) {
        amount += 1;
        addLog(actorZh(toSeat) + "【藤甲】触发，火焰伤害+1！",
               actorEn(toSeat) + " Vine Armor: +1 fire dmg!", toSeat);
    }
    // Silver Lion: cap damage at 1 (bypassed by Qinggang)
    if (!ignoreArmor && tgt.armor && tgt.armor->kind == CardKind::SilverLion && amount > 1) {
        amount = 1;
        addLog(actorZh(toSeat) + "【白银狮子】将伤害减至1点！",
               actorEn(toSeat) + " Silver Lion caps dmg to 1!", toSeat);
    }

    bool triggerChainProp = tgt.chained && (type != DamageType::Normal);
    if (triggerChainProp) tgt.chained = false;
    bool wasChained = triggerChainProp && !fromIronChain;

    tgt.hp -= amount;
    if (fromSeat >= 0) recordActionBelief(fromSeat, toSeat, true, amount * 2);

    const char* dtZh = (type == DamageType::Fire) ? "火焰" : (type == DamageType::Thunder ? "雷电" : "");
    const char* dtEn = (type == DamageType::Fire) ? "fire " : (type == DamageType::Thunder ? "thunder " : "");
    addLog(actorZh(toSeat) + " 受到 " + std::to_string(amount) + " 点" + dtZh + "伤害 (HP:" + std::to_string(tgt.hp) + ")",
           actorEn(toSeat) + " takes " + std::to_string(amount) + " " + dtEn + "dmg (HP:" + std::to_string(tgt.hp) + ")",
           fromSeat, toSeat);

    // WeiYan 狂骨: heal 1 if dist <= 1
    if (fromSeat >= 0 && players_[fromSeat].alive && players_[fromSeat].hasGeneral(GeneralId::WeiYan) &&
        distance(fromSeat, toSeat) <= 1 && players_[fromSeat].hp < players_[fromSeat].maxHp) {
        int beforeHp = players_[fromSeat].hp;
        players_[fromSeat].hp = std::min(players_[fromSeat].maxHp, players_[fromSeat].hp + amount);
        int healed = players_[fromSeat].hp - beforeHp;
        if (healed > 0) {
            addLog(actorZh(fromSeat) + "【狂骨】回复" + std::to_string(healed) + "点体力",
                   actorEn(fromSeat) + " [Wild Bone]: +" + std::to_string(healed) + " HP", fromSeat);
        }
    }

    if (tgt.hp <= 0) {
        // Defer post-damage triggers & Iron Chain until dying rescue resolves!
        PendingResolution pd{};
        pd.type = PendingResolution::Type::PostDamage;
        pd.sourceSeat = fromSeat;
        pd.targetSeat = toSeat;
        pd.damage = amount;
        pd.dmgType = type;
        pd.hasCauseCard = (causeCard != nullptr);
        if (causeCard) pd.card = *causeCard;
        pd.hasCauseCard2 = (causeCard2 != nullptr);
        if (causeCard2) pd.card2 = *causeCard2;
        pd.wasChained = wasChained;
        pd.fromSlash = fromSlash;
        pd.tianXiangDraw = tianXiangDraw;
        resStack_.push_back(pd);
        handleDying(toSeat, fromSeat);
        return;
    }

    runPostDamageEffects(fromSeat, toSeat, amount, type, causeCard, wasChained, fromSlash, tianXiangDraw, causeCard2);
}

void GameEngine::runPostDamageEffects(int fromSeat, int toSeat, int amount, DamageType type,
                                      const Card* causeCard, bool wasChained, bool fromSlash, bool tianXiangDraw, const Card* causeCard2) {
    if (state_ != GameState::Playing) return;
    Player& tgt = players_[toSeat];
    bool survived = tgt.alive && (tgt.hp > 0 || (tgt.hasGeneral(GeneralId::ZhouTai) && !tgt.buquCards.empty() && !hasBuquDuplicate(tgt)));

    // XiaoQiao 天香: target draws cards equal to lost HP (0 if undamaged after rescue)
    if (tianXiangDraw && survived) {
        int lost = std::max(0, tgt.maxHp - std::max(0, tgt.hp));
        if (lost > 0) {
            drawCards(toSeat, lost);
            addLog(actorZh(toSeat) + "【天香】摸" + std::to_string(lost) + "张牌",
                   actorEn(toSeat) + " draws " + std::to_string(lost) + " ([Fragrance])", toSeat);
        }
    }

    // Queue Iron Chain propagation FIRST in turn order starting from currentSeat_
    if (wasChained) {
        PendingResolution ic{};
        ic.type = PendingResolution::Type::IronChainNext;
        ic.sourceSeat = fromSeat;
        ic.targetSeat = toSeat;
        ic.aoeOriginSeat = currentSeat_;
        ic.damage = amount;
        ic.dmgType = type;
        ic.aoeCursor = 0;
        resStack_.push_back(ic);
    }

    // KylinBow: discard horse on Slash hit
    if (fromSlash && fromSeat >= 0 && players_[fromSeat].alive && players_[fromSeat].weapon &&
        players_[fromSeat].weapon->kind == CardKind::KylinBow && tgt.alive) {
        if (tgt.horsePlus) {
            Card h = *tgt.horsePlus; tgt.horsePlus.reset(); discardCard(h);
            addLog(actorZh(fromSeat) + "【麒麟弓】弃置了 " + actorZh(toSeat) + " 的【" + cardInfo(h.kind).nameZh + "】",
                   actorEn(fromSeat) + " Kylin Bow discards " + actorEn(toSeat) + "'s " + cardInfo(h.kind).nameEn, fromSeat, toSeat);
            onLoseEquip(toSeat, h);
        } else if (tgt.horseMinus) {
            Card h = *tgt.horseMinus; tgt.horseMinus.reset(); discardCard(h);
            addLog(actorZh(fromSeat) + "【麒麟弓】弃置了 " + actorZh(toSeat) + " 的【" + cardInfo(h.kind).nameZh + "】",
                   actorEn(fromSeat) + " Kylin Bow discards " + actorEn(toSeat) + "'s " + cardInfo(h.kind).nameEn, fromSeat, toSeat);
            onLoseEquip(toSeat, h);
        }
    }

    // Post-damage triggers if target survived
    if (state_ == GameState::Playing && survived) {
        // ZuoCi 新生: gain 1 new incarnation per 1 damage taken
        if (tgt.general == GeneralId::ZuoCi && !tgt.skillDisabled) {
            size_t before = tgt.zuociPool.size();
            addZuoCiIncarnations(toSeat, amount);
            size_t gained = tgt.zuociPool.size() - before;
            if (gained > 0) {
                addLog("左慈【新生】获得" + std::to_string(gained) + "张新化身牌(共" + std::to_string(tgt.zuociPool.size()) + "张)",
                       "Zuo Ci [Rebirth]: +" + std::to_string(gained) + " incarnation(s) (total " + std::to_string(tgt.zuociPool.size()) + ")", toSeat);
            }
        }
        // CaoCao 奸雄 (reclaim 1 or 2 physical cause cards from discardPile_ without duplication!)
        if (tgt.hasGeneral(GeneralId::CaoCao) && (causeCard != nullptr || causeCard2 != nullptr)) {
            std::string claimedZh, claimedEn;
            auto tryClaim = [&](const Card* cc) {
                if (!cc || cc->id == 0) return;
                for (int i = static_cast<int>(discardPile_.size()) - 1; i >= 0; --i) {
                    if (discardPile_[i].id == cc->id) {
                        Card taken = discardPile_[i];
                        discardPile_.erase(discardPile_.begin() + i);
                        tgt.hand.push_back(taken);
                        if (!claimedZh.empty()) { claimedZh += "、"; claimedEn += ", "; }
                        claimedZh += formatCardShort(taken, Lang::ZH);
                        claimedEn += formatCardShort(taken, Lang::EN);
                        break;
                    }
                }
            };
            tryClaim(causeCard);
            tryClaim(causeCard2);
            if (!claimedZh.empty()) {
                addLog(actorZh(toSeat) + "发动【奸雄】获得 " + claimedZh,
                       actorEn(toSeat) + " [Treachery]: takes " + claimedEn, toSeat);
            }
        }
        // GuoJia 遗计: draw 2*amount and distribute surplus to wounded/needy allies
        if (tgt.hasGeneral(GeneralId::GuoJia)) {
            int drawCnt = 2 * amount;
            drawCards(toSeat, drawCnt);
            int gave = 0;
            int giveBudget = std::min(drawCnt, std::max(0, static_cast<int>(tgt.hand.size()) - std::max(2, tgt.hp)));
            if (giveBudget > 0) {
                int bestAlly = -1;
                float bestNeed = 0.0f;
                for (int i = 0; i < numPlayers(); ++i) {
                    if (i == toSeat || !players_[i].alive || !isFriendlyGuess(toSeat, i)) continue;
                    float need = static_cast<float>(players_[i].maxHp - players_[i].hp) * 2.0f +
                                 std::max(0, 3 - static_cast<int>(players_[i].hand.size()));
                    if (i == lordSeat_) need += 1.0f;
                    if (need > bestNeed) { bestNeed = need; bestAlly = i; }
                }
                if (bestAlly >= 0) {
                    for (int g = 0; g < giveBudget && tgt.hand.size() > 2; ++g) {
                        Card gc = removeHandCard(toSeat, static_cast<int>(tgt.hand.size()) - 1);
                        players_[bestAlly].hand.push_back(gc);
                        ++gave;
                    }
                    if (gave > 0) {
                        recordActionBelief(toSeat, bestAlly, false, 1);
                        addLog(actorZh(toSeat) + "【遗计】摸" + std::to_string(drawCnt) + "牌，分给 " +
                               actorZh(bestAlly) + " " + std::to_string(gave) + "张！",
                               actorEn(toSeat) + " [Legacy]: draws " + std::to_string(drawCnt) + ", gives " + std::to_string(gave) +
                               " to " + actorEn(bestAlly) + "!", toSeat, bestAlly);
                    }
                }
            }
            if (gave == 0) {
                addLog(actorZh(toSeat) + "发动【遗计】摸" + std::to_string(drawCnt) + "张牌",
                       actorEn(toSeat) + " [Legacy]: draws " + std::to_string(drawCnt), toSeat);
            }
        }
        // SimaYi 反馈 (hand/equips only)
        if (tgt.hasGeneral(GeneralId::SimaYi) && fromSeat >= 0 && fromSeat != toSeat && players_[fromSeat].alive &&
            (!players_[fromSeat].hand.empty() || players_[fromSeat].totalEquips() > 0)) {
            addLog(actorZh(toSeat) + "发动【反馈】！", actorEn(toSeat) + " [Retaliate]!", toSeat, fromSeat);
            stealOrDiscardFrom(toSeat, fromSeat, true, false);
        }
        // XiahouDun 刚烈 (Human prompt OR SmartAI)
        if (tgt.hasGeneral(GeneralId::XiahouDun) && fromSeat >= 0 && fromSeat != toSeat && players_[fromSeat].alive) {
            Card j = performJudgment(toSeat, JudgeReason::Unyielding, "刚烈", "Unyielding");
            if (j.suit != Suit::Heart) {
                if (players_[fromSeat].isHuman && players_[fromSeat].hand.size() >= 2) {
                    PendingResolution gr{};
                    gr.type = PendingResolution::Type::GangLieChoice;
                    gr.sourceSeat = toSeat;
                    gr.targetSeat = fromSeat;
                    resStack_.push_back(gr);
                } else if (!players_[fromSeat].isHuman) {
                    std::vector<int> dropIdxs;
                    if (aiShouldDiscardForGangLie(fromSeat, dropIdxs)) {
                        std::string dropZh, dropEn;
                        int dropped = 0;
                        for (int idx : dropIdxs) {
                            if (idx >= 0 && idx < static_cast<int>(players_[fromSeat].hand.size())) {
                                Card dc = removeHandCard(fromSeat, idx, true);
                                discardCard(dc);
                                if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                                dropZh += formatCardShort(dc, Lang::ZH);
                                dropEn += formatCardShort(dc, Lang::EN);
                                ++dropped;
                            }
                        }
                        if (dropped > 0 && fromSeat != currentSeat_) onLoseCardOffTurn(fromSeat);
                        addLog(actorZh(fromSeat) + " 弃置" + std::to_string(dropped) + "张手牌（" + dropZh + "）抵消【刚烈】",
                               actorEn(fromSeat) + " discards " + std::to_string(dropped) + " (" + dropEn + ") vs [Unyielding]", fromSeat);
                    } else {
                        dealDamage(toSeat, fromSeat, 1, DamageType::Normal);
                    }
                } else {
                    dealDamage(toSeat, fromSeat, 1, DamageType::Normal);
                }
            } else {
                addLog(actorZh(toSeat) + "【刚烈】判定红桃，未生效", actorEn(toSeat) + " [Unyielding]: Heart (misses)", toSeat);
            }
        }
        // XunYu 节命 (triggers once per 1 damage taken, authentic cap at 5)
        if (tgt.hasGeneral(GeneralId::XunYu)) {
            if (tgt.isHuman) {
                PendingResolution jr{};
                jr.type = PendingResolution::Type::JieMingChoice;
                jr.sourceSeat = toSeat;
                jr.damage = amount;
                resStack_.push_back(jr);
            } else {
                for (int dm = 0; dm < amount && players_[toSeat].alive; ++dm) {
                    int best = aiPickXunYuTarget(toSeat);
                    if (best < 0) break;
                    int cap = std::min(5, players_[best].maxHp);
                    int def = std::max(0, cap - static_cast<int>(players_[best].hand.size()));
                    if (def > 0) {
                        drawCards(best, def);
                        addLog(actorZh(toSeat) + "【节命】令 " + actorZh(best) + " 摸" + std::to_string(def) + "张牌",
                               actorEn(toSeat) + " [Devotion]: " + actorEn(best) + " draws " + std::to_string(def), toSeat, best);
                    }
                }
            }
        }
        // ZhuRong 烈刃: after Slash damage, clash with target; if Zhu Rong wins, steal 1 card
        if (fromSlash && fromSeat >= 0 && fromSeat != toSeat &&
            players_[fromSeat].alive && players_[fromSeat].hasGeneral(GeneralId::ZhuRong) &&
            players_[toSeat].alive && !players_[fromSeat].hand.empty() && !players_[toSeat].hand.empty()) {
            if (players_[fromSeat].isHuman) {
                PendingResolution lr{};
                lr.type = PendingResolution::Type::LieRenChoice;
                lr.sourceSeat = fromSeat;
                lr.targetSeat = toSeat;
                resStack_.push_back(lr);
            } else {
                // Pick highest-rank card for Zhu Rong if >= 8
                int zrIdx = 0;
                for (int i = 1; i < static_cast<int>(players_[fromSeat].hand.size()); ++i) {
                    if (players_[fromSeat].hand[i].rank > players_[fromSeat].hand[zrIdx].rank) zrIdx = i;
                }
                if (players_[fromSeat].hand[zrIdx].rank >= 8) {
                    int tgIdx = 0;
                    for (int i = 1; i < static_cast<int>(players_[toSeat].hand.size()); ++i) {
                        if (players_[toSeat].hand[i].rank > players_[toSeat].hand[tgIdx].rank) tgIdx = i;
                    }
                    Card c1 = removeHandCard(fromSeat, zrIdx);
                    Card c2 = removeHandCard(toSeat, tgIdx);
                    discardCard(c1);
                    discardCard(c2);
                    if (c1.rank > c2.rank) {
                        addLog(actorZh(fromSeat) + "【烈刃】拼点胜 (" + formatCardShort(c1, Lang::ZH) + " > " + formatCardShort(c2, Lang::ZH) + ")，抢夺1牌！",
                               actorEn(fromSeat) + " [Fierce Blade] wins clash (" + formatCardShort(c1, Lang::EN) + " > " + formatCardShort(c2, Lang::EN) + ")!", fromSeat, toSeat);
                        if (players_[toSeat].alive) stealOrDiscardFrom(fromSeat, toSeat, true, false);
                    } else {
                        addLog(actorZh(fromSeat) + "【烈刃】拼点败 (" + formatCardShort(c1, Lang::ZH) + " <= " + formatCardShort(c2, Lang::ZH) + ")",
                               actorEn(fromSeat) + " [Fierce Blade] loses clash (" + formatCardShort(c1, Lang::EN) + " <= " + formatCardShort(c2, Lang::EN) + ")", fromSeat, toSeat);
                    }
                }
            }
        }
        // CaiWenji 悲歌: when anyone takes Slash damage, Cai Wenji may discard 1 card to judge boon/penalty
        if (fromSlash && players_[toSeat].alive) {
            for (int ci = 0; ci < numPlayers(); ++ci) {
                if (!players_[ci].alive || !players_[ci].hasGeneral(GeneralId::CaiWenji)) continue;
                if (players_[ci].hand.empty() && players_[ci].totalEquips() == 0) continue;
                if (players_[ci].isHuman) {
                    PendingResolution bg{};
                    bg.type = PendingResolution::Type::BeiGeChoice;
                    bg.sourceSeat = ci;
                    bg.targetSeat = toSeat;
                    bg.targetSeat2 = fromSeat;
                    resStack_.push_back(bg);
                    break;
                }
                bool helpVictim = (ci == toSeat) || isFriendlyGuess(ci, toSeat);
                if (!helpVictim || players_[ci].hand.empty()) continue;
                int worst = 0, worstKv = aiCardKeepValue(*this, ci, players_[ci].hand[0]);
                for (int k = 1; k < static_cast<int>(players_[ci].hand.size()); ++k) {
                    int kv = aiCardKeepValue(*this, ci, players_[ci].hand[k]);
                    if (kv < worstKv) { worstKv = kv; worst = k; }
                }
                if (worstKv >= 85 && players_[toSeat].hp > 1) continue;
                Card bgDrop = removeHandCard(ci, worst);
                discardCard(bgDrop);
                addLog(actorZh(ci) + " 弃置 " + formatCardShort(bgDrop, Lang::ZH) + " 发动【悲歌】！",
                       actorEn(ci) + " drops " + formatCardShort(bgDrop, Lang::EN) + " for [Lament]!", ci, toSeat);
                Card bj = performJudgment(toSeat, JudgeReason::BeiGe, "悲歌", "Lament");
                if (bj.suit == Suit::Heart) {
                    healPlayer(toSeat, 1);
                    addLog(actorZh(ci) + "【悲歌】判定红桃，" + std::string(generalDef(players_[toSeat].general).nameZh) + " 回1血！",
                           actorEn(ci) + " [Lament] Heart: " + std::string(generalDef(players_[toSeat].general).nameEn) + " +1 HP!", ci, toSeat);
                } else if (bj.suit == Suit::Diamond) {
                    drawCards(toSeat, 2);
                    addLog(actorZh(ci) + "【悲歌】判定方块，" + std::string(generalDef(players_[toSeat].general).nameZh) + " 摸2牌！",
                           actorEn(ci) + " [Lament] Diamond: " + std::string(generalDef(players_[toSeat].general).nameEn) + " +2 cards!", ci, toSeat);
                } else if (bj.suit == Suit::Club && fromSeat >= 0 && players_[fromSeat].alive) {
                    std::string dropZh, dropEn;
                    int dropped = 0;
                    Player& atkP = players_[fromSeat];
                    for (int d = 0; d < 2 && atkP.alive; ++d) {
                        if (!atkP.hand.empty()) {
                            int worst = 0, wKv = aiCardKeepValue(*this, fromSeat, atkP.hand[0]);
                            for (int k = 1; k < static_cast<int>(atkP.hand.size()); ++k) {
                                int kv = aiCardKeepValue(*this, fromSeat, atkP.hand[k]);
                                if (kv < wKv) { wKv = kv; worst = k; }
                            }
                            Card dc = removeHandCard(fromSeat, worst, true);
                            discardCard(dc);
                            if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                            dropZh += formatCardShort(dc, Lang::ZH);
                            dropEn += formatCardShort(dc, Lang::EN);
                            ++dropped;
                        } else if (atkP.totalEquips() > 0) {
                            static constexpr int kEqs[4] = {kEquipIdxHorseMinus, kEquipIdxHorsePlus, kEquipIdxArmor, kEquipIdxWeapon};
                            for (int eqi : kEqs) {
                                if (cardAtIndex(fromSeat, eqi)) {
                                    Card eq = takeCardAtIndex(fromSeat, eqi, true);
                                    discardCard(eq);
                                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                                    dropZh += formatCardShort(eq, Lang::ZH);
                                    dropEn += formatCardShort(eq, Lang::EN);
                                    ++dropped;
                                    break;
                                }
                            }
                        }
                    }
                    if (dropped > 0 && fromSeat != currentSeat_) onLoseCardOffTurn(fromSeat);
                    addLog(actorZh(ci) + "【悲歌】判定梅花，" + actorZh(fromSeat) + " 弃" + std::to_string(dropped) + "牌" +
                           (!dropZh.empty() ? "（" + dropZh + "）" : "") + "！",
                           actorEn(ci) + " [Lament] Club: " + actorEn(fromSeat) + " drops " + std::to_string(dropped) +
                           (!dropEn.empty() ? " (" + dropEn + ")" : "") + "!", ci, fromSeat);
                } else if (bj.suit == Suit::Spade && fromSeat >= 0 && players_[fromSeat].alive) {
                    players_[fromSeat].flipped = !players_[fromSeat].flipped;
                    addLog(actorZh(ci) + "【悲歌】判定黑桃，" + std::string(generalDef(players_[fromSeat].general).nameZh) + " 翻面！",
                           actorEn(ci) + " [Lament] Spade: " + std::string(generalDef(players_[fromSeat].general).nameEn) + " flips!", ci, fromSeat);
                }
                break;
            }
        }
        // DongZhuo 主公技【暴虐】: per 1 damage dealt by another Qun hero, they may judge; Spade heals Lord DongZhuo 1 HP
        if (fromSeat >= 0 && fromSeat != lordSeat_ && players_[fromSeat].alive &&
            lordSeat_ >= 0 && lordSeat_ < numPlayers() && players_[lordSeat_].alive &&
            players_[lordSeat_].general == GeneralId::DongZhuo && !players_[lordSeat_].skillDisabled &&
            players_[lordSeat_].hp < players_[lordSeat_].maxHp &&
            generalDef(players_[fromSeat].general).kingdom == Kingdom::Qun) {
            if (players_[fromSeat].isHuman) {
                PendingResolution bnr{};
                bnr.type = PendingResolution::Type::BaoNueChoice;
                bnr.sourceSeat = fromSeat;
                bnr.targetSeat = lordSeat_;
                bnr.damage = amount;
                resStack_.push_back(bnr);
            } else if (isFriendlyGuess(fromSeat, lordSeat_)) {
                for (int b = 0; b < amount && players_[fromSeat].alive && players_[lordSeat_].alive &&
                                players_[lordSeat_].hp < players_[lordSeat_].maxHp; ++b) {
                    Card bn = performJudgment(fromSeat, JudgeReason::BaoNue, "暴虐", "Tyranny");
                    if (bn.suit == Suit::Spade) {
                        healPlayer(lordSeat_, 1);
                        addLog(actorZh(fromSeat) + "响应【暴虐】判定黑桃，" + actorZh(lordSeat_) + " 回复1点体力！",
                               actorEn(fromSeat) + " [Tyranny] Spade: " + actorEn(lordSeat_) + " +1 HP!", fromSeat, lordSeat_);
                    } else {
                        addLog(actorZh(fromSeat) + "响应【暴虐】未判黑桃",
                               actorEn(fromSeat) + " [Tyranny]: not Spade", fromSeat, lordSeat_);
                    }
                }
            }
        }
        // CaoPi 放逐 (Human prompt OR SmartAI)
        if (tgt.hasGeneral(GeneralId::CaoPi)) {
            if (tgt.isHuman) {
                PendingResolution fr{};
                fr.type = PendingResolution::Type::FangZhuChoice;
                fr.sourceSeat = toSeat;
                fr.targetSeat = fromSeat;
                resStack_.push_back(fr);
            } else {
                int exileTgt = aiPickCaoPiExileTarget(toSeat, fromSeat);
                if (exileTgt >= 0 && players_[exileTgt].alive) {
                    bool wasFlipped = players_[exileTgt].flipped;
                    players_[exileTgt].flipped = !wasFlipped;
                    int drawCnt = std::max(1, tgt.maxHp - tgt.hp);
                    drawCards(exileTgt, drawCnt);
                    recordActionBelief(toSeat, exileTgt, !wasFlipped, 2);
                    addLog(actorZh(toSeat) + "【放逐】令 " + std::string(generalDef(players_[exileTgt].general).nameZh) +
                           " 摸" + std::to_string(drawCnt) + "张牌并" + (wasFlipped ? "翻回正面！" : "翻面！"),
                           actorEn(toSeat) + " [Exile]: " + std::string(generalDef(players_[exileTgt].general).nameEn) +
                           " draws " + std::to_string(drawCnt) + (wasFlipped ? " & unflips!" : " & flips!"),
                           toSeat, exileTgt);
                }
            }
        }
    }

    // Resume queued IronChainNext or human post-damage choices (if not already paused in a prompt)
    if (state_ == GameState::Playing && (wasChained || !resStack_.empty()) && prompt_.kind == PromptKind::None) {
        resumePendingResolution();
    }
}

void GameEngine::handleDying(int victimSeat, int killerSeat) {
    Player& v = players_[victimSeat];
    // PangTong 涅槃: 1/game optional full revive (Human gets prompt so they can save Nirvana if holding Peach/Wine!)
    if (v.hasGeneral(GeneralId::PangTong) && !v.nirvanaUsed) {
        if (v.isHuman) {
            PendingResolution nr{};
            nr.type = PendingResolution::Type::NirvanaChoice;
            nr.dyingVictim = victimSeat;
            nr.dyingKiller = killerSeat;
            resStack_.push_back(nr);

            prompt_ = PendingPrompt{};
            prompt_.kind = PromptKind::SkillChoice;
            prompt_.skillPrompt = SkillPromptId::Nirvana;
            prompt_.playerSeat = victimSeat;
            prompt_.canSkip = true;
            prompt_.okLabelZh = "涅 槃";
            prompt_.okLabelEn = "Nirvana";
            prompt_.msgZh = "濒死！是否发动限定技【涅槃】(弃全牌复原，摸3牌回至3血)？";
            prompt_.msgEn = "DYING! Use 1/game [Nirvana] (reset, draw 3, heal to 3 HP)?";
            return;
        }
        v.nirvanaUsed = true;
        for (const auto& c : v.hand) discardCard(c);
        v.hand.clear();
        if (v.weapon) { discardCard(*v.weapon); v.weapon.reset(); }
        if (v.armor) { discardCard(*v.armor); v.armor.reset(); }
        if (v.horseMinus) { discardCard(*v.horseMinus); v.horseMinus.reset(); }
        if (v.horsePlus) { discardCard(*v.horsePlus); v.horsePlus.reset(); }
        for (const auto& jc : v.judgeZone) discardCard(jc);
        v.judgeZone.clear();
        v.chained = false;
        v.flipped = false;
        v.hp = std::min(v.maxHp, 3);
        drawCards(victimSeat, 3);
        addLog(actorZh(victimSeat) + "发动【涅槃】复原并回至3血摸3牌！", actorEn(victimSeat) + " [Nirvana] revives (3 HP + 3 cards)!", victimSeat);
        resumePendingResolution();
        return;
    }

    // ZhouTai 不屈: draw cards so buquCards.size() == (1 - hp); keep hp <= 0 (0 hand limit!) and survive if no duplicate ranks!
    if (v.hasGeneral(GeneralId::ZhouTai)) {
        int need = std::max(1, (1 - v.hp) - static_cast<int>(v.buquCards.size()));
        std::string revZh, revEn;
        for (int k = 0; k < need; ++k) {
            Card b = drawOneCard();
            v.buquCards.push_back(b);
            if (!revZh.empty()) { revZh += "、"; revEn += ", "; }
            revZh += formatCardShort(b, Lang::ZH);
            revEn += formatCardShort(b, Lang::EN);
        }
        if (!hasBuquDuplicate(v)) {
            addLog(actorZh(victimSeat) + "【不屈】亮出 " + revZh + "，不死！(不屈:" + std::to_string(v.buquCards.size()) + ")",
                   actorEn(victimSeat) + " [Unyielding] reveals " + revEn + " & survives!", victimSeat);
            resumePendingResolution();
            return;
        } else {
            addLog(actorZh(victimSeat) + "【不屈】亮出 " + revZh + "（点数重复，濒死）",
                   actorEn(victimSeat) + " [Unyielding] reveals duplicate " + revEn + " (dying)", victimSeat);
        }
    }

    PendingResolution dr{};
    dr.type = PendingResolution::Type::DyingNextSaver;
    dr.dyingVictim = victimSeat;
    dr.dyingKiller = killerSeat;
    dr.aoeCursor = 0;
    resStack_.push_back(dr);
    resumePendingResolution();
}

void GameEngine::handleDeath(int victimSeat, int killerSeat) {
    Player& v = players_[victimSeat];
    if (!v.alive) return;
    v.alive = false;
    v.roleRevealed = true;

    addLog(std::string(generalDef(v.general).nameZh) + " 阵亡！身份：【" + roleNameZh(v.role) + "】",
           std::string(generalDef(v.general).nameEn) + " FALLS! Role: " + roleNameEn(v.role),
           killerSeat, victimSeat);

    // CaoPi 行殇: loot dead player's cards
    int caoPiSeat = -1;
    for (int i = 0; i < numPlayers(); ++i) {
        if (players_[i].alive && players_[i].hasGeneral(GeneralId::CaoPi)) { caoPiSeat = i; break; }
    }
    int lootedCnt = 0;
    auto disposeCard = [&](const Card& c) {
        if (caoPiSeat >= 0) { players_[caoPiSeat].hand.push_back(c); ++lootedCnt; }
        else discardCard(c);
    };
    for (const auto& c : v.hand) disposeCard(c);
    v.hand.clear();
    if (v.weapon) { disposeCard(*v.weapon); v.weapon.reset(); }
    if (v.armor) { disposeCard(*v.armor); v.armor.reset(); }
    if (v.horseMinus) { disposeCard(*v.horseMinus); v.horseMinus.reset(); }
    if (v.horsePlus) { disposeCard(*v.horsePlus); v.horsePlus.reset(); }
    if (caoPiSeat >= 0 && lootedCnt > 0) {
        addLog(actorZh(caoPiSeat) + "【行殇】获得 " + actorZh(victimSeat) + " 的" + std::to_string(lootedCnt) + "张牌",
               actorEn(caoPiSeat) + " [Lament]: loots " + std::to_string(lootedCnt) + " card(s) from " + actorEn(victimSeat), caoPiSeat);
    }
    for (const auto& c : v.judgeZone) discardCard(c);
    v.judgeZone.clear();
    for (const auto& c : v.tianCards) discardCard(c);
    v.tianCards.clear();
    for (const auto& c : v.buquCards) discardCard(c);
    v.buquCards.clear();

    // CaiWenji 断肠: killer loses skills (also clears ZhouTai 不屈 cards if active)
    if (v.hasGeneral(GeneralId::CaiWenji) && killerSeat >= 0 && killerSeat != victimSeat && players_[killerSeat].alive) {
        players_[killerSeat].skillDisabled = true;
        addLog(actorZh(victimSeat) + "【断肠】令 " + actorZh(killerSeat) + " 失去所有技能！",
               actorEn(victimSeat) + " [Heartbreak]: " + actorEn(killerSeat) + " loses all skills!", victimSeat, killerSeat);
        if (!players_[killerSeat].buquCards.empty()) {
            for (const auto& bc : players_[killerSeat].buquCards) discardCard(bc);
            players_[killerSeat].buquCards.clear();
            if (players_[killerSeat].hp <= 0) {
                handleDying(killerSeat, victimSeat);
                if (state_ != GameState::Playing) return;
            }
        }
    }

    checkVictory();
    if (state_ != GameState::Playing) return;

    // Kill rewards / penalties
    if (killerSeat >= 0 && killerSeat != victimSeat && players_[killerSeat].alive) {
        if (v.role == Role::Rebel) {
            drawCards(killerSeat, 3);
            addLog(std::string(generalDef(players_[killerSeat].general).nameZh) + " 击杀反贼，摸3张牌！",
                   std::string(generalDef(players_[killerSeat].general).nameEn) + " kills Rebel (+3 cards)!", killerSeat);
        } else if (v.role == Role::Loyalist && players_[killerSeat].role == Role::Lord) {
            Player& ld = players_[killerSeat];
            bool hadHand = !ld.hand.empty();
            for (const auto& c : ld.hand) discardCard(c);
            ld.hand.clear();
            std::vector<Card> lostEqs;
            if (ld.weapon) { lostEqs.push_back(*ld.weapon); discardCard(*ld.weapon); ld.weapon.reset(); }
            if (ld.armor) { lostEqs.push_back(*ld.armor); discardCard(*ld.armor); ld.armor.reset(); }
            if (ld.horseMinus) { lostEqs.push_back(*ld.horseMinus); discardCard(*ld.horseMinus); ld.horseMinus.reset(); }
            if (ld.horsePlus) { lostEqs.push_back(*ld.horsePlus); discardCard(*ld.horsePlus); ld.horsePlus.reset(); }
            addLog("主公误杀忠臣，弃置所有手牌与装备！", "Lord killed Loyalist: drops all cards!", killerSeat);
            if (hadHand) onLoseLastHandCard(killerSeat);
            for (const auto& eq : lostEqs) onLoseEquip(killerSeat, eq, true);
            if ((hadHand || !lostEqs.empty()) && killerSeat != currentSeat_) {
                onLoseCardOffTurn(killerSeat);
            }
        }
    }
}

void GameEngine::checkVictory() {
    if (state_ != GameState::Playing) return;
    bool lordAlive = players_[lordSeat_].alive;
    int rebelsAlive = 0, renegadesAlive = 0, totalAlive = 0;
    for (const auto& p : players_) {
        if (!p.alive) continue;
        ++totalAlive;
        if (p.role == Role::Rebel) ++rebelsAlive;
        else if (p.role == Role::Renegade) ++renegadesAlive;
    }

    if (!lordAlive) {
        if (totalAlive == 1 && renegadesAlive == 1) {
            winner_ = WinnerSide::Renegade;
            addLog("内奸笑到最后，大获全胜！", "RENEGADE WINS!", -1);
        } else {
            winner_ = WinnerSide::Rebels;
            addLog("主公阵亡，反贼大获全胜！", "REBELS WIN!", -1);
        }
        state_ = GameState::GameOver;
        prompt_ = PendingPrompt{};
        resStack_.clear();
        for (auto& p : players_) p.roleRevealed = true;
    } else if (rebelsAlive == 0 && renegadesAlive == 0) {
        winner_ = WinnerSide::LordAndLoyalist;
        addLog("贼寇肃清，主公与忠臣获胜！", "LORD & LOYALISTS WIN!", lordSeat_);
        state_ = GameState::GameOver;
        prompt_ = PendingPrompt{};
        resStack_.clear();
        for (auto& p : players_) p.roleRevealed = true;
    }
}

bool GameEngine::stepAiOrPhase() {
    if (state_ != GameState::Playing) return false;
    if (prompt_.kind != PromptKind::None) return false; // Waiting for human input
    if (!resStack_.empty()) {
        resumePendingResolution();
        return true;
    }

    Player& p = players_[currentSeat_];
    if (!p.alive) {
        advanceToNextAliveTurn();
        return true;
    }

    switch (phase_) {
        case TurnPhase::Start:
            runStartPhase();
            return true;
        case TurnPhase::Judge:
            runJudgePhase();
            return true;
        case TurnPhase::Draw:
            runDrawPhase();
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty() && phase_ == TurnPhase::Draw) {
                if (judgeSkipPlay_) enterDiscardPhase();
                else enterPlayPhase();
            }
            return true;
        case TurnPhase::Play:
            if (p.isHuman) {
                enterPlayPhase();
                return true;
            }
            aiTakePlayStep(currentSeat_);
            return true;
        case TurnPhase::Discard:
            if (p.isHuman) {
                enterDiscardPhase();
                return true;
            }
            aiDiscard(currentSeat_);
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty()) {
                runEndPhase();
            }
            return true;
        case TurnPhase::End:
            runEndPhase();
            return true;
    }
    return false;
}

bool GameEngine::humanPlayCard(int handIdx, int targetSeat, int targetSeat2) {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::PlayPhase) return false;
    int seat = currentSeat_;
    if (!canPlayCard(seat, handIdx, targetSeat)) return false;
    const Card& hc = players_[seat].hand[handIdx];
    if (targetSeat2 >= 0) {
        if (targetSeat < 0 || targetSeat2 == targetSeat || targetSeat2 >= numPlayers() || !players_[targetSeat2].alive) return false;
        if (hc.kind == CardKind::Collateral) {
            // Collateral 2nd target is ANY alive player in targetSeat's attack range (respecting 空城)
            if (distance(targetSeat, targetSeat2) > attackRange(targetSeat)) return false;
            if (players_[targetSeat2].hasGeneral(GeneralId::ZhugeLiang) && players_[targetSeat2].hand.empty()) return false;
        } else {
            auto vt = validTargetsForCard(seat, hc);
            if (std::find(vt.begin(), vt.end(), targetSeat2) == vt.end()) return false;
        }
    }

    bool wasLast = (players_[seat].hand.size() == 1);
    Card c = removeHandCard(seat, handIdx);
    prompt_ = PendingPrompt{};
    executeCard(seat, c, targetSeat, targetSeat2, wasLast);
    if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty()) {
        enterPlayPhase();
    }
    return true;
}

bool GameEngine::humanActivateSkill(ActiveSkillId::Type skill, const std::vector<int>& handIdxs, int targetSeat, int targetSeat2) {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::PlayPhase) return false;
    return activateSkillInternal(currentSeat_, skill, handIdxs, targetSeat, targetSeat2);
}

bool GameEngine::activateSkillInternal(int seat, ActiveSkillId::Type skill, const std::vector<int>& handIdxs, int targetSeat, int targetSeat2) {
    if (state_ != GameState::Playing || phase_ != TurnPhase::Play || seat != currentSeat_) return false;
    if (!canUseSkill(seat, skill)) return false;
    Player& p = players_[seat];

    // Sort indices descending, deduplicate, and validate bounds (hand OR kEquipIdx*)
    std::vector<int> idxs = handIdxs;
    std::sort(idxs.begin(), idxs.end(), std::greater<int>());
    idxs.erase(std::unique(idxs.begin(), idxs.end()), idxs.end());
    for (int i : idxs) {
        if (!cardAtIndex(seat, i)) return false;
    }

    auto hasValidTarget = [&](const Card& virtualCard, int tgt) {
        auto vt = validTargetsForCard(seat, virtualCard);
        return std::find(vt.begin(), vt.end(), tgt) != vt.end();
    };
    auto finishSkillPlay = [&]() {
        if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty()) {
            enterPlayPhase();
        }
    };

    switch (skill) {
        case ActiveSkillId::ZhiHeng: {
            if (idxs.empty()) return false;
            p.zhihengUsed = true;
            int cnt = static_cast<int>(idxs.size());
            std::string dropZh, dropEn;
            for (int i : idxs) {
                Card dc = takeCardAtIndex(seat, i);
                discardCard(dc);
                if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                dropZh += formatCardShort(dc, Lang::ZH);
                dropEn += formatCardShort(dc, Lang::EN);
            }
            drawCards(seat, cnt);
            addLog(actorZh(seat) + "发动【制衡】弃(" + dropZh + ")摸" + std::to_string(cnt) + "张",
                   actorEn(seat) + " [Balance]: swaps " + std::to_string(cnt) + " (" + dropEn + ")", seat);
            return true;
        }
        case ActiveSkillId::KuRou: {
            p.hp -= 1;
            addLog(actorZh(seat) + "发动【苦肉】失去1点体力", actorEn(seat) + " [Self-Harm]: loses 1 HP", seat);
            if (p.hp <= 0) {
                prompt_ = PendingPrompt{};
                PendingResolution kd{};
                kd.type = PendingResolution::Type::KuRouDraw;
                kd.sourceSeat = seat;
                resStack_.push_back(kd);
                handleDying(seat, seat);
                return true;
            }
            if (p.alive && state_ == GameState::Playing) {
                drawCards(seat, 2);
                addLog(actorZh(seat) + "【苦肉】摸2张牌", actorEn(seat) + " [Self-Harm]: draws 2", seat);
            }
            return true;
        }
        case ActiveSkillId::RenDe: {
            if (idxs.empty() || targetSeat < 0 || targetSeat >= numPlayers() || targetSeat == seat || !players_[targetSeat].alive) return false;
            for (int i : idxs) if (i < 0 || i >= static_cast<int>(p.hand.size())) return false;
            int cnt = static_cast<int>(idxs.size());
            for (int i : idxs) {
                Card c = removeHandCard(seat, i);
                players_[targetSeat].hand.push_back(c);
                p.rendeGiven++;
            }
            recordActionBelief(seat, targetSeat, false, cnt);
            bool healed = false;
            if (p.rendeGiven >= 2 && p.hp < p.maxHp) {
                healPlayer(seat, 1);
                p.rendeGiven = -99; // heal once per turn
                healed = true;
            }
            addLog(actorZh(seat) + "发动【仁德】赠予 " + actorZh(targetSeat) + " " + std::to_string(cnt) + "张牌" + (healed ? "并回复1点体力" : ""),
                   actorEn(seat) + " [Benevolence]: gives " + std::to_string(cnt) + " card(s) to " + actorEn(targetSeat) + (healed ? " (+1 HP)" : ""), seat, targetSeat);
            return true;
        }
        case ActiveSkillId::QingNang: {
            if (idxs.empty() || idxs[0] < 0 || idxs[0] >= static_cast<int>(p.hand.size())) return false;
            int tgt = (targetSeat >= 0 && targetSeat < numPlayers() && players_[targetSeat].alive) ? targetSeat : seat;
            if (players_[tgt].hp >= players_[tgt].maxHp) return false;
            p.qingnangUsed = true;
            Card dc = removeHandCard(seat, idxs[0]);
            discardCard(dc);
            healPlayer(tgt, 1);
            recordActionBelief(seat, tgt, false, 2);
            addLog(actorZh(seat) + "发动【青囊】弃置 " + formatCardShort(dc, Lang::ZH) + " 为 " + actorZh(tgt) + " 回复1点体力",
                   actorEn(seat) + " [Green Bag] drops " + formatCardShort(dc, Lang::EN) + ", heals " + actorEn(tgt) + " (+1 HP)", seat, tgt);
            return true;
        }
        case ActiveSkillId::QiangXi: {
            if (targetSeat < 0 || targetSeat >= numPlayers() || targetSeat == seat || !players_[targetSeat].alive) return false;
            if (distance(seat, targetSeat) > attackRange(seat)) return false;
            // If caller selected a weapon card (from hand or weapon slot), discard it!
            if (!idxs.empty()) {
                const Card* wc = cardAtIndex(seat, idxs[0]);
                if (!wc || wc->category() != CardCat::Weapon) return false;
                p.qiangxiUsed = true;
                Card w = takeCardAtIndex(seat, idxs[0]);
                discardCard(w);
                addLog(actorZh(seat) + "发动【强袭】弃置【" + std::string(cardInfo(w.kind).nameZh) + "】攻击 " + actorZh(targetSeat),
                       actorEn(seat) + " [Fierce Raid] discards " + std::string(cardInfo(w.kind).nameEn) + " -> " + actorEn(targetSeat), seat, targetSeat);
                if (state_ == GameState::Playing && players_[targetSeat].alive) {
                    prompt_ = PendingPrompt{};
                    dealDamage(seat, targetSeat, 1, DamageType::Normal);
                    finishSkillPlay();
                }
                return true;
            }
            // Human with equipped weapon gets a choice: discard equipped weapon vs lose 1 HP!
            if (p.isHuman && p.weapon) {
                qiangxiPendingTarget_ = targetSeat;
                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::QiangXiCost;
                prompt_.playerSeat = seat;
                prompt_.sourceSeat = targetSeat;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "弃武器";
                prompt_.okLabelEn = "Drop Wpn";
                prompt_.altLabelZh = "失1血";
                prompt_.altLabelEn = "-1 HP";
                prompt_.msgZh = "【强袭】对 " + actorZh(targetSeat) + "：选择弃置装备武器或自损1血？";
                prompt_.msgEn = "[Fierce Raid] vs " + actorEn(targetSeat) + ": drop equipped weapon or lose 1 HP?";
                return true;
            }
            p.qiangxiUsed = true;
            if (p.weapon && p.hp <= 2) {
                Card w = takeCardAtIndex(seat, kEquipIdxWeapon);
                discardCard(w);
                addLog(actorZh(seat) + "发动【强袭】弃置【" + std::string(cardInfo(w.kind).nameZh) + "】攻击 " + actorZh(targetSeat),
                       actorEn(seat) + " [Fierce Raid] discards " + std::string(cardInfo(w.kind).nameEn) + " -> " + actorEn(targetSeat), seat, targetSeat);
            } else {
                p.hp -= 1;
                addLog(actorZh(seat) + "发动【强袭】自损1血攻击 " + actorZh(targetSeat),
                       actorEn(seat) + " [Fierce Raid] loses 1 HP -> " + actorEn(targetSeat), seat, targetSeat);
                if (p.hp <= 0) {
                    prompt_ = PendingPrompt{};
                    PendingResolution qd{};
                    qd.type = PendingResolution::Type::QiangXiDamage;
                    qd.sourceSeat = seat;
                    qd.targetSeat = targetSeat;
                    resStack_.push_back(qd);
                    handleDying(seat, seat);
                    return true;
                }
            }
            if (state_ == GameState::Playing && players_[targetSeat].alive) {
                prompt_ = PendingPrompt{};
                dealDamage(seat, targetSeat, 1, DamageType::Normal);
                finishSkillPlay();
            }
            return true;
        }
        case ActiveSkillId::QiXi: {
            if (idxs.empty()) return false;
            const Card* cp = cardAtIndex(seat, idxs[0]);
            if (!cp || !effectiveIsBlack(seat, *cp)) return false;
            Card vc = *cp;
            vc.kind = CardKind::Dismantle;
            if (!hasValidTarget(vc, targetSeat)) return false;
            Card c = takeCardAtIndex(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【奇袭】将 " + formatCardShort(c, Lang::ZH) + " 当【过河拆桥】",
                   actorEn(seat) + " [Ambush] converts " + formatCardShort(c, Lang::EN) + " -> Dismantle", seat, targetSeat);
            c.kind = CardKind::Dismantle;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::GuoSe: {
            if (idxs.empty()) return false;
            const Card* cp = cardAtIndex(seat, idxs[0]);
            if (!cp || effectiveSuit(seat, *cp) != Suit::Diamond) return false;
            Card vc = *cp;
            vc.kind = CardKind::Indulgence;
            if (!hasValidTarget(vc, targetSeat)) return false;
            Card c = takeCardAtIndex(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【国色】将 " + formatCardShort(c, Lang::ZH) + " 当【乐不思蜀】",
                   actorEn(seat) + " [Beauty] converts " + formatCardShort(c, Lang::EN) + " -> Indulgence", seat, targetSeat);
            c.kind = CardKind::Indulgence;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::DuanLiang: {
            if (idxs.empty()) return false;
            const Card* cp = cardAtIndex(seat, idxs[0]);
            if (!cp || !effectiveIsBlack(seat, *cp)) return false;
            CardCat cat = cp->category();
            if (cat == CardCat::Trick || cat == CardCat::DelayTrick) return false;
            Card vc = *cp;
            vc.kind = CardKind::SupplyShortage;
            if (!hasValidTarget(vc, targetSeat)) return false;
            Card c = takeCardAtIndex(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【断粮】将 " + formatCardShort(c, Lang::ZH) + " 当【兵粮寸断】",
                   actorEn(seat) + " [Cut Supply] converts " + formatCardShort(c, Lang::EN) + " -> Supply Shortage", seat, targetSeat);
            c.kind = CardKind::SupplyShortage;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::HuoJi: {
            if (idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) || !effectiveIsRed(seat, p.hand[idxs[0]])) return false;
            Card vc = p.hand[idxs[0]];
            vc.kind = CardKind::FireAttack;
            if (!hasValidTarget(vc, targetSeat)) return false;
            Card c = removeHandCard(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【火计】将 " + formatCardShort(c, Lang::ZH) + " 当【火攻】",
                   actorEn(seat) + " [Fire Plan] converts " + formatCardShort(c, Lang::EN) + " -> Fire Attack", seat, targetSeat);
            c.kind = CardKind::FireAttack;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::LianHuan: {
            if (idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) || effectiveSuit(seat, p.hand[idxs[0]]) != Suit::Club) return false;
            Card vc = p.hand[idxs[0]];
            vc.kind = CardKind::IronChain;
            if (targetSeat >= 0 && !hasValidTarget(vc, targetSeat)) return false;
            if (targetSeat2 >= 0 && (targetSeat2 == targetSeat || !hasValidTarget(vc, targetSeat2))) return false;
            Card c = removeHandCard(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【连环】将 " + formatCardShort(c, Lang::ZH) + " 当【铁索连环】",
                   actorEn(seat) + " [Chain] converts " + formatCardShort(c, Lang::EN) + " -> Iron Chain", seat);
            c.kind = CardKind::IronChain;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat, targetSeat2);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::LuanJi: {
            if (idxs.size() < 2 || idxs[0] >= static_cast<int>(p.hand.size()) || idxs[1] >= static_cast<int>(p.hand.size())) return false;
            if (effectiveSuit(seat, p.hand[idxs[0]]) != effectiveSuit(seat, p.hand[idxs[1]])) return false;
            Card c1 = removeHandCard(seat, idxs[0]);
            Card c2 = removeHandCard(seat, idxs[1]);
            discardCard(c2);
            addLog(actorZh(seat) + "发动【乱击】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【万箭齐发】！",
                   actorEn(seat) + " [Arrow Rain] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Archery!", seat);
            c1.kind = CardKind::ArcheryAttack;
            prompt_ = PendingPrompt{};
            executeCard(seat, c1, -1, -1, false, &c2);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::JiXi: {
            if (!p.awakened || p.tianCards.empty()) return false;
            Card vc = p.tianCards.back();
            vc.kind = CardKind::Snatch;
            if (!hasValidTarget(vc, targetSeat)) return false;
            Card c = p.tianCards.back();
            p.tianCards.pop_back();
            addLog(actorZh(seat) + "发动【急袭】将田牌 " + formatCardShort(c, Lang::ZH) + " 当【顺手牵羊】",
                   actorEn(seat) + " [Rapid Raid] converts Field " + formatCardShort(c, Lang::EN) + " -> Snatch", seat, targetSeat);
            c.kind = CardKind::Snatch;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::WuSheng: {
            if (idxs.empty()) return false;
            const Card* cp = cardAtIndex(seat, idxs[0]);
            if (!cp || !effectiveIsRed(seat, *cp)) return false;
            Card vc = *cp;
            vc.kind = CardKind::Slash;
            if (!hasValidTarget(vc, targetSeat)) return false;
            bool wasLast = (idxs[0] < static_cast<int>(p.hand.size()) && p.hand.size() == 1);
            Card c = takeCardAtIndex(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【武圣】将 " + formatCardShort(c, Lang::ZH) + " 当【杀】",
                   actorEn(seat) + " [War Saint] converts " + formatCardShort(c, Lang::EN) + " -> Slash", seat, targetSeat);
            c.kind = CardKind::Slash;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat, -1, wasLast);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::LongDan: {
            if (idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) || p.hand[idxs[0]].kind != CardKind::Dodge) return false;
            Card vc = p.hand[idxs[0]];
            vc.kind = CardKind::Slash;
            if (!hasValidTarget(vc, targetSeat)) return false;
            bool wasLast = (p.hand.size() == 1);
            Card c = removeHandCard(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【龙胆】将 " + formatCardShort(c, Lang::ZH) + " 当【杀】",
                   actorEn(seat) + " [Dragon Heart] converts " + formatCardShort(c, Lang::EN) + " -> Slash", seat, targetSeat);
            c.kind = CardKind::Slash;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat, -1, wasLast);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::SpearSlash: {
            if (idxs.size() < 2 || idxs[0] >= static_cast<int>(p.hand.size()) || idxs[1] >= static_cast<int>(p.hand.size())) return false;
            Card vc{0, CardKind::Slash, Suit::None, 1};
            if (!hasValidTarget(vc, targetSeat)) return false;
            bool wasLast = (p.hand.size() == 2);
            Card c1 = removeHandCard(seat, idxs[0]);
            Card c2 = removeHandCard(seat, idxs[1]);
            Suit combSuit = Suit::None;
            if (effectiveIsRed(seat, c1) && effectiveIsRed(seat, c2)) combSuit = Suit::Heart;
            else if (effectiveIsBlack(seat, c1) && effectiveIsBlack(seat, c2)) combSuit = Suit::Spade;
            discardCard(c2);
            discardCard(c1);
            addLog(actorZh(seat) + "【丈八蛇矛】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【杀】",
                   actorEn(seat) + " [Serpent Spear] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Slash", seat, targetSeat);
            // vSlash carries c1.id (deduped in executeCard) + &c2 so CaoCao 奸雄 reclaims BOTH cards!
            Card vSlash{c1.id, CardKind::Slash, combSuit, 1, c1.origKind};
            prompt_ = PendingPrompt{};
            executeCard(seat, vSlash, targetSeat, targetSeat2, wasLast, &c2);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::JiuChi: {
            if (idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) || effectiveSuit(seat, p.hand[idxs[0]]) != Suit::Spade) return false;
            Card c = removeHandCard(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【酒池】将 " + formatCardShort(c, Lang::ZH) + " 当【酒】",
                   actorEn(seat) + " [Wine Pool] converts " + formatCardShort(c, Lang::EN) + " -> Wine", seat);
            c.kind = CardKind::Wine;
            executeCard(seat, c, -1);
            return true;
        }
        case ActiveSkillId::LiJian: {
            if (idxs.empty() || targetSeat < 0 || targetSeat >= numPlayers() ||
                targetSeat2 < 0 || targetSeat2 >= numPlayers() ||
                targetSeat == targetSeat2 || targetSeat == seat || targetSeat2 == seat) return false;
            if (!players_[targetSeat].alive || !players_[targetSeat2].alive ||
                !players_[targetSeat].isMale() || !players_[targetSeat2].isMale()) return false;
            if ((players_[targetSeat].hasGeneral(GeneralId::ZhugeLiang) && players_[targetSeat].hand.empty()) ||
                (players_[targetSeat2].hasGeneral(GeneralId::ZhugeLiang) && players_[targetSeat2].hand.empty())) return false;
            p.lijianUsed = true;
            Card ljDrop = takeCardAtIndex(seat, idxs[0]);
            discardCard(ljDrop);
            Card duel{0, CardKind::Duel, Suit::None, 1};
            prompt_ = PendingPrompt{};
            recordActionBelief(seat, targetSeat, true, 1);
            recordActionBelief(seat, targetSeat2, true, 1);
            addLog(actorZh(seat) + "发动【离间】弃 " + formatCardShort(ljDrop, Lang::ZH) + "，令 " + actorZh(targetSeat) + " 与 " + actorZh(targetSeat2) + "【决斗】！",
                   actorEn(seat) + " [Estrange] drops " + formatCardShort(ljDrop, Lang::EN) + ": " + actorEn(targetSeat) + " vs " + actorEn(targetSeat2) + "!", seat, targetSeat);
            if (players_[targetSeat].hasGeneral(GeneralId::SunCe)) {
                drawCards(targetSeat, 1);
                addLog(actorZh(targetSeat) + "【激昂】摸1张牌", actorEn(targetSeat) + " [Roar]: draws 1", targetSeat);
            }
            if (players_[targetSeat2].hasGeneral(GeneralId::SunCe)) {
                drawCards(targetSeat2, 1);
                addLog(actorZh(targetSeat2) + "【激昂】摸1张牌", actorEn(targetSeat2) + " [Roar]: draws 1", targetSeat2);
            }
            PendingResolution pr{};
            pr.type = PendingResolution::Type::DuelStep;
            pr.sourceSeat = targetSeat2;
            pr.targetSeat = targetSeat;
            pr.card = duel;
            pr.duelAttacker = targetSeat;
            pr.duelDefender = targetSeat2;
            pr.duelSlashesNeed = players_[targetSeat2].hasGeneral(GeneralId::LuBu) ? 2 : 1;
            resStack_.push_back(pr);
            resumePendingResolution();
            return true;
        }
        case ActiveSkillId::FanJian: {
            if (idxs.empty() || idxs[0] < 0 || idxs[0] >= static_cast<int>(p.hand.size()) || targetSeat < 0 || targetSeat >= numPlayers() || targetSeat == seat || !players_[targetSeat].alive) return false;
            p.fanjianUsed = true;
            recordActionBelief(seat, targetSeat, true, 1);
            Card given = removeHandCard(seat, idxs[0]);
            if (players_[targetSeat].isHuman) {
                PendingResolution fj{};
                fj.type = PendingResolution::Type::FanJianChoice;
                fj.sourceSeat = seat;
                fj.targetSeat = targetSeat;
                fj.card = given;
                resStack_.push_back(fj);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::FanJianGuess;
                prompt_.playerSeat = targetSeat;
                prompt_.sourceSeat = seat;
                prompt_.canSkip = false;
                prompt_.isSuitChoice = true;
                prompt_.msgZh = actorZh(seat) + "对你发动【反间】，请选择一种花色：";
                prompt_.msgEn = actorEn(seat) + " uses [Sow Discord]: guess a suit:";
                return true;
            }
            // Target guesses the most abundant remaining unseen suit via DeckStats
            DeckStats ds = aiComputeDeckStats(*this, targetSeat);
            int bestSi = 0;
            for (int si = 1; si < 4; ++si) {
                if (ds.unseenSuit[si] > ds.unseenSuit[bestSi]) bestSi = si;
            }
            Suit guess = static_cast<Suit>(bestSi);
            players_[targetSeat].hand.push_back(given);
            addLog(actorZh(seat) + "对 " + actorZh(targetSeat) + " 发动【反间】(" + actorZh(targetSeat) + "猜" + suitSymbol(guess) + "，亮出" + formatCardShort(given, Lang::ZH) + ")",
                   actorEn(seat) + " [Sow Discord] on " + actorEn(targetSeat) + " (guessed " + suitSymbol(guess) + ", got " + formatCardShort(given, Lang::EN) + ")", seat, targetSeat);
            if (guess != effectiveSuit(targetSeat, given)) {
                prompt_ = PendingPrompt{};
                dealDamage(seat, targetSeat, 1, DamageType::Normal);
                finishSkillPlay();
            } else {
                addLog(actorZh(targetSeat) + " 猜中花色，【反间】未生效",
                       actorEn(targetSeat) + " guesses right: [Sow Discord] misses", targetSeat);
            }
            return true;
        }
        case ActiveSkillId::JieYin: {
            if (idxs.size() < 2 || idxs[0] < 0 || idxs[0] >= static_cast<int>(p.hand.size()) || idxs[1] < 0 || idxs[1] >= static_cast<int>(p.hand.size()) ||
                targetSeat < 0 || targetSeat >= numPlayers() || !players_[targetSeat].alive || !players_[targetSeat].isMale()) return false;
            if (players_[targetSeat].hp >= players_[targetSeat].maxHp) return false;
            p.jieyinUsed = true;
            Card jy1 = removeHandCard(seat, idxs[0]);
            Card jy2 = removeHandCard(seat, idxs[1]);
            discardCard(jy1);
            discardCard(jy2);
            healPlayer(targetSeat, 1);
            if (p.hp < p.maxHp) healPlayer(seat, 1);
            recordActionBelief(seat, targetSeat, false, 2);
            addLog(actorZh(seat) + "弃 " + formatCardShort(jy1, Lang::ZH) + "、" + formatCardShort(jy2, Lang::ZH) + " 与 " + actorZh(targetSeat) + " 发动【结姻】回复体力！",
                   actorEn(seat) + " [Marriage] drops " + formatCardShort(jy1, Lang::EN) + ", " + formatCardShort(jy2, Lang::EN) + ", heals " + actorEn(targetSeat) + " (+1 HP)!", seat, targetSeat);
            return true;
        }
        case ActiveSkillId::TiaoXin: {
            if (targetSeat < 0 || targetSeat >= numPlayers() || targetSeat == seat || !players_[targetSeat].alive) return false;
            if (distance(targetSeat, seat) > attackRange(targetSeat)) return false;
            p.tiaoxinUsed = true;
            recordActionBelief(seat, targetSeat, true, 1);
            addLog(actorZh(seat) + "对 " + actorZh(targetSeat) + " 发动【挑衅】！",
                   actorEn(seat) + " [Provoke] on " + actorEn(targetSeat) + "!", seat, targetSeat);
            // Target may play a Slash on Jiang Wei; otherwise Jiang Wei discards 1 of target's cards
            if (players_[targetSeat].isHuman && playerHasAnyResponse(targetSeat, PromptKind::RespondSlash)) {
                bool hasSpear = (players_[targetSeat].weapon && players_[targetSeat].weapon->kind == CardKind::Spear && players_[targetSeat].hand.size() >= 2);
                PendingResolution tx{};
                tx.type = PendingResolution::Type::TiaoXinChoice;
                tx.sourceSeat = seat;
                tx.targetSeat = targetSeat;
                resStack_.push_back(tx);

                prompt_ = PendingPrompt{};
                prompt_.kind = PromptKind::SkillChoice;
                prompt_.skillPrompt = SkillPromptId::TiaoXinSlash;
                prompt_.playerSeat = targetSeat;
                prompt_.sourceSeat = seat;
                prompt_.minCards = 1;
                prompt_.maxCards = hasSpear ? 2 : 1;
                prompt_.canSkip = true;
                prompt_.okLabelZh = "出 杀";
                prompt_.okLabelEn = "Slash";
                prompt_.msgZh = actorZh(seat) + "对你发动【挑衅】！出1张【杀】反击，否则被弃1牌";
                prompt_.msgEn = actorEn(seat) + " [Provoke]: play Slash or lose 1 card";
                return true;
            }
            int slashIdx = -1;
            if (!players_[targetSeat].isHuman && !isFriendlyGuess(targetSeat, seat)) {
                slashIdx = aiChooseResponseCard(targetSeat, PromptKind::RespondSlash, seat, CardKind::Slash);
            }
            if (slashIdx >= 0) {
                Card sc = takeCardAtIndex(targetSeat, slashIdx);
                discardCard(sc);
                pushTableCard(sc);
                if (!sc.isSlash()) {
                    addLog(actorZh(targetSeat) + " 将 " + formatCardShort(sc, Lang::ZH) + " 当【杀】响应【挑衅】",
                           actorEn(targetSeat) + " plays " + formatCardShort(sc, Lang::EN) + " as Slash ([Provoke])", targetSeat, seat);
                    sc.kind = CardKind::Slash;
                }
                prompt_ = PendingPrompt{};
                executeSlash(targetSeat, sc, seat, true);
                finishSkillPlay();
            } else {
                stealOrDiscardFrom(seat, targetSeat, false, false);
            }
            return true;
        }
        case ActiveSkillId::GuHuo: {
            if (idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) || effectiveSuit(seat, p.hand[idxs[0]]) != Suit::Heart) return false;
            if (targetSeat >= 0 && targetSeat < numPlayers() && targetSeat != seat && players_[targetSeat].alive) {
                if (p.slashLimit <= 0) return false;
                bool unlimited = p.hasGeneral(GeneralId::ZhangFei) ||
                                 (p.weapon && p.weapon->kind == CardKind::Crossbow);
                if (!unlimited && p.slashesUsed >= p.slashLimit) return false;
                Card vc = p.hand[idxs[0]];
                vc.kind = CardKind::Slash;
                if (!hasValidTarget(vc, targetSeat)) return false;
                bool wasLast = (p.hand.size() == 1);
                Card c = removeHandCard(seat, idxs[0]);
                addLog(actorZh(seat) + "发动【蛊惑】将 " + formatCardShort(c, Lang::ZH) + " 当【杀】",
                       actorEn(seat) + " [Bewitch] converts " + formatCardShort(c, Lang::EN) + " -> Slash", seat, targetSeat);
                c.kind = CardKind::Slash;
                prompt_ = PendingPrompt{};
                executeCard(seat, c, targetSeat, -1, wasLast);
                finishSkillPlay();
            } else {
                if (p.isHuman && p.hp < p.maxHp) {
                    guhuoPendingIdx_ = idxs[0];
                    prompt_ = PendingPrompt{};
                    prompt_.kind = PromptKind::SkillChoice;
                    prompt_.skillPrompt = SkillPromptId::GuHuoSelf;
                    prompt_.playerSeat = seat;
                    prompt_.canSkip = true;
                    prompt_.okLabelZh = "当【桃】";
                    prompt_.okLabelEn = "Peach";
                    prompt_.altLabelZh = "无中生有";
                    prompt_.altLabelEn = "Ex Nihilo";
                    prompt_.msgZh = "【蛊惑】将红桃手牌当【桃】或【无中生有】使用？";
                    prompt_.msgEn = "[Bewitch] Convert Heart card to Peach or Ex Nihilo?";
                    return true;
                }
                CardKind targetKind = (p.hp < p.maxHp) ? CardKind::Peach : CardKind::ExNihilo;
                Card c = removeHandCard(seat, idxs[0]);
                addLog(actorZh(seat) + "发动【蛊惑】将 " + formatCardShort(c, Lang::ZH) + " 当【" + cardInfo(targetKind).nameZh + "】",
                       actorEn(seat) + " [Bewitch] converts " + formatCardShort(c, Lang::EN) + " -> " + cardInfo(targetKind).nameEn, seat);
                c.kind = targetKind;
                prompt_ = PendingPrompt{};
                executeCard(seat, c, -1);
                finishSkillPlay();
            }
            return true;
        }
        case ActiveSkillId::ShuangXiong: {
            if (!p.shuangxiongActive || idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) || targetSeat < 0 || targetSeat >= numPlayers() ||
                targetSeat == seat || !players_[targetSeat].alive) return false;
            const Card& hc = p.hand[idxs[0]];
            if (p.shuangxiongRed ? !effectiveIsBlack(seat, hc) : !effectiveIsRed(seat, hc)) return false;
            Card vc = hc;
            vc.kind = CardKind::Duel;
            if (!hasValidTarget(vc, targetSeat)) return false;
            Card c = removeHandCard(seat, idxs[0]);
            addLog(actorZh(seat) + "发动【双雄】将 " + formatCardShort(c, Lang::ZH) + " 当【决斗】",
                   actorEn(seat) + " [Twin Heroes] converts " + formatCardShort(c, Lang::EN) + " -> Duel", seat, targetSeat);
            c.kind = CardKind::Duel;
            prompt_ = PendingPrompt{};
            executeCard(seat, c, targetSeat);
            finishSkillPlay();
            return true;
        }
        case ActiveSkillId::FangQuan: {
            if (targetSeat < 0 || targetSeat >= numPlayers() ||
                targetSeat == seat || !players_[targetSeat].alive) return false;
            // Authentic timing: skip Play Phase now; discard 1 hand card in End Phase to grant extra turn!
            fangquanTarget_ = targetSeat;
            addLog(actorZh(seat) + "发动【放权】跳过出牌阶段(结束阶段弃1牌赐予 " + actorZh(targetSeat) + " 额外回合)",
                   actorEn(seat) + " [Delegate] skips Play Phase (will drop 1 at End for " + actorEn(targetSeat) + "'s extra turn)", seat, targetSeat);
            prompt_ = PendingPrompt{};
            enterDiscardPhase();
            return true;
        }
        case ActiveSkillId::ZhiJian: {
            if (idxs.empty() || idxs[0] < 0 || idxs[0] >= static_cast<int>(p.hand.size()) || targetSeat < 0 || targetSeat >= numPlayers() ||
                targetSeat == seat || !players_[targetSeat].alive) return false;
            CardCat cat = p.hand[idxs[0]].category();
            if (cat < CardCat::Weapon) return false;
            Player& tgt = players_[targetSeat];
            if ((cat == CardCat::Weapon && tgt.weapon) ||
                (cat == CardCat::Armor && tgt.armor) ||
                (cat == CardCat::HorseMinus && tgt.horseMinus) ||
                (cat == CardCat::HorsePlus && tgt.horsePlus)) return false;
            Card eq = removeHandCard(seat, idxs[0]);
            if (cat == CardCat::Weapon) tgt.weapon = eq;
            else if (cat == CardCat::Armor) tgt.armor = eq;
            else if (cat == CardCat::HorseMinus) tgt.horseMinus = eq;
            else tgt.horsePlus = eq;
            emitCardPass(seat, targetSeat, eq);
            drawCards(seat, 1);
            recordActionBelief(seat, targetSeat, false, 2);
            addLog(actorZh(seat) + "【直谏】为 " + actorZh(targetSeat) + " 装备【" +
                   cardInfo(eq.kind).nameZh + "】并摸1牌！",
                   actorEn(seat) + " [Direct Counsel] equips " + std::string(cardInfo(eq.kind).nameEn) + " on " +
                   actorEn(targetSeat) + " (+1 card)!", seat, targetSeat);
            return true;
        }
        case ActiveSkillId::TianYi: {
            if (idxs.empty() || idxs[0] < 0 || idxs[0] >= static_cast<int>(p.hand.size()) || targetSeat < 0 || targetSeat >= numPlayers() || targetSeat == seat || !players_[targetSeat].alive || players_[targetSeat].hand.empty()) return false;
            p.tianyiUsed = true;
            Card c1 = removeHandCard(seat, idxs[0]);
            // Defender picks highest-rank low-keep card (if rank>=10) to block clash, else lowest-keep card
            int defIdx = 0;
            int bestDefScore = -999;
            for (int k = 0; k < static_cast<int>(players_[targetSeat].hand.size()); ++k) {
                const Card& dc = players_[targetSeat].hand[k];
                int kv = aiCardKeepValue(*this, targetSeat, dc);
                int sc = (dc.rank >= 10 && kv <= 76) ? (100 + dc.rank - kv / 2) : (-kv);
                if (sc > bestDefScore) { bestDefScore = sc; defIdx = k; }
            }
            Card c2 = removeHandCard(targetSeat, defIdx);
            discardCard(c1); discardCard(c2);
            if (c1.rank > c2.rank) {
                p.tianyiWon = true;
                p.slashLimit += 1;
                addLog(actorZh(seat) + "【天义】拼点胜 (" + formatCardShort(c1, Lang::ZH) + " > " + formatCardShort(c2, Lang::ZH) + ")！杀+1且无视距离",
                       actorEn(seat) + " [Clash] wins (" + formatCardShort(c1, Lang::EN) + " > " + formatCardShort(c2, Lang::EN) + ")!", seat, targetSeat);
            } else {
                p.slashLimit = 0; // Authentic penalty: cannot use Slash this turn on clash loss!
                addLog(actorZh(seat) + "【天义】拼点败 (" + formatCardShort(c1, Lang::ZH) + " <= " + formatCardShort(c2, Lang::ZH) + ")，本回合不能出杀",
                       actorEn(seat) + " [Clash] loses (" + formatCardShort(c1, Lang::EN) + " <= " + formatCardShort(c2, Lang::EN) + "): no Slash this turn", seat, targetSeat);
            }
            return true;
        }
        case ActiveSkillId::DiMeng: {
            if (targetSeat < 0 || targetSeat >= numPlayers() || targetSeat2 < 0 || targetSeat2 >= numPlayers() ||
                targetSeat == targetSeat2 || targetSeat == seat || targetSeat2 == seat ||
                !players_[targetSeat].alive || !players_[targetSeat2].alive) return false;
            int diff = std::abs(static_cast<int>(players_[targetSeat].hand.size()) - static_cast<int>(players_[targetSeat2].hand.size()));
            if (static_cast<int>(p.hand.size()) + p.totalEquips() < diff) return false;
            if (p.isHuman && static_cast<int>(idxs.size()) != diff) return false;
            p.dimengUsed = true;
            std::string dropZh, dropEn;
            if (static_cast<int>(idxs.size()) >= diff) {
                for (int k = 0; k < diff; ++k) {
                    Card dc = takeCardAtIndex(seat, idxs[k]);
                    discardCard(dc);
                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                    dropZh += formatCardShort(dc, Lang::ZH);
                    dropEn += formatCardShort(dc, Lang::EN);
                }
            } else {
                static constexpr int kEqs[4] = {kEquipIdxHorseMinus, kEquipIdxHorsePlus, kEquipIdxArmor, kEquipIdxWeapon};
                for (int k = 0; k < diff; ++k) {
                    Card dc{};
                    if (!p.hand.empty()) {
                        dc = removeHandCard(seat, 0);
                    } else {
                        for (int eqi : kEqs) {
                            if (cardAtIndex(seat, eqi)) { dc = takeCardAtIndex(seat, eqi); break; }
                        }
                    }
                    discardCard(dc);
                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                    dropZh += formatCardShort(dc, Lang::ZH);
                    dropEn += formatCardShort(dc, Lang::EN);
                }
            }
            int bigSeat = (players_[targetSeat].hand.size() > players_[targetSeat2].hand.size()) ? targetSeat : targetSeat2;
            int smallSeat = (bigSeat == targetSeat) ? targetSeat2 : targetSeat;
            bool t1Had = !players_[targetSeat].hand.empty();
            bool t2Had = !players_[targetSeat2].hand.empty();
            players_[targetSeat].hand.swap(players_[targetSeat2].hand);
            if (t1Had && players_[targetSeat].hasGeneral(GeneralId::LuXun)) {
                drawCards(targetSeat, 1);
                addLog(actorZh(targetSeat) + "发动【连营】摸1张牌", actorEn(targetSeat) + " [Link]: draws 1", targetSeat);
            }
            if (t2Had && players_[targetSeat2].hasGeneral(GeneralId::LuXun)) {
                drawCards(targetSeat2, 1);
                addLog(actorZh(targetSeat2) + "发动【连营】摸1张牌", actorEn(targetSeat2) + " [Link]: draws 1", targetSeat2);
            }
            if (t1Had && targetSeat != currentSeat_) onLoseCardOffTurn(targetSeat);
            if (t2Had && targetSeat2 != currentSeat_) onLoseCardOffTurn(targetSeat2);
            if (diff > 0) {
                recordActionBelief(seat, bigSeat, true, 1);
                recordActionBelief(seat, smallSeat, false, 1);
            }
            addLog(actorZh(seat) + "发动【缔盟】弃" + std::to_string(diff) + "牌" +
                   (diff > 0 ? "（" + dropZh + "）" : "") + "，交换 " + actorZh(targetSeat) + " 与 " + actorZh(targetSeat2) + " 手牌！",
                   actorEn(seat) + " [Alliance] drops " + std::to_string(diff) +
                   (diff > 0 ? " (" + dropEn + ")" : "") + ", swaps " + actorEn(targetSeat) + " & " + actorEn(targetSeat2) + "!", seat);
            return true;
        }
        case ActiveSkillId::QuHu: {
            if (idxs.empty() || idxs[0] >= static_cast<int>(p.hand.size()) ||
                targetSeat < 0 || targetSeat >= numPlayers() || targetSeat == seat ||
                !players_[targetSeat].alive || players_[targetSeat].hp <= p.hp || players_[targetSeat].hand.empty()) return false;
            p.quhuUsed = true;
            Card c1 = removeHandCard(seat, idxs[0]);
            int defIdx = 0, bestDef = -999;
            for (int k = 0; k < static_cast<int>(players_[targetSeat].hand.size()); ++k) {
                const Card& dc = players_[targetSeat].hand[k];
                int kv = aiCardKeepValue(*this, targetSeat, dc);
                int sc = (dc.rank >= 10 && kv <= 76) ? (100 + dc.rank - kv / 2) : (-kv);
                if (sc > bestDef) { bestDef = sc; defIdx = k; }
            }
            Card c2 = removeHandCard(targetSeat, defIdx);
            discardCard(c1); discardCard(c2);
            if (c1.rank > c2.rank) {
                // Pick victim in targetSeat's attack range (prefer targetSeat2 if valid, else best hostile)
                int vic = -1;
                if (targetSeat2 >= 0 && targetSeat2 < numPlayers() && targetSeat2 != targetSeat &&
                    players_[targetSeat2].alive && distance(targetSeat, targetSeat2) <= attackRange(targetSeat)) {
                    vic = targetSeat2;
                } else {
                    float bestH = -1e9f;
                    for (int i = 0; i < numPlayers(); ++i) {
                        if (i == targetSeat || !players_[i].alive) continue;
                        if (distance(targetSeat, i) <= attackRange(targetSeat)) {
                            float h = (i == seat) ? -50.0f : hostilityScore(seat, i);
                            if (h > bestH) { bestH = h; vic = i; }
                        }
                    }
                }
                addLog(actorZh(seat) + "【驱虎】拼点胜 (" + formatCardShort(c1, Lang::ZH) + " > " + formatCardShort(c2, Lang::ZH) + ")！",
                       actorEn(seat) + " [Drive Tiger] wins clash (" + formatCardShort(c1, Lang::EN) + " > " + formatCardShort(c2, Lang::EN) + ")!", seat, targetSeat);
                if (vic >= 0 && players_[vic].alive) {
                    prompt_ = PendingPrompt{};
                    dealDamage(targetSeat, vic, 1, DamageType::Normal);
                    finishSkillPlay();
                }
            } else {
                addLog(actorZh(seat) + "【驱虎】拼点败 (" + formatCardShort(c1, Lang::ZH) + " <= " + formatCardShort(c2, Lang::ZH) + ")，受1点伤害！",
                       actorEn(seat) + " [Drive Tiger] loses clash (" + formatCardShort(c1, Lang::EN) + " <= " + formatCardShort(c2, Lang::EN) + "), takes 1 dmg!", seat, targetSeat);
                prompt_ = PendingPrompt{};
                dealDamage(targetSeat, seat, 1, DamageType::Normal);
                finishSkillPlay();
            }
            return true;
        }
        case ActiveSkillId::LuanWu: {
            p.luanwuUsed = true;
            prompt_ = PendingPrompt{};
            addLog(actorZh(seat) + "发动限定技【乱武】！所有其他角色须对最近目标出【杀】否则失1血！",
                   actorEn(seat) + " unleashes [Chaos]! All others must Slash nearest or lose 1 HP!", seat);
            PendingResolution lw{};
            lw.type = PendingResolution::Type::LuanWuNext;
            lw.sourceSeat = seat;
            lw.aoeCursor = 1;
            resStack_.push_back(lw);
            resumePendingResolution();
            return true;
        }
        default:
            return false;
    }
}

bool GameEngine::humanEndPlayPhase() {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::PlayPhase) return false;
    prompt_ = PendingPrompt{};
    enterDiscardPhase();
    return true;
}

bool GameEngine::humanDiscardCards(const std::vector<int>& handIdxs) {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::DiscardPhase) return false;
    int seat = currentSeat_;
    std::vector<int> sorted = handIdxs;
    std::sort(sorted.begin(), sorted.end(), std::greater<int>());
    sorted.erase(std::unique(sorted.begin(), sorted.end()), sorted.end());
    if (static_cast<int>(sorted.size()) != prompt_.neededCount) return false;
    for (int i : sorted) {
        if (i < 0 || i >= static_cast<int>(players_[seat].hand.size())) return false;
    }
    turnDiscards_.clear();
    std::string listZh, listEn;
    for (int i : sorted) {
        Card dc = removeHandCard(seat, i);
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
    prompt_ = PendingPrompt{};
    triggerGuZheng(seat);
    if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty()) {
        runEndPhase();
    }
    return true;
}

bool GameEngine::humanRespondCard(int handIdx) {
    if (state_ != GameState::Playing || resStack_.empty()) return false;
    PromptKind k = prompt_.kind;
    if (k != PromptKind::RespondDodge && k != PromptKind::RespondSlash &&
        k != PromptKind::RespondPeach && k != PromptKind::RespondNullify) return false;
    int seat = prompt_.playerSeat;
    PendingResolution::Type topType = resStack_.back().type;

    if (k == PromptKind::RespondNullify) {
        if (topType != PendingResolution::Type::NullifyCheck) return false;
        if (handIdx >= 0) {
            if (!canPlayCardAsResponse(seat, handIdx, k)) return false;
            prompt_ = PendingPrompt{};
            PendingResolution& nr = resStack_.back();
            applyNullificationPlay(seat, handIdx, nr);
            nr.nullifyRound++;
            nr.nullifyCursor = 0;
            nr.nullifyPlayedThisRound = false;
        } else {
            prompt_ = PendingPrompt{};
        }
        if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) {
            resumePendingResolution();
        }
        return true;
    }

    if (handIdx >= 0) {
        if (!canPlayCardAsResponse(seat, handIdx, k)) return false;
        Card rc = takeCardAtIndex(seat, handIdx);
        discardCard(rc);
        pushTableCard(rc);
        prompt_ = PendingPrompt{};

        if (topType == PendingResolution::Type::SlashTarget) {
            emitCardPass(seat, -1, rc);
            if (rc.kind == CardKind::Dodge) {
                addLog(actorZh(seat) + " 打出 " + formatCardShort(rc, Lang::ZH),
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN), seat);
            } else {
                addLog(actorZh(seat) + " 将 " + formatCardShort(rc, Lang::ZH) + " 当【闪】打出",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " as Dodge", seat);
            }
            resStack_.back().dodgesNeeded--;
            int src = resStack_.back().sourceSeat;
            int dmg = resStack_.back().damage;
            DamageType dt = resStack_.back().dmgType;
            bool ignArmor = resStack_.back().ignoreArmor;
            Card cc = resStack_.back().card;
            bool hasC2 = resStack_.back().hasCauseCard2;
            Card cc2 = resStack_.back().card2;
            bool done = (resStack_.back().dodgesNeeded <= 0);
            if (done) {
                resStack_.pop_back();
            }
            if (players_[seat].alive && players_[seat].hasGeneral(GeneralId::ZhangJiao)) {
                triggerZhangJiaoThunder(seat, src);
            }
            if (!done && players_[seat].alive && !ignArmor &&
                ((players_[seat].armor && players_[seat].armor->kind == CardKind::EightDiagrams) ||
                 (players_[seat].hasGeneral(GeneralId::WolongZhuge) && !players_[seat].armor))) {
                Card ej = performJudgment(seat, JudgeReason::EightDiagrams, "八卦阵", "8 Diagrams");
                if (ej.isRed()) {
                    resStack_.back().dodgesNeeded--;
                    addLog(actorZh(seat) + "【八卦阵】判定红色，视为打出【闪】！",
                           actorEn(seat) + " Eight Diagrams: Red -> Dodge!", seat);
                    if (players_[seat].hasGeneral(GeneralId::ZhangJiao)) {
                        triggerZhangJiaoThunder(seat, src);
                    }
                    if (resStack_.back().dodgesNeeded <= 0) {
                        resStack_.pop_back();
                        done = true;
                    }
                } else {
                    addLog(actorZh(seat) + "【八卦阵】判定黑色，未生效",
                           actorEn(seat) + " Eight Diagrams: Black (fails)", seat);
                }
            }
            if (done && state_ == GameState::Playing) {
                onSlashDodged(src, seat, dmg, dt, ignArmor, cc, hasC2 ? &cc2 : nullptr);
            }
        } else if (topType == PendingResolution::Type::AoeNextTarget) {
            emitCardPass(seat, -1, rc);
            const CardKind aoeKind = resStack_.back().card.kind;
            int aoeSrc = resStack_.back().sourceSeat;
            bool exact = (aoeKind == CardKind::SavageAssault) ? rc.isSlash() : (rc.kind == CardKind::Dodge);
            const char* reqZh = (aoeKind == CardKind::SavageAssault) ? "【杀】" : "【闪】";
            const char* reqEn = (aoeKind == CardKind::SavageAssault) ? "Slash" : "Dodge";
            if (exact) {
                addLog(actorZh(seat) + " 打出 " + formatCardShort(rc, Lang::ZH) + " 响应【" + cardInfo(aoeKind).nameZh + "】",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " vs " + cardInfo(aoeKind).nameEn, seat);
            } else {
                addLog(actorZh(seat) + " 将 " + formatCardShort(rc, Lang::ZH) + " 当" + reqZh + "响应【" + cardInfo(aoeKind).nameZh + "】",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " as " + reqEn + " vs " + cardInfo(aoeKind).nameEn, seat);
            }
            if (aoeKind == CardKind::ArcheryAttack && players_[seat].alive && players_[seat].hasGeneral(GeneralId::ZhangJiao)) {
                triggerZhangJiaoThunder(seat, aoeSrc);
            }
            // Dodged/slashed this AOE hit; next target resolves on the next stepAiOrPhase() beat
        } else if (topType == PendingResolution::Type::DuelStep) {
            emitCardPass(seat, -1, rc);
            if (seat == currentSeat_ && phase_ == TurnPhase::Play) players_[seat].slashPlayedThisTurn = true;
            if (rc.isSlash()) {
                addLog(actorZh(seat) + " 打出 " + formatCardShort(rc, Lang::ZH) + " 响应【决斗】",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " (Duel)", seat);
            } else {
                addLog(actorZh(seat) + " 将 " + formatCardShort(rc, Lang::ZH) + " 当【杀】响应【决斗】",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " as Slash (Duel)", seat);
            }
            resStack_.back().duelSlashesNeed--;
            if (resStack_.back().duelSlashesNeed <= 0) {
                std::swap(resStack_.back().duelAttacker, resStack_.back().duelDefender);
                resStack_.back().duelSlashesNeed = players_[resStack_.back().duelDefender].hasGeneral(GeneralId::LuBu) ? 2 : 1;
            }
        } else if (topType == PendingResolution::Type::CollateralSlash) {
            int victim = resStack_.back().targetSeat2;
            resStack_.pop_back();
            if (rc.isSlash()) {
                addLog(actorZh(seat) + " 打出 " + formatCardShort(rc, Lang::ZH) + " 响应【借刀杀人】！",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " for Collateral!", seat, victim);
            } else {
                addLog(actorZh(seat) + " 将 " + formatCardShort(rc, Lang::ZH) + " 当【杀】响应【借刀杀人】！",
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " as Slash for Collateral!", seat, victim);
                rc.kind = CardKind::Slash;
            }
            if (seat == currentSeat_ && phase_ == TurnPhase::Play) players_[seat].slashPlayedThisTurn = true;
            executeSlash(seat, rc, victim, true);
        } else if (topType == PendingResolution::Type::DyingNextSaver) {
            int victim = resStack_.back().dyingVictim;
            emitCardPass(seat, victim, rc);
            healPlayer(victim, 1);
            if (rc.kind == CardKind::Peach || (seat == victim && rc.kind == CardKind::Wine)) {
                addLog(actorZh(seat) + " 使用 " + formatCardShort(rc, Lang::ZH) + " 救了 " + actorZh(victim),
                       actorEn(seat) + " uses " + formatCardShort(rc, Lang::EN) + " to save " + actorEn(victim), seat, victim);
            } else {
                const char* asZh = (seat == victim && players_[seat].hasGeneral(GeneralId::DongZhuo) && effectiveSuit(seat, rc) == Suit::Spade) ? "【酒】" : "【桃】";
                const char* asEn = (seat == victim && players_[seat].hasGeneral(GeneralId::DongZhuo) && effectiveSuit(seat, rc) == Suit::Spade) ? "Wine" : "Peach";
                addLog(actorZh(seat) + " 将 " + formatCardShort(rc, Lang::ZH) + " 当" + asZh + "救了 " + actorZh(victim),
                       actorEn(seat) + " plays " + formatCardShort(rc, Lang::EN) + " as " + asEn + " to save " + actorEn(victim), seat, victim);
            }
            recordActionBelief(seat, victim, false, 3);
            bool stillDying = players_[victim].hp <= 0 &&
                !(players_[victim].hasGeneral(GeneralId::ZhouTai) && !players_[victim].buquCards.empty() && !hasBuquDuplicate(players_[victim]));
            if (stillDying) {
                resStack_.back().aoeCursor--;
            }
        }
    } else {
        // Declined / take the hit
        prompt_ = PendingPrompt{};
        if (topType == PendingResolution::Type::SlashTarget) {
            int src = resStack_.back().sourceSeat;
            int dmg = resStack_.back().damage;
            DamageType dt = resStack_.back().dmgType;
            bool ignArmor = resStack_.back().ignoreArmor;
            Card cc = resStack_.back().card;
            bool hasC2 = resStack_.back().hasCauseCard2;
            Card cc2 = resStack_.back().card2;
            resStack_.pop_back();
            onSlashHit(src, seat, dmg, dt, ignArmor, cc, hasC2 ? &cc2 : nullptr);
        } else if (topType == PendingResolution::Type::AoeNextTarget) {
            int src = resStack_.back().sourceSeat;
            Card cc = resStack_.back().card;
            bool hasC2 = resStack_.back().hasCauseCard2;
            Card cc2 = resStack_.back().card2;
            // AoeNextTarget remains on resStack_ underneath any PostDamage / DyingNextSaver!
            dealDamage(src, seat, 1, DamageType::Normal, &cc, false, false, false, false, hasC2 ? &cc2 : nullptr);
        } else if (topType == PendingResolution::Type::DuelStep) {
            int other = resStack_.back().duelDefender;
            int dmg = 1 + (players_[other].luoyiActive ? 1 : 0);
            Card cc = resStack_.back().card;
            resStack_.pop_back();
            dealDamage(other, seat, dmg, DamageType::Normal, &cc);
        } else if (topType == PendingResolution::Type::CollateralSlash) {
            int src = resStack_.back().sourceSeat;
            resStack_.pop_back();
            if (src >= 0 && src < numPlayers() && players_[src].alive && players_[seat].weapon.has_value()) {
                Card wp = *players_[seat].weapon;
                players_[seat].weapon.reset();
                players_[src].hand.push_back(wp);
                addLog(std::string(generalDef(players_[seat].general).nameZh) + " 交出【" + cardInfo(wp.kind).nameZh + "】",
                       std::string(generalDef(players_[seat].general).nameEn) + " hands over " + cardInfo(wp.kind).nameEn, seat);
                onLoseEquip(seat, wp);
            }
        } else if (topType == PendingResolution::Type::DyingNextSaver) {
            // Continue to next potential saver
        }
    }

    if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) {
        if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::AoeNextTarget) {
            resumePendingResolution();
        }
    }
    return true;
}

bool GameEngine::humanRespondSpearSlash(int idx1, int idx2) {
    if (state_ != GameState::Playing || resStack_.empty() || prompt_.kind != PromptKind::RespondSlash) return false;
    int seat = prompt_.playerSeat;
    Player& p = players_[seat];
    if (!p.weapon || p.weapon->kind != CardKind::Spear) return false;
    if (idx1 == idx2 || idx1 < 0 || idx2 < 0 ||
        idx1 >= static_cast<int>(p.hand.size()) || idx2 >= static_cast<int>(p.hand.size())) return false;
    if (idx1 < idx2) std::swap(idx1, idx2);
    Card c1 = removeHandCard(seat, idx1, true);
    Card c2 = removeHandCard(seat, idx2, true);
    if (seat != currentSeat_) onLoseCardOffTurn(seat);
    Suit combSuit = Suit::None;
    if (effectiveIsRed(seat, c1) && effectiveIsRed(seat, c2)) combSuit = Suit::Heart;
    else if (effectiveIsBlack(seat, c1) && effectiveIsBlack(seat, c2)) combSuit = Suit::Spade;
    discardCard(c2);
    discardCard(c1);
    pushTableCard(c1);
    prompt_ = PendingPrompt{};

    PendingResolution::Type topType = resStack_.back().type;
    if (topType == PendingResolution::Type::AoeNextTarget) {
        const CardKind aoeKind = resStack_.back().card.kind;
        emitCardPass(seat, -1, c1);
        addLog(actorZh(seat) + "【丈八蛇矛】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【杀】响应【" + cardInfo(aoeKind).nameZh + "】",
               actorEn(seat) + " [Serpent Spear] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Slash vs " + cardInfo(aoeKind).nameEn, seat);
    } else if (topType == PendingResolution::Type::DuelStep) {
        emitCardPass(seat, -1, c1);
        if (seat == currentSeat_ && phase_ == TurnPhase::Play) p.slashPlayedThisTurn = true;
        addLog(actorZh(seat) + "【丈八蛇矛】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【杀】响应【决斗】",
               actorEn(seat) + " [Serpent Spear] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Slash (Duel)", seat);
        resStack_.back().duelSlashesNeed--;
        if (resStack_.back().duelSlashesNeed <= 0) {
            std::swap(resStack_.back().duelAttacker, resStack_.back().duelDefender);
            resStack_.back().duelSlashesNeed = players_[resStack_.back().duelDefender].hasGeneral(GeneralId::LuBu) ? 2 : 1;
        }
    } else if (topType == PendingResolution::Type::CollateralSlash) {
        int victim = resStack_.back().targetSeat2;
        resStack_.pop_back();
        if (seat == currentSeat_ && phase_ == TurnPhase::Play) p.slashPlayedThisTurn = true;
        addLog(actorZh(seat) + "【丈八蛇矛】响应【借刀杀人】！",
               actorEn(seat) + " [Serpent Spear] responds to Collateral!", seat, victim);
        Card vSlash{c1.id, CardKind::Slash, combSuit, 1, c1.origKind};
        executeSlash(seat, vSlash, victim, true, false, &c2);
    }
    if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) {
        if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::AoeNextTarget) {
            resumePendingResolution();
        }
    }
    return true;
}

bool GameEngine::humanRespondLiuLi(int handIdx, int newTarget) {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::RespondLiuLi || resStack_.empty()) return false;
    if (resStack_.back().type != PendingResolution::Type::LiuLiChoice) return false;
    PendingResolution lr = resStack_.back();
    int defSeat = lr.targetSeat;
    int atkSeat = lr.sourceSeat;
    if (handIdx >= 0) {
        if (!cardAtIndex(defSeat, handIdx)) return false;
        auto vt = validLiuLiTargets(defSeat, atkSeat);
        if (std::find(vt.begin(), vt.end(), newTarget) == vt.end()) return false;
        resStack_.pop_back();
        prompt_ = PendingPrompt{};
        Card dc = takeCardAtIndex(defSeat, handIdx);
        discardCard(dc);
        pushTableCard(dc);
        emitCardPass(defSeat, -1, dc);
        emitCardPass(defSeat, newTarget, lr.card);
        addLog(actorZh(defSeat) + "【流离】弃置【" + cardInfo(dc.kind).nameZh + "】，将【" + cardInfo(lr.card.kind).nameZh + "】转移给 " + actorZh(newTarget) + "！",
               actorEn(defSeat) + " [Exile] discards " + cardInfo(dc.kind).nameEn + ", redirects " + cardInfo(lr.card.kind).nameEn + " to " + actorEn(newTarget) + "!",
               defSeat, newTarget);
        resolveSlashAfterLiuLi(atkSeat, lr.card, newTarget, lr.damage, lr.dmgType, lr.ignoreArmor, lr.isFreeSlash, lr.hasCauseCard2 ? &lr.card2 : nullptr);
    } else {
        resStack_.pop_back();
        prompt_ = PendingPrompt{};
        resolveSlashAfterLiuLi(atkSeat, lr.card, defSeat, lr.damage, lr.dmgType, lr.ignoreArmor, lr.isFreeSlash, lr.hasCauseCard2 ? &lr.card2 : nullptr);
    }
    if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) {
        if (!resStack_.empty()) {
            resumePendingResolution();
        } else if (currentSeat_ == humanSeat_ && phase_ == TurnPhase::Play) {
            enterPlayPhase();
        }
    }
    return true;
}

bool GameEngine::humanRespondSkillChoice(int mode, const std::vector<int>& handIdxs, int targetSeat, int targetSeat2) {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::SkillChoice) return false;
    PendingPrompt pr = prompt_;
    int seat = pr.playerSeat;
    if (seat < 0 || seat >= numPlayers()) return false;

    // Validate skip
    if (mode < 0 && !pr.canSkip) return false;

    // Validate suit choice
    if (pr.isSuitChoice) {
        if (mode < 0 || mode > 3) return false;
    } else if (mode >= 0) {
        // Validate cards (deduplicate + descending order for safe removal)
        std::vector<int> sorted = handIdxs;
        std::sort(sorted.begin(), sorted.end(), std::greater<int>());
        sorted.erase(std::unique(sorted.begin(), sorted.end()), sorted.end());
        if (static_cast<int>(sorted.size()) < pr.minCards || static_cast<int>(sorted.size()) > pr.maxCards) return false;
        for (int idx : sorted) {
            if (!canSelectCardForPrompt(idx)) return false;
        }
        // Validate targets
        auto isValidTgt = [&](int t) {
            return std::find(pr.validTargets.begin(), pr.validTargets.end(), t) != pr.validTargets.end();
        };
        if (pr.minTargets >= 1 && !isValidTgt(targetSeat)) return false;
        if (targetSeat2 >= 0) {
            if (pr.maxTargets < 2 || targetSeat2 == targetSeat || !isValidTgt(targetSeat2)) return false;
        }
    }

    // Deduplicated descending indices for safe removal
    std::vector<int> cards = handIdxs;
    std::sort(cards.begin(), cards.end(), std::greater<int>());
    cards.erase(std::unique(cards.begin(), cards.end()), cards.end());

    auto finishDrawPhase = [&]() {
        if (state_ != GameState::Playing || prompt_.kind != PromptKind::None || !resStack_.empty()) return;
        if (!players_[currentSeat_].alive) { advanceToNextAliveTurn(); return; }
        if (judgeSkipPlay_) enterDiscardPhase();
        else enterPlayPhase();
    };

    switch (pr.skillPrompt) {
        case SkillPromptId::YingHun: {
            prompt_ = PendingPrompt{};
            if (mode >= 0 && targetSeat >= 0) {
                Player& p = players_[seat];
                int lost = std::max(1, p.maxHp - p.hp);
                bool drawMode = (mode == 0);
                int toDraw = drawMode ? lost : 1;
                int toDrop = drawMode ? 1 : lost;
                drawCards(targetSeat, toDraw);
                std::string dropZh, dropEn;
                int dropped = 0;
                for (int d = 0; d < toDrop && !players_[targetSeat].hand.empty(); ++d) {
                    int worst = 0, worstKv = aiCardKeepValue(*this, targetSeat, players_[targetSeat].hand[0]);
                    for (int k = 1; k < static_cast<int>(players_[targetSeat].hand.size()); ++k) {
                        int kv = aiCardKeepValue(*this, targetSeat, players_[targetSeat].hand[k]);
                        if (kv < worstKv) { worstKv = kv; worst = k; }
                    }
                    Card dc = removeHandCard(targetSeat, worst, true);
                    discardCard(dc);
                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                    dropZh += formatCardShort(dc, Lang::ZH);
                    dropEn += formatCardShort(dc, Lang::EN);
                    ++dropped;
                }
                if (dropped > 0 && targetSeat != currentSeat_) onLoseCardOffTurn(targetSeat);
                recordActionBelief(seat, targetSeat, !drawMode, 2);
                addLog(actorZh(seat) + "【英魂】令" + actorZh(targetSeat) + "摸" + std::to_string(toDraw) + "弃" + std::to_string(dropped) +
                       (dropped > 0 ? "（" + dropZh + "）" : ""),
                       actorEn(seat) + " [Hero Soul]: " + actorEn(targetSeat) + " draws " + std::to_string(toDraw) + ", drops " + std::to_string(dropped) +
                       (dropped > 0 ? " (" + dropEn + ")" : ""), seat, targetSeat);
            }
            phase_ = TurnPhase::Judge;
            return true;
        }
        case SkillPromptId::ShenSu2: {
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty() && targetSeat >= 0) {
                Card eq = takeCardAtIndex(seat, cards[0]);
                discardCard(eq);
                phase_ = TurnPhase::Discard;
                Card vSlash{0, CardKind::Slash, Suit::None, 1};
                addLog(actorZh(seat) + "发动【神速】弃置" + formatCardShort(eq, Lang::ZH) + "跳过出牌阶段，视为无距离【杀】！",
                       actorEn(seat) + " [Godspeed] drops " + formatCardShort(eq, Lang::EN) + ", skips Play for range-free Slash!", seat, targetSeat);
                executeSlash(seat, vSlash, targetSeat, true);
                if (state_ == GameState::Playing && resStack_.empty() && prompt_.kind == PromptKind::None) {
                    if (!players_[seat].alive) advanceToNextAliveTurn();
                    else enterDiscardPhase();
                }
            } else {
                enterPlayPhase();
            }
            return true;
        }
        case SkillPromptId::ZhiJi: {
            prompt_ = PendingPrompt{};
            if (mode == 0 && players_[seat].hp < players_[seat].maxHp) {
                healPlayer(seat, 1);
                addLog(actorZh(seat) + "觉醒【志继】减1上限获【观星】，回复1点体力！",
                       actorEn(seat) + " awakens [Legacy] (-1 max HP, gains [Stargaze], +1 HP)!", seat);
            } else {
                drawCards(seat, 2);
                addLog(actorZh(seat) + "觉醒【志继】减1上限获【观星】，摸2张牌！",
                       actorEn(seat) + " awakens [Legacy] (-1 max HP, gains [Stargaze], +2 cards)!", seat);
            }
            phase_ = TurnPhase::Judge;
            return true;
        }
        case SkillPromptId::HaoShi: {
            prompt_ = PendingPrompt{};
            if (mode >= 0) {
                haoshiActiveThisTurn_ = true;
                addLog(actorZh(seat) + "发动【好施】多摸2张牌", actorEn(seat) + " [Generosity]: +2 draw", seat);
            }
            runDrawPhase();
            finishDrawPhase();
            return true;
        }
        case SkillPromptId::GuZheng: {
            prompt_ = PendingPrompt{};
            auto reclaimed = guzhengPendingCards_;
            int dSeat = guzhengDiscardSeat_;
            int zSeat = guzhengZzSeat_;
            guzhengPendingCards_.clear();
            guzhengDiscardSeat_ = -1;
            guzhengZzSeat_ = -1;
            if (mode >= 0 && !reclaimed.empty() && dSeat >= 0 && zSeat >= 0 && players_[dSeat].alive && players_[zSeat].alive) {
                std::vector<Card> actual;
                for (const auto& dc : reclaimed) {
                    for (int i = static_cast<int>(discardPile_.size()) - 1; i >= 0; --i) {
                        if (discardPile_[i].id == dc.id) {
                            actual.push_back(discardPile_[i]);
                            discardPile_.erase(discardPile_.begin() + i);
                            break;
                        }
                    }
                }
                if (!actual.empty()) {
                    bool friendly = isFriendlyGuess(zSeat, dSeat);
                    int pickIdx = 0, bestVal = aiCardKeepValue(*this, dSeat, actual[0]);
                    for (int i = 1; i < static_cast<int>(actual.size()); ++i) {
                        int kv = aiCardKeepValue(*this, dSeat, actual[i]);
                        if (friendly ? (kv > bestVal) : (kv < bestVal)) { bestVal = kv; pickIdx = i; }
                    }
                    Card back = actual[pickIdx];
                    actual.erase(actual.begin() + pickIdx);
                    players_[dSeat].hand.push_back(back);
                    for (const auto& keep : actual) players_[zSeat].hand.push_back(keep);
                    addLog(actorZh(zSeat) + "【固政】返还 " + actorZh(dSeat) + " " + formatCardShort(back, Lang::ZH) + "，获得其余" + std::to_string(actual.size()) + "张弃牌！",
                           actorEn(zSeat) + " [Stabilize]: returns " + formatCardShort(back, Lang::EN) + " to " + actorEn(dSeat) + ", claims " + std::to_string(actual.size()) + "!",
                           zSeat, dSeat);
                }
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && phase_ == TurnPhase::Discard) {
                runEndPhase();
            }
            return true;
        }
        case SkillPromptId::BengHuai: {
            prompt_ = PendingPrompt{};
            Player& p = players_[seat];
            if (mode == 1 && p.maxHp > 1) {
                p.maxHp -= 1;
                if (p.hp > p.maxHp) p.hp = p.maxHp;
                addLog(actorZh(seat) + "【崩坏】失去1点体力上限 (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")",
                       actorEn(seat) + " [Collapse]: loses 1 max HP (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")", seat);
            } else {
                p.hp -= 1;
                addLog(actorZh(seat) + "【崩坏】失去1点体力 (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")",
                       actorEn(seat) + " [Collapse]: loses 1 HP (HP:" + std::to_string(p.hp) + "/" + std::to_string(p.maxHp) + ")", seat);
                if (p.hp <= 0) {
                    handleDying(seat, -1);
                    if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return true;
                }
            }
            runEndPhase();
            return true;
        }
        case SkillPromptId::FangQuanDrop: {
            prompt_ = PendingPrompt{};
            int fqTgt = fangquanTarget_;
            fangquanTarget_ = -1;
            if (mode >= 0 && !cards.empty() && fqTgt >= 0 && fqTgt < numPlayers() && players_[fqTgt].alive) {
                Card dc = removeHandCard(seat, cards[0]);
                discardCard(dc);
                pushTableCard(dc);
                emitCardPass(seat, -1, dc);
                extraTurnSeat_ = fqTgt;
                recordActionBelief(seat, fqTgt, false, 3);
                addLog(actorZh(seat) + "【放权】弃置 " + formatCardShort(dc, Lang::ZH) + "，赐予 " + actorZh(fqTgt) + " 额外回合！",
                       actorEn(seat) + " [Delegate] discards " + formatCardShort(dc, Lang::EN) + ", grants " + actorEn(fqTgt) + " an extra turn!", seat, fqTgt);
            }
            runEndPhase();
            return true;
        }
        case SkillPromptId::QiangXiCost: {
            prompt_ = PendingPrompt{};
            int qTgt = qiangxiPendingTarget_;
            qiangxiPendingTarget_ = -1;
            if (mode >= 0 && qTgt >= 0 && qTgt < numPlayers() && players_[qTgt].alive) {
                Player& p = players_[seat];
                p.qiangxiUsed = true;
                if (mode == 0 && p.weapon) {
                    Card w = takeCardAtIndex(seat, kEquipIdxWeapon);
                    discardCard(w);
                    addLog(actorZh(seat) + "发动【强袭】弃置【" + std::string(cardInfo(w.kind).nameZh) + "】攻击 " + actorZh(qTgt),
                           actorEn(seat) + " [Fierce Raid] discards " + std::string(cardInfo(w.kind).nameEn) + " -> " + actorEn(qTgt), seat, qTgt);
                } else {
                    p.hp -= 1;
                    addLog(actorZh(seat) + "发动【强袭】自损1血攻击 " + actorZh(qTgt),
                           actorEn(seat) + " [Fierce Raid] loses 1 HP -> " + actorEn(qTgt), seat, qTgt);
                    if (p.hp <= 0) {
                        PendingResolution qd{};
                        qd.type = PendingResolution::Type::QiangXiDamage;
                        qd.sourceSeat = seat;
                        qd.targetSeat = qTgt;
                        resStack_.push_back(qd);
                        handleDying(seat, seat);
                        return true;
                    }
                }
                if (state_ == GameState::Playing && players_[qTgt].alive) {
                    dealDamage(seat, qTgt, 1, DamageType::Normal);
                }
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty()) enterPlayPhase();
            return true;
        }
        case SkillPromptId::GuHuoSelf: {
            prompt_ = PendingPrompt{};
            int hIdx = guhuoPendingIdx_;
            guhuoPendingIdx_ = -1;
            if (mode >= 0 && hIdx >= 0 && hIdx < static_cast<int>(players_[seat].hand.size())) {
                CardKind targetKind = (mode == 0) ? CardKind::Peach : CardKind::ExNihilo;
                Card c = removeHandCard(seat, hIdx);
                addLog(actorZh(seat) + "发动【蛊惑】将 " + formatCardShort(c, Lang::ZH) + " 当【" + cardInfo(targetKind).nameZh + "】",
                       actorEn(seat) + " [Bewitch] converts " + formatCardShort(c, Lang::EN) + " -> " + cardInfo(targetKind).nameEn, seat);
                c.kind = targetKind;
                executeCard(seat, c, -1);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None && resStack_.empty()) enterPlayPhase();
            return true;
        }
        case SkillPromptId::LeiJi: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::LeiJiChoice) return false;
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && targetSeat >= 0 && players_[targetSeat].alive) {
                Card lj = performJudgment(targetSeat, JudgeReason::Thunder, "雷击", "Thunder");
                if (lj.suit == Suit::Spade) {
                    dealDamage(seat, targetSeat, 2, DamageType::Thunder);
                } else {
                    addLog(actorZh(seat) + "【雷击】未命中", actorEn(seat) + " [Thunder]: misses", seat, targetSeat);
                }
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::Nirvana: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::NirvanaChoice) return false;
            PendingResolution nr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            Player& v = players_[nr.dyingVictim];
            if (mode >= 0) {
                v.nirvanaUsed = true;
                for (const auto& c : v.hand) discardCard(c);
                v.hand.clear();
                if (v.weapon) { discardCard(*v.weapon); v.weapon.reset(); }
                if (v.armor) { discardCard(*v.armor); v.armor.reset(); }
                if (v.horseMinus) { discardCard(*v.horseMinus); v.horseMinus.reset(); }
                if (v.horsePlus) { discardCard(*v.horsePlus); v.horsePlus.reset(); }
                for (const auto& jc : v.judgeZone) discardCard(jc);
                v.judgeZone.clear();
                v.chained = false;
                v.flipped = false;
                v.hp = std::min(v.maxHp, 3);
                drawCards(nr.dyingVictim, 3);
                addLog(actorZh(nr.dyingVictim) + "发动【涅槃】复原并回至3血摸3牌！", actorEn(nr.dyingVictim) + " [Nirvana] revives (3 HP + 3 cards)!", nr.dyingVictim);
            } else {
                PendingResolution dr{};
                dr.type = PendingResolution::Type::DyingNextSaver;
                dr.dyingVictim = nr.dyingVictim;
                dr.dyingKiller = nr.dyingKiller;
                dr.aoeCursor = 0;
                resStack_.push_back(dr);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::FeatherFan: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::FeatherFanChoice) return false;
            PendingResolution ff = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            DamageType dt = ff.dmgType;
            if (mode >= 0) {
                dt = DamageType::Fire;
                addLog(actorZh(ff.sourceSeat) + "【朱雀羽扇】将【杀】转为【火杀】！",
                       actorEn(ff.sourceSeat) + " Feather Fan converts to Fire Slash!", ff.sourceSeat);
            }
            executeSlashAfterFeatherFan(ff.sourceSeat, ff.card, ff.targetSeat, ff.damage, dt, ff.ignoreArmor, ff.isFreeSlash, ff.hasCauseCard2 ? &ff.card2 : nullptr);
            return true;
        }
        case SkillPromptId::IceSword: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::IceSwordChoice) return false;
            PendingResolution ic = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && players_[ic.targetSeat].alive) {
                addLog(actorZh(ic.sourceSeat) + " 发动【寒冰剑】防止伤害，弃置 " + actorZh(ic.targetSeat) + " 至多2张牌！",
                       actorEn(ic.sourceSeat) + " [Ice Sword] prevents dmg & discards up to 2 from " + actorEn(ic.targetSeat) + "!", ic.sourceSeat, ic.targetSeat);
                stealOrDiscardFrom(ic.sourceSeat, ic.targetSeat, false, false);
                if (players_[ic.targetSeat].alive) stealOrDiscardFrom(ic.sourceSeat, ic.targetSeat, false, false);
            } else {
                dealDamage(ic.sourceSeat, ic.targetSeat, ic.damage, ic.dmgType, &ic.card, true, ic.ignoreArmor, false, false, ic.hasCauseCard2 ? &ic.card2 : nullptr);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::HalberdExtra: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::HalberdChoice) return false;
            PendingResolution hr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            std::vector<int> extraTargets;
            if (hr.targetSeat2 >= 0) extraTargets.push_back(hr.targetSeat2);
            if (mode >= 0 && targetSeat >= 0) {
                extraTargets.push_back(targetSeat);
                if (targetSeat2 >= 0 && targetSeat2 != targetSeat) extraTargets.push_back(targetSeat2);
                int added = (targetSeat2 >= 0 && targetSeat2 != targetSeat) ? 2 : 1;
                addLog(actorZh(hr.sourceSeat) + " 发动【方天画戟】追加" + std::to_string(added) + "名目标！",
                       actorEn(hr.sourceSeat) + " [Sky Piercer Halberd] adds " + std::to_string(added) + " target(s)!", hr.sourceSeat);
            }
            for (int k = static_cast<int>(extraTargets.size()) - 1; k >= 0; --k) {
                PendingResolution defPr{};
                defPr.type = PendingResolution::Type::DeferredSlash;
                defPr.sourceSeat = hr.sourceSeat;
                defPr.targetSeat = extraTargets[k];
                defPr.card = hr.card;
                if (hr.hasCauseCard2) { defPr.card2 = hr.card2; defPr.hasCauseCard2 = true; }
                defPr.damage = hr.damage;
                resStack_.push_back(defPr);
            }
            executeSlash(hr.sourceSeat, hr.card, hr.targetSeat, false, false, hr.hasCauseCard2 ? &hr.card2 : nullptr);
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::LuanWuSlash: {
            if (mode >= 0 && !cards.empty() && targetSeat >= 0) {
                Player& lp = players_[seat];
                if (cards.size() == 2) {
                    if (!lp.weapon || lp.weapon->kind != CardKind::Spear ||
                        cards[0] >= static_cast<int>(lp.hand.size()) || cards[1] >= static_cast<int>(lp.hand.size())) return false;
                    prompt_ = PendingPrompt{};
                    Card c1 = removeHandCard(seat, cards[0], true);
                    Card c2 = removeHandCard(seat, cards[1], true);
                    if (seat != currentSeat_) onLoseCardOffTurn(seat);
                    Suit combSuit = Suit::None;
                    if (effectiveIsRed(seat, c1) && effectiveIsRed(seat, c2)) combSuit = Suit::Heart;
                    else if (effectiveIsBlack(seat, c1) && effectiveIsBlack(seat, c2)) combSuit = Suit::Spade;
                    discardCard(c2);
                    discardCard(c1);
                    pushTableCard(c1);
                    addLog(actorZh(seat) + "【丈八蛇矛】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【杀】响应【乱武】",
                           actorEn(seat) + " [Serpent Spear] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Slash ([Chaos])", seat, targetSeat);
                    Card vSlash{c1.id, CardKind::Slash, combSuit, 1, c1.origKind};
                    executeSlash(seat, vSlash, targetSeat, true, false, &c2);
                } else {
                    if (!canPlayCardAsResponse(seat, cards[0], PromptKind::RespondSlash)) return false;
                    prompt_ = PendingPrompt{};
                    Card sc = takeCardAtIndex(seat, cards[0]);
                    discardCard(sc);
                    pushTableCard(sc);
                    if (!sc.isSlash()) {
                        addLog(actorZh(seat) + " 将 " + formatCardShort(sc, Lang::ZH) + " 当【杀】响应【乱武】",
                               actorEn(seat) + " plays " + formatCardShort(sc, Lang::EN) + " as Slash ([Chaos])", seat, targetSeat);
                        sc.kind = CardKind::Slash;
                    }
                    executeSlash(seat, sc, targetSeat, true);
                }
            } else {
                prompt_ = PendingPrompt{};
                players_[seat].hp -= 1;
                addLog(actorZh(seat) + " 未出【杀】，因【乱武】失去1点体力 (HP:" + std::to_string(players_[seat].hp) + ")",
                       actorEn(seat) + " loses 1 HP to [Chaos] (HP:" + std::to_string(players_[seat].hp) + ")", seat);
                if (players_[seat].hp <= 0) handleDying(seat, -1);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::ShenSu: {
            prompt_ = PendingPrompt{};
            if (mode >= 0 && targetSeat >= 0) {
                judgeSkipDraw_ = true;
                phase_ = TurnPhase::Play;
                Card vSlash{0, CardKind::Slash, Suit::None, 1};
                addLog(actorZh(seat) + "发动【神速】跳过判定与摸牌，视为无距离【杀】！",
                       actorEn(seat) + " [Godspeed]: skips Judge & Draw for range-free Slash!", seat, targetSeat);
                executeSlash(seat, vSlash, targetSeat, true);
                if (state_ == GameState::Playing && resStack_.empty() && prompt_.kind == PromptKind::None) {
                    if (!players_[seat].alive) advanceToNextAliveTurn();
                    else enterPlayPhase();
                }
            } else {
                runJudgePhase();
            }
            return true;
        }
        case SkillPromptId::ZaiQi: {
            prompt_ = PendingPrompt{};
            if (mode >= 0) {
                Player& p = players_[seat];
                int lost = std::max(1, p.maxHp - p.hp);
                int healed = 0, kept = 0;
                std::string revZh, revEn;
                for (int k = 0; k < lost; ++k) {
                    Card c = drawOneCard();
                    pushTableCard(c);
                    if (!revZh.empty()) { revZh += "、"; revEn += ", "; }
                    revZh += formatCardShort(c, Lang::ZH);
                    revEn += formatCardShort(c, Lang::EN);
                    if (c.suit == Suit::Heart) {
                        healPlayer(seat, 1);
                        discardCard(c);
                        ++healed;
                    } else {
                        p.hand.push_back(c);
                        ++kept;
                    }
                }
                addLog(actorZh(seat) + "发动【再起】亮出(" + revZh + ")：回" + std::to_string(healed) + "血，收" + std::to_string(kept) + "牌！",
                       actorEn(seat) + " [Rise Again] reveals (" + revEn + "): +" + std::to_string(healed) + " HP, +" + std::to_string(kept) + " cards!",
                       seat);
                finishDrawPhase();
            } else {
                runDrawPhase();
                finishDrawPhase();
            }
            return true;
        }
        case SkillPromptId::ShuangXiong: {
            prompt_ = PendingPrompt{};
            if (mode >= 0) {
                Player& p = players_[seat];
                Card j = performJudgment(seat, JudgeReason::ShuangXiong, "双雄", "Twin Heroes", false);
                p.hand.push_back(j);
                p.shuangxiongActive = true;
                p.shuangxiongRed = j.isRed();
                addLog(actorZh(seat) + "发动【双雄】获得" + formatCardShort(j, Lang::ZH) + "，本回合" +
                       std::string(p.shuangxiongRed ? "黑色" : "红色") + "手牌当【决斗】！",
                       actorEn(seat) + " [Twin Heroes]: keeps " + formatCardShort(j, Lang::EN) + ", " +
                       std::string(p.shuangxiongRed ? "Black" : "Red") + " hand = Duel!", seat);
                finishDrawPhase();
            } else {
                runDrawPhase();
                finishDrawPhase();
            }
            return true;
        }
        case SkillPromptId::TuXi: {
            prompt_ = PendingPrompt{};
            if (mode >= 0 && targetSeat >= 0) {
                Player& p = players_[seat];
                std::vector<int> tgts{targetSeat};
                if (targetSeat2 >= 0) tgts.push_back(targetSeat2);
                std::string tgtZh, tgtEn;
                for (int t : tgts) {
                    if (players_[t].alive && !players_[t].hand.empty()) {
                        int idx = static_cast<int>(rng_() % players_[t].hand.size());
                        Card stolen = removeHandCard(t, idx);
                        p.hand.push_back(stolen);
                        recordActionBelief(seat, t, true, 1);
                        if (!tgtZh.empty()) { tgtZh += "、"; tgtEn += ", "; }
                        tgtZh += actorZh(t);
                        tgtEn += actorEn(t);
                    }
                }
                addLog(actorZh(seat) + "发动【突袭】从 " + tgtZh + " 偷取手牌",
                       actorEn(seat) + " [Raid]: steals from " + tgtEn, seat);
                finishDrawPhase();
            } else {
                runDrawPhase();
                finishDrawPhase();
            }
            return true;
        }
        case SkillPromptId::LuoYi: {
            prompt_ = PendingPrompt{};
            Player& p = players_[seat];
            int drawN = 2;
            if (p.hasGeneral(GeneralId::ZhouYu) || (p.hasGeneral(GeneralId::SunCe) && p.awakened)) drawN += 1;
            if (p.hasGeneral(GeneralId::LuSu)) drawN += 2;
            if (mode >= 0) {
                drawN = std::max(1, drawN - 1);
                p.luoyiActive = true;
                addLog(actorZh(seat) + "发动【裸衣】本回合杀/决斗伤害+1", actorEn(seat) + " [Bare Chest]: +1 Slash/Duel dmg", seat);
            }
            drawCards(seat, drawN);
            addLog(actorZh(seat) + " 摸了" + std::to_string(drawN) + "张牌",
                   actorEn(seat) + " draws " + std::to_string(drawN) + " card(s)", seat);
            finishDrawPhase();
            return true;
        }
        case SkillPromptId::JuShou: {
            prompt_ = PendingPrompt{};
            if (mode >= 0) {
                drawCards(seat, 3);
                players_[seat].flipped = true;
                addLog(actorZh(seat) + "发动【据守】摸3张牌并翻面！", actorEn(seat) + " [Fortify]: draws 3 & flips face-down!", seat);
            }
            runEndPhase();
            return true;
        }
        case SkillPromptId::XiangLe: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::XiangLeResume) return false;
            PendingResolution xr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty()) {
                Card bc = removeHandCard(seat, cards[0]);
                discardCard(bc);
                pushTableCard(bc);
                emitCardPass(seat, -1, bc);
                addLog(actorZh(seat) + " 弃置【" + cardInfo(bc.kind).nameZh + "】应对" + actorZh(xr.targetSeat) + "【享乐】",
                       actorEn(seat) + " discards " + cardInfo(bc.kind).nameEn + " for " + actorEn(xr.targetSeat) + " [Hedonism]",
                       seat, xr.targetSeat);
                executeSlashAfterXiangLe(xr.sourceSeat, xr.card, xr.targetSeat, xr.damage, xr.dmgType, xr.ignoreArmor, xr.isFreeSlash, xr.hasCauseCard2 ? &xr.card2 : nullptr);
            } else {
                addLog(actorZh(xr.targetSeat) + "【享乐】生效，【" + std::string(cardInfo(xr.card.kind).nameZh) + "】无效！",
                       actorEn(xr.targetSeat) + " [Hedonism] cancels " + std::string(cardInfo(xr.card.kind).nameEn) + "!", xr.targetSeat);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::TianXiang: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::TianXiangResume) return false;
            PendingResolution tr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty() && targetSeat >= 0) {
                Card hc = removeHandCard(seat, cards[0]);
                discardCard(hc);
                recordActionBelief(seat, targetSeat, true, 1);
                addLog(actorZh(seat) + "发动【天香】弃 " + formatCardShort(hc, Lang::ZH) + " 将伤害转移给 " + actorZh(targetSeat),
                       actorEn(seat) + " [Fragrance] drops " + formatCardShort(hc, Lang::EN) + ", redirects dmg to " + actorEn(targetSeat), seat, targetSeat);
                // Qinggang ignoreArmor does NOT carry over to TianXiang redirected target!
                dealDamage(tr.sourceSeat, targetSeat, tr.damage, tr.dmgType, tr.hasCauseCard ? &tr.card : nullptr, tr.fromSlash, false, true, tr.isIronChainProp, tr.hasCauseCard2 ? &tr.card2 : nullptr);
            } else {
                dealDamageAfterTianXiang(tr.sourceSeat, tr.targetSeat, tr.damage, tr.dmgType, tr.hasCauseCard ? &tr.card : nullptr, tr.fromSlash, tr.ignoreArmor, tr.tianXiangDraw, tr.isIronChainProp, tr.hasCauseCard2 ? &tr.card2 : nullptr);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::GangLie: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::GangLieChoice) return false;
            PendingResolution gr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && cards.size() == 2) {
                std::string dropZh, dropEn;
                for (int idx : cards) {
                    Card dc = removeHandCard(seat, idx, true);
                    discardCard(dc);
                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                    dropZh += formatCardShort(dc, Lang::ZH);
                    dropEn += formatCardShort(dc, Lang::EN);
                }
                if (seat != currentSeat_) onLoseCardOffTurn(seat);
                addLog(actorZh(seat) + " 弃置2张手牌（" + dropZh + "）抵消【刚烈】",
                       actorEn(seat) + " discards 2 (" + dropEn + ") vs [Unyielding]", seat);
            } else {
                dealDamage(gr.sourceSeat, seat, 1, DamageType::Normal);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::JieMing: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::JieMingChoice) return false;
            prompt_ = PendingPrompt{};
            if (mode >= 0 && targetSeat >= 0) {
                resStack_.back().damage -= 1;
                if (resStack_.back().damage <= 0) resStack_.pop_back();
                int cap = std::min(5, players_[targetSeat].maxHp);
                int def = std::max(0, cap - static_cast<int>(players_[targetSeat].hand.size()));
                if (def > 0) {
                    drawCards(targetSeat, def);
                    addLog(actorZh(seat) + "【节命】令 " + actorZh(targetSeat) + " 摸" + std::to_string(def) + "张牌",
                           actorEn(seat) + " [Devotion]: " + actorEn(targetSeat) + " draws " + std::to_string(def), seat, targetSeat);
                }
            } else {
                resStack_.pop_back();
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::FangZhu: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::FangZhuChoice) return false;
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && targetSeat >= 0 && players_[targetSeat].alive) {
                bool wasFlipped = players_[targetSeat].flipped;
                players_[targetSeat].flipped = !wasFlipped;
                int drawCnt = std::max(1, players_[seat].maxHp - players_[seat].hp);
                drawCards(targetSeat, drawCnt);
                recordActionBelief(seat, targetSeat, !wasFlipped, 2);
                addLog(actorZh(seat) + "【放逐】令 " + std::string(generalDef(players_[targetSeat].general).nameZh) +
                       " 摸" + std::to_string(drawCnt) + "张牌并" + (wasFlipped ? "翻回正面！" : "翻面！"),
                       actorEn(seat) + " [Exile]: " + std::string(generalDef(players_[targetSeat].general).nameEn) +
                       " draws " + std::to_string(drawCnt) + (wasFlipped ? " & unflips!" : " & flips!"),
                       seat, targetSeat);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::TiaoXinSlash: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::TiaoXinChoice) return false;
            PendingResolution tx = resStack_.back();
            if (mode >= 0 && !cards.empty()) {
                Player& tp = players_[seat];
                if (cards.size() == 2) {
                    if (!tp.weapon || tp.weapon->kind != CardKind::Spear ||
                        cards[0] >= static_cast<int>(tp.hand.size()) || cards[1] >= static_cast<int>(tp.hand.size())) return false;
                    resStack_.pop_back();
                    prompt_ = PendingPrompt{};
                    Card c1 = removeHandCard(seat, cards[0], true);
                    Card c2 = removeHandCard(seat, cards[1], true);
                    if (seat != currentSeat_) onLoseCardOffTurn(seat);
                    Suit combSuit = Suit::None;
                    if (effectiveIsRed(seat, c1) && effectiveIsRed(seat, c2)) combSuit = Suit::Heart;
                    else if (effectiveIsBlack(seat, c1) && effectiveIsBlack(seat, c2)) combSuit = Suit::Spade;
                    discardCard(c2);
                    discardCard(c1);
                    pushTableCard(c1);
                    addLog(actorZh(seat) + "【丈八蛇矛】将 " + formatCardShort(c1, Lang::ZH) + "、" + formatCardShort(c2, Lang::ZH) + " 当【杀】响应【挑衅】",
                           actorEn(seat) + " [Serpent Spear] converts " + formatCardShort(c1, Lang::EN) + ", " + formatCardShort(c2, Lang::EN) + " -> Slash ([Provoke])", seat, tx.sourceSeat);
                    Card vSlash{c1.id, CardKind::Slash, combSuit, 1, c1.origKind};
                    executeSlash(seat, vSlash, tx.sourceSeat, true, false, &c2);
                } else {
                    if (!canPlayCardAsResponse(seat, cards[0], PromptKind::RespondSlash)) return false;
                    resStack_.pop_back();
                    prompt_ = PendingPrompt{};
                    Card sc = takeCardAtIndex(seat, cards[0]);
                    discardCard(sc);
                    pushTableCard(sc);
                    if (!sc.isSlash()) {
                        addLog(actorZh(seat) + " 将 " + formatCardShort(sc, Lang::ZH) + " 当【杀】响应【挑衅】",
                               actorEn(seat) + " plays " + formatCardShort(sc, Lang::EN) + " as Slash ([Provoke])", seat, tx.sourceSeat);
                        sc.kind = CardKind::Slash;
                    }
                    executeSlash(seat, sc, tx.sourceSeat, true);
                }
            } else {
                resStack_.pop_back();
                prompt_ = PendingPrompt{};
                stealOrDiscardFrom(tx.sourceSeat, seat, false, false);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::FanJianGuess: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::FanJianChoice) return false;
            PendingResolution fj = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            Suit guess = static_cast<Suit>(mode);
            players_[seat].hand.push_back(fj.card);
            addLog(actorZh(fj.sourceSeat) + "对 " + actorZh(seat) + " 发动【反间】(" + actorZh(seat) + "猜" + suitSymbol(guess) + "，亮出" + formatCardShort(fj.card, Lang::ZH) + ")",
                   actorEn(fj.sourceSeat) + " [Sow Discord] on " + actorEn(seat) + " (guessed " + suitSymbol(guess) + ", got " + formatCardShort(fj.card, Lang::EN) + ")", fj.sourceSeat, seat);
            if (guess != effectiveSuit(seat, fj.card)) {
                dealDamage(fj.sourceSeat, seat, 1, DamageType::Normal);
            } else {
                addLog(actorZh(seat) + " 猜中花色，【反间】未生效",
                       actorEn(seat) + " guesses right: [Sow Discord] misses", seat);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::FireAttackShow: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::FireAttackShowChoice) return false;
            PendingResolution fp = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (cards.empty()) return false;
            Card shown = players_[seat].hand[cards[0]];
            Suit effSuit = (players_[seat].hasGeneral(GeneralId::XiaoQiao) && shown.suit == Suit::Spade) ? Suit::Heart : shown.suit;
            addLog(std::string(generalDef(players_[seat].general).nameZh) + " 展示手牌 " + formatCardShort(shown, Lang::ZH),
                   std::string(generalDef(players_[seat].general).nameEn) + " reveals " + formatCardShort(shown, Lang::EN), seat);
            int src = fp.sourceSeat;
            if (src >= 0 && src < numPlayers() && players_[src].alive) {
                if (players_[src].isHuman) {
                    bool hasMatch = false;
                    for (const auto& hc : players_[src].hand) {
                        Suit hcEff = (players_[src].hasGeneral(GeneralId::XiaoQiao) && hc.suit == Suit::Spade) ? Suit::Heart : hc.suit;
                        if (hcEff == effSuit) { hasMatch = true; break; }
                    }
                    if (hasMatch) {
                        PendingResolution fpd{};
                        fpd.type = PendingResolution::Type::FireAttackDiscardChoice;
                        fpd.sourceSeat = src;
                        fpd.targetSeat = seat;
                        fpd.card = fp.card;
                        fpd.damage = static_cast<int>(effSuit);
                        resStack_.push_back(fpd);

                        prompt_ = PendingPrompt{};
                        prompt_.kind = PromptKind::SkillChoice;
                        prompt_.skillPrompt = SkillPromptId::FireAttackDiscard;
                        prompt_.playerSeat = src;
                        prompt_.sourceSeat = seat;
                        prompt_.minCards = 1;
                        prompt_.maxCards = 1;
                        prompt_.canSkip = true;
                        prompt_.requiredSuit = effSuit;
                        prompt_.okLabelZh = "弃牌火攻";
                        prompt_.okLabelEn = "Discard";
                        prompt_.msgZh = "【火攻】展示 " + formatCardShort(shown, Lang::ZH) + "，弃1张" + suitSymbol(effSuit) + "牌造成1点火焰伤害？";
                        prompt_.msgEn = "[Fire Attack] Revealed " + formatCardShort(shown, Lang::EN) + ": discard " + suitSymbol(effSuit) + " for 1 fire dmg?";
                        return true;
                    }
                    addLog(std::string(generalDef(players_[src].general).nameZh) + " 未弃同花色，【火攻】未生效",
                           std::string(generalDef(players_[src].general).nameEn) + " has no match: Fire Attack fails", src);
                } else {
                    int matchIdx = aiPickFireAttackDiscard(src, seat, effSuit);
                    if (matchIdx >= 0 && matchIdx < static_cast<int>(players_[src].hand.size())) {
                        Card dc = removeHandCard(src, matchIdx);
                        discardCard(dc);
                        addLog(std::string(generalDef(players_[src].general).nameZh) + " 弃置 " + formatCardShort(dc, Lang::ZH) + " 发动【火攻】命中！",
                               std::string(generalDef(players_[src].general).nameEn) + " discards " + formatCardShort(dc, Lang::EN) + ": Fire Attack hits!", src);
                        dealDamage(src, seat, 1, DamageType::Fire, &fp.card);
                    } else {
                        addLog(std::string(generalDef(players_[src].general).nameZh) + " 未弃同花色，【火攻】未生效",
                               std::string(generalDef(players_[src].general).nameEn) + " has no match: Fire Attack fails", src);
                    }
                }
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::FireAttackDiscard: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::FireAttackDiscardChoice) return false;
            PendingResolution fp = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty()) {
                Card dc = removeHandCard(seat, cards[0]);
                discardCard(dc);
                addLog(std::string(generalDef(players_[seat].general).nameZh) + " 弃置 " + formatCardShort(dc, Lang::ZH) + " 发动【火攻】命中！",
                       std::string(generalDef(players_[seat].general).nameEn) + " discards " + formatCardShort(dc, Lang::EN) + ": Fire Attack hits!", seat);
                dealDamage(seat, fp.targetSeat, 1, DamageType::Fire, &fp.card);
            } else {
                addLog(std::string(generalDef(players_[seat].general).nameZh) + " 放弃弃牌，【火攻】未生效",
                       std::string(generalDef(players_[seat].general).nameEn) + " skips Fire Attack discard", seat);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::AxeForce: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::AxeChoice) return false;
            PendingResolution ar = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && cards.size() == 2) {
                std::string dropZh, dropEn;
                for (int idx : cards) {
                    Card dc = takeCardAtIndex(seat, idx, true);
                    discardCard(dc);
                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                    dropZh += formatCardShort(dc, Lang::ZH);
                    dropEn += formatCardShort(dc, Lang::EN);
                }
                if (seat != currentSeat_) onLoseCardOffTurn(seat);
                addLog(actorZh(seat) + " 发动【贯石斧】弃置(" + dropZh + ")强制命中！",
                       actorEn(seat) + " [Rock Axe] discards (" + dropEn + ") to force Slash hit!", seat, ar.targetSeat);
                onSlashHit(ar.sourceSeat, ar.targetSeat, ar.damage, ar.dmgType, ar.ignoreArmor, ar.card, ar.hasCauseCard2 ? &ar.card2 : nullptr);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::BladeChase: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::BladeChoice) return false;
            PendingResolution br = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty()) {
                Card follow = takeCardAtIndex(seat, cards[0]);
                discardCard(follow);
                pushTableCard(follow);
                if (follow.isSlash()) {
                    addLog(actorZh(seat) + " 发动【青龙偃月刀】追击出 " + formatCardShort(follow, Lang::ZH) + "！",
                           actorEn(seat) + " [Green Dragon Blade] chases with " + formatCardShort(follow, Lang::EN) + "!", seat, br.targetSeat);
                } else {
                    addLog(actorZh(seat) + " 发动【青龙偃月刀】将 " + formatCardShort(follow, Lang::ZH) + " 当【杀】追击！",
                           actorEn(seat) + " [Green Dragon Blade] chases with " + formatCardShort(follow, Lang::EN) + " as Slash!", seat, br.targetSeat);
                    follow.kind = CardKind::Slash;
                }
                executeSlash(seat, follow, br.targetSeat, true);
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::DoubleSwordsDrop: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::DoubleSwordsChoice) return false;
            PendingResolution dsr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty()) {
                Card dc = removeHandCard(seat, cards[0]);
                discardCard(dc);
                addLog(actorZh(seat) + " 因【雌雄双股剑】弃置 " + formatCardShort(dc, Lang::ZH),
                       actorEn(seat) + " discards " + formatCardShort(dc, Lang::EN) + " (Double Swords)", seat);
            } else {
                drawCards(dsr.sourceSeat, 1);
                addLog(actorZh(dsr.sourceSeat) + "【雌雄双股剑】摸1张牌",
                       actorEn(dsr.sourceSeat) + " draws 1 (Double Swords)", dsr.sourceSeat);
            }
            executeSlashAfterFeatherFan(dsr.sourceSeat, dsr.card, dsr.targetSeat, dsr.damage, dsr.dmgType, dsr.ignoreArmor, dsr.isFreeSlash, dsr.hasCauseCard2 ? &dsr.card2 : nullptr);
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::LieRenClash: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::LieRenChoice) return false;
            PendingResolution lr = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            int vicSeat = lr.targetSeat;
            if (mode >= 0 && !cards.empty() && players_[vicSeat].alive && !players_[vicSeat].hand.empty()) {
                int tgIdx = 0;
                for (int i = 1; i < static_cast<int>(players_[vicSeat].hand.size()); ++i) {
                    if (players_[vicSeat].hand[i].rank > players_[vicSeat].hand[tgIdx].rank) tgIdx = i;
                }
                Card c1 = removeHandCard(seat, cards[0]);
                Card c2 = removeHandCard(vicSeat, tgIdx);
                discardCard(c1);
                discardCard(c2);
                if (c1.rank > c2.rank) {
                    addLog(actorZh(seat) + "【烈刃】拼点胜 (" + formatCardShort(c1, Lang::ZH) + " > " + formatCardShort(c2, Lang::ZH) + ")，抢夺1牌！",
                           actorEn(seat) + " [Fierce Blade] wins clash (" + formatCardShort(c1, Lang::EN) + " > " + formatCardShort(c2, Lang::EN) + ")!", seat, vicSeat);
                    if (players_[vicSeat].alive) stealOrDiscardFrom(seat, vicSeat, true, false);
                } else {
                    addLog(actorZh(seat) + "【烈刃】拼点败 (" + formatCardShort(c1, Lang::ZH) + " <= " + formatCardShort(c2, Lang::ZH) + ")",
                           actorEn(seat) + " [Fierce Blade] loses clash (" + formatCardShort(c1, Lang::EN) + " <= " + formatCardShort(c2, Lang::EN) + ")", seat, vicSeat);
                }
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::BeiGeDrop: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::BeiGeChoice) return false;
            PendingResolution bg = resStack_.back();
            resStack_.pop_back();
            prompt_ = PendingPrompt{};
            int vicSeat = bg.targetSeat;
            int atkSeat = bg.targetSeat2;
            if (mode >= 0 && !cards.empty() && players_[vicSeat].alive) {
                Card bgDrop = takeCardAtIndex(seat, cards[0]);
                discardCard(bgDrop);
                addLog(actorZh(seat) + " 弃置 " + formatCardShort(bgDrop, Lang::ZH) + " 发动【悲歌】！",
                       actorEn(seat) + " drops " + formatCardShort(bgDrop, Lang::EN) + " for [Lament]!", seat, vicSeat);
                Card bj = performJudgment(vicSeat, JudgeReason::BeiGe, "悲歌", "Lament");
                if (bj.suit == Suit::Heart) {
                    healPlayer(vicSeat, 1);
                    addLog(actorZh(seat) + "【悲歌】判定红桃，" + actorZh(vicSeat) + " 回1血！",
                           actorEn(seat) + " [Lament] Heart: " + actorEn(vicSeat) + " +1 HP!", seat, vicSeat);
                } else if (bj.suit == Suit::Diamond) {
                    drawCards(vicSeat, 2);
                    addLog(actorZh(seat) + "【悲歌】判定方块，" + actorZh(vicSeat) + " 摸2牌！",
                           actorEn(seat) + " [Lament] Diamond: " + actorEn(vicSeat) + " +2 cards!", seat, vicSeat);
                } else if (bj.suit == Suit::Club && atkSeat >= 0 && players_[atkSeat].alive) {
                    std::string dropZh, dropEn;
                    int dropped = 0;
                    Player& atkP = players_[atkSeat];
                    for (int d = 0; d < 2 && atkP.alive; ++d) {
                        if (!atkP.hand.empty()) {
                            int worst = 0, wKv = aiCardKeepValue(*this, atkSeat, atkP.hand[0]);
                            for (int k = 1; k < static_cast<int>(atkP.hand.size()); ++k) {
                                int kv = aiCardKeepValue(*this, atkSeat, atkP.hand[k]);
                                if (kv < wKv) { wKv = kv; worst = k; }
                            }
                            Card dc = removeHandCard(atkSeat, worst, true);
                            discardCard(dc);
                            if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                            dropZh += formatCardShort(dc, Lang::ZH);
                            dropEn += formatCardShort(dc, Lang::EN);
                            ++dropped;
                        } else if (atkP.totalEquips() > 0) {
                            static constexpr int kEqs[4] = {kEquipIdxHorseMinus, kEquipIdxHorsePlus, kEquipIdxArmor, kEquipIdxWeapon};
                            for (int eqi : kEqs) {
                                if (cardAtIndex(atkSeat, eqi)) {
                                    Card eq = takeCardAtIndex(atkSeat, eqi, true);
                                    discardCard(eq);
                                    if (!dropZh.empty()) { dropZh += "、"; dropEn += ", "; }
                                    dropZh += formatCardShort(eq, Lang::ZH);
                                    dropEn += formatCardShort(eq, Lang::EN);
                                    ++dropped;
                                    break;
                                }
                            }
                        }
                    }
                    if (dropped > 0 && atkSeat != currentSeat_) onLoseCardOffTurn(atkSeat);
                    addLog(actorZh(seat) + "【悲歌】判定梅花，" + actorZh(atkSeat) + " 弃" + std::to_string(dropped) + "牌" +
                           (!dropZh.empty() ? "（" + dropZh + "）" : "") + "！",
                           actorEn(seat) + " [Lament] Club: " + actorEn(atkSeat) + " drops " + std::to_string(dropped) +
                           (!dropEn.empty() ? " (" + dropEn + ")" : "") + "!", seat, atkSeat);
                } else if (bj.suit == Suit::Spade && atkSeat >= 0 && players_[atkSeat].alive) {
                    players_[atkSeat].flipped = !players_[atkSeat].flipped;
                    addLog(actorZh(seat) + "【悲歌】判定黑桃，" + actorZh(atkSeat) + " 翻面！",
                           actorEn(seat) + " [Lament] Spade: " + actorEn(atkSeat) + " flips!", seat, atkSeat);
                }
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::HuaShenPick: {
            int isEndPhase = prompt_.sourceSeat;
            Player& zp = players_[seat];
            if (mode == 1 && zp.zuociPool.size() > 2) {
                huashenPreviewIdx_ = (huashenPreviewIdx_ + 1) % static_cast<int>(zp.zuociPool.size());
                GeneralId nextMask = zp.zuociPool[huashenPreviewIdx_];
                prompt_.okLabelZh = std::string("选:") + generalDef(nextMask).nameZh;
                prompt_.okLabelEn = std::string("-> ") + generalDef(nextMask).nameEn;
                prompt_.msgZh = std::string("【化身】") + (isEndPhase ? "结束阶段：" : "当前：") + generalDef(zp.zuociMask).nameZh +
                                " -> 候选：" + generalDef(nextMask).nameZh + "（" + generalDef(nextMask).skillNameZh + "）[" +
                                std::to_string(huashenPreviewIdx_ + 1) + "/" + std::to_string(zp.zuociPool.size()) + "]";
                prompt_.msgEn = std::string("[Incarnate] ") + (isEndPhase ? "End: " : "Cur: ") + generalDef(zp.zuociMask).nameEn +
                                " -> " + generalDef(nextMask).nameEn + " [" + std::to_string(huashenPreviewIdx_ + 1) + "/" +
                                std::to_string(zp.zuociPool.size()) + "]";
                return true;
            }
            prompt_ = PendingPrompt{};
            if (mode == 0 && !zp.zuociPool.empty()) {
                int idx = std::clamp(huashenPreviewIdx_, 0, static_cast<int>(zp.zuociPool.size()) - 1);
                GeneralId chosen = zp.zuociPool[idx];
                if (chosen != zp.zuociMask) {
                    setZuoCiMask(seat, chosen);
                    addLog("左慈【化身】切换为 " + std::string(generalDef(zp.zuociMask).nameZh) + " 技能",
                           "Zuo Ci [Incarnate]: switched to " + std::string(generalDef(zp.zuociMask).nameEn), seat);
                    if (state_ != GameState::Playing || !resStack_.empty() || prompt_.kind != PromptKind::None) return true;
                }
            }
            if (isEndPhase) runEndPhase();
            else runStartPhase();
            return true;
        }
        case SkillPromptId::BaoNueJudge: {
            if (resStack_.empty() || resStack_.back().type != PendingResolution::Type::BaoNueChoice) return false;
            prompt_ = PendingPrompt{};
            if (mode >= 0) {
                int ldSeat = resStack_.back().targetSeat;
                resStack_.back().damage--;
                if (resStack_.back().damage <= 0) resStack_.pop_back();
                if (ldSeat >= 0 && ldSeat < numPlayers() && players_[ldSeat].alive && players_[ldSeat].hp < players_[ldSeat].maxHp) {
                    Card bn = performJudgment(seat, JudgeReason::BaoNue, "暴虐", "Tyranny");
                    if (bn.suit == Suit::Spade) {
                        healPlayer(ldSeat, 1);
                        addLog(actorZh(seat) + "响应【暴虐】判定黑桃，" + actorZh(ldSeat) + " 回复1点体力！",
                               actorEn(seat) + " [Tyranny] Spade: " + actorEn(ldSeat) + " +1 HP!", seat, ldSeat);
                    } else {
                        addLog(actorZh(seat) + "响应【暴虐】未判黑桃",
                               actorEn(seat) + " [Tyranny]: not Spade", seat, ldSeat);
                    }
                }
            } else {
                resStack_.pop_back();
            }
            if (state_ == GameState::Playing && prompt_.kind == PromptKind::None) resumePendingResolution();
            return true;
        }
        case SkillPromptId::QiaoBianDraw: {
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty() && targetSeat >= 0) {
                Card dropped = removeHandCard(seat, cards[0]);
                discardCard(dropped);
                std::vector<int> tgts = {targetSeat};
                if (targetSeat2 >= 0 && targetSeat2 != targetSeat) tgts.push_back(targetSeat2);
                std::string tgtZh, tgtEn;
                for (int t : tgts) {
                    if (t >= 0 && t < numPlayers() && players_[t].alive && !players_[t].hand.empty()) {
                        int idx = static_cast<int>(rng_() % players_[t].hand.size());
                        players_[seat].hand.push_back(removeHandCard(t, idx));
                        recordActionBelief(seat, t, true, 1);
                        if (!tgtZh.empty()) { tgtZh += "、"; tgtEn += ", "; }
                        tgtZh += actorZh(t);
                        tgtEn += actorEn(t);
                    }
                }
                addLog(actorZh(seat) + "发动【巧变】弃" + formatCardShort(dropped, Lang::ZH) + "，偷取 " + tgtZh + " 各1张手牌！",
                       actorEn(seat) + " [Adaptable] drops " + formatCardShort(dropped, Lang::EN) + ", steals from " + tgtEn + "!", seat);
                finishDrawPhase();
            } else {
                runDrawPhase();
                finishDrawPhase();
            }
            return true;
        }
        case SkillPromptId::QiaoBianDiscard: {
            prompt_ = PendingPrompt{};
            if (mode >= 0 && !cards.empty()) {
                Card qbDrop = removeHandCard(seat, cards[0]);
                discardCard(qbDrop);
                addLog(actorZh(seat) + "发动【巧变】弃 " + formatCardShort(qbDrop, Lang::ZH) + " 跳过弃牌阶段！",
                       actorEn(seat) + " [Adaptable]: discards " + formatCardShort(qbDrop, Lang::EN) + " to skip Discard!", seat);
                runEndPhase();
            } else {
                enterDiscardPhase();
            }
            return true;
        }
        case SkillPromptId::HaoShiSplit: {
            prompt_ = PendingPrompt{};
            if (targetSeat >= 0 && targetSeat < numPlayers() && players_[targetSeat].alive) {
                int given = 0;
                for (int idx : cards) {
                    if (idx >= 0 && idx < static_cast<int>(players_[seat].hand.size())) {
                        players_[targetSeat].hand.push_back(removeHandCard(seat, idx));
                        ++given;
                    }
                }
                if (given > 0) {
                    recordActionBelief(seat, targetSeat, false, 1);
                    addLog(actorZh(seat) + "【好施】将" + std::to_string(given) + "张手牌交给 " + actorZh(targetSeat),
                           actorEn(seat) + " [Generosity]: gives " + std::to_string(given) + " cards to " + actorEn(targetSeat),
                           seat, targetSeat);
                }
            }
            finishDrawPhase();
            return true;
        }
        default:
            return false;
    }
}

bool GameEngine::humanPickGraceCard(int poolIdx) {
    if (state_ != GameState::Playing || prompt_.kind != PromptKind::PickGraceCard) return false;
    if (poolIdx < 0 || poolIdx >= static_cast<int>(gracePool_.size())) return false;
    int seat = prompt_.playerSeat;
    Card chosen = gracePool_[poolIdx];
    players_[seat].hand.push_back(chosen);
    gracePool_.erase(gracePool_.begin() + poolIdx);
    addLog(actorZh(seat) + " 选走了 " + formatCardShort(chosen, Lang::ZH),
           actorEn(seat) + " picks " + formatCardShort(chosen, Lang::EN), seat);
    prompt_ = PendingPrompt{};
    resumePendingResolution();
    return true;
}

bool GameEngine::runSelftest(int numGames) {
    int lordWins = 0, rebelWins = 0, renegadeWins = 0;
    for (int g = 0; g < numGames; ++g) {
        GameEngine eng;
        GameMode m = (g % 2 == 0) ? GameMode::Identity5 : GameMode::Identity8;
        eng.startNewGame(m, 1000u + static_cast<uint32_t>(g) * 7919u, true);
        int steps = 0;
        while (eng.state() == GameState::Playing && steps < 6000) {
            eng.stepAiOrPhase();
            ++steps;
        }
        if (eng.state() != GameState::GameOver) {
            std::fprintf(stderr, "[SELFTEST FAIL] Game %d stalled after %d steps (turn %d)\n", g, steps, eng.turnCount());
            return false;
        }
        if (eng.winner() == WinnerSide::LordAndLoyalist) ++lordWins;
        else if (eng.winner() == WinnerSide::Rebels) ++rebelWins;
        else if (eng.winner() == WinnerSide::Renegade) ++renegadeWins;
    }
    std::printf("[SELFTEST PASS] %d games completed cleanly (Lord/Loyalist=%d, Rebel=%d, Renegade=%d)\n",
                numGames, lordWins, rebelWins, renegadeWins);
    return true;
}

} // namespace sgs
