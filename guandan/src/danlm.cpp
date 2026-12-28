#include "danlm.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <fstream>

namespace gd {

// DanLM token constants (must match linux/danlm/encoder.py)
static constexpr int D_PLAYER_OFFSET = 1;
static constexpr int D_CARD_OFFSET   = 5;
static constexpr int D_PTYPE_OFFSET  = 59;
static constexpr int D_PTYPE_FIN     = 70;
static constexpr int D_RANK_OFFSET   = 71;
static constexpr int D_TRI_GIVE      = 86;
static constexpr int D_TRI_BACK      = 87;
static constexpr int D_TRI_OPPO      = 88;
static constexpr int D_FLAG_SUB      = 89;
static constexpr int D_FLAG_WIND     = 90;
static constexpr int D_MAX_SEQ       = 1280;

static int danCardRank(int c54) {
    if (c54 == 52) return 13;
    if (c54 == 53) return 14;
    return c54 % 13;
}

static bool danIsWild(int c54, int level) {
    return c54 < 52 && (c54 / 13) == 0 && (c54 % 13) == level;
}

int cardToDan54(const Card& c) {
    int r = c.rank();
    if (r == RANK_SJ) return 52;
    if (r == RANK_BJ) return 53;
    int s = c.suit();
    // gd: 0=Spade, 1=Heart, 2=Club, 3=Diamond -> DanLM: 0=Heart, 1=Spade, 2=Club, 3=Diamond
    int ds = (s == SUIT_HEART) ? 0 : (s == SUIT_SPADE ? 1 : s);
    return ds * 13 + r;
}

int comboTypeToDanPtype(ComboType t) {
    switch (t) {
        case ComboType::Invalid:       return 0;
        case ComboType::Single:        return 1;
        case ComboType::Pair:          return 2;
        case ComboType::Triple:        return 3;
        case ComboType::FullHouse:     return 4;
        case ComboType::Tube:          return 5;
        case ComboType::SteelPlate:    return 6;
        case ComboType::Straight:      return 7;
        case ComboType::Bomb:          return 8;
        case ComboType::StraightFlush: return 9;
        case ComboType::JokerBomb:     return 10;
    }
    return 0;
}

// Convert strength (0..15) back to natural rank (0..14)
static int strengthToNaturalRank(int str, int levelRank) {
    if (str == 15) return RANK_BJ;
    if (str == 14) return RANK_SJ;
    if (str == 13) return levelRank;
    if (str < levelRank) return str;
    return str + 1;
}

static int seqLastRank(int start, int len) {
    int pos = start + len - 1; // 0=A(low), 1=2..12=K, 13=A(high)
    if (pos == 0 || pos == 13) return RANK_A;
    return pos - 1;
}

int comboToDanKeyRank(const Combo& c, int levelRank) {
    switch (c.type) {
        case ComboType::Invalid:
        case ComboType::JokerBomb:
            return 0;
        case ComboType::Straight:
        case ComboType::StraightFlush:
            return seqLastRank(c.mainValue, 5);
        case ComboType::Tube:
            return seqLastRank(c.mainValue, 3);
        case ComboType::SteelPlate:
            return seqLastRank(c.mainValue, 2);
        default:
            return strengthToNaturalRank(c.mainValue, levelRank);
    }
}

static std::vector<int> orderPlayCards(const std::vector<int>& cards, int ptype, int keyRank, int level) {
    if (ptype == 4) {
        // FullHouse: naturals of keyRank + needed wilds, then other naturals + remaining wilds
        std::vector<int> wilds, natKey, natOther;
        for (int c : cards) {
            if (danIsWild(c, level)) wilds.push_back(c);
            else if (danCardRank(c) == keyRank) natKey.push_back(c);
            else natOther.push_back(c);
        }
        std::sort(wilds.begin(), wilds.end());
        std::sort(natKey.begin(), natKey.end());
        std::sort(natOther.begin(), natOther.end());
        int nWildTrip = std::max(0, 3 - static_cast<int>(natKey.size()));
        std::vector<int> out = natKey;
        for (int i = 0; i < nWildTrip && i < static_cast<int>(wilds.size()); ++i) out.push_back(wilds[i]);
        out.insert(out.end(), natOther.begin(), natOther.end());
        for (int i = nWildTrip; i < static_cast<int>(wilds.size()); ++i) out.push_back(wilds[i]);
        return out;
    }
    if (ptype == 5 || ptype == 6 || ptype == 7 || ptype == 9) {
        int len = (ptype == 5) ? 3 : (ptype == 6 ? 2 : 5);
        int gsize = (ptype == 5) ? 2 : (ptype == 6 ? 3 : 1);
        // Find sequence ending at keyRank
        std::vector<int> seq;
        int endPos = (keyRank == RANK_A) ? 13 : (keyRank + 1);
        int startPos = endPos - len + 1;
        for (int k = 0; k < len; ++k) {
            int p = startPos + k;
            seq.push_back((p == 0 || p == 13) ? RANK_A : (p - 1));
        }
        std::vector<int> wilds;
        std::array<std::vector<int>, 15> byRank;
        for (int c : cards) {
            if (danIsWild(c, level)) wilds.push_back(c);
            else byRank[danCardRank(c)].push_back(c);
        }
        std::sort(wilds.begin(), wilds.end());
        for (auto& v : byRank) std::sort(v.begin(), v.end());
        size_t wi = 0;
        std::vector<int> out;
        for (int r : seq) {
            for (int c : byRank[r]) out.push_back(c);
            int need = std::max(0, gsize - static_cast<int>(byRank[r].size()));
            for (int k = 0; k < need && wi < wilds.size(); ++k) out.push_back(wilds[wi++]);
        }
        while (wi < wilds.size()) out.push_back(wilds[wi++]);
        return out;
    }
    std::vector<int> out = cards;
    std::sort(out.begin(), out.end());
    return out;
}

// ---- DanTokenizer ----

void DanTokenizer::reset(int levelRank, int mySeat) {
    level_ = levelRank;
    mySeat_ = mySeat;
    toks_.clear();
    toks_.push_back(D_RANK_OFFSET + levelRank);
    passStreak_ = 0;
    rest_ = { 27, 27, 27, 27 };
    maxPlayer_ = -1;
    finished_ = { false, false, false, false };
}

void DanTokenizer::emitPlay(int ptype, int keyRank, const std::vector<int>& cards54) {
    toks_.push_back(D_PTYPE_OFFSET + ptype);
    if (ptype != 0 && ptype != 10) {
        toks_.push_back(D_RANK_OFFSET + keyRank);
    }
    auto ordered = orderPlayCards(cards54, ptype, keyRank, level_);
    for (int c : ordered) {
        toks_.push_back(D_CARD_OFFSET + c);
    }
}

void DanTokenizer::observePlay(int seat, const Combo& combo, const std::array<int, 4>& postRest) {
    seat &= 3;
    int rel = (seat - mySeat_ + 4) & 3;
    toks_.push_back(D_PLAYER_OFFSET + rel);

    int ptype = comboTypeToDanPtype(combo.type);
    int keyRank = comboToDanKeyRank(combo, level_);
    std::vector<int> cards54;
    cards54.reserve(combo.cards.size());
    for (const Card& c : combo.cards) cards54.push_back(cardToDan54(c));

    emitPlay(ptype, keyRank, cards54);
    rest_ = postRest;

    if (ptype == 0) {
        passStreak_++;
        int active = 0;
        for (int r : rest_) if (r > 0) active++;
        bool maxActive = (maxPlayer_ >= 0 && rest_[maxPlayer_] > 0);
        int threshold = std::max(1, active - (maxActive ? 1 : 0));
        if (passStreak_ >= threshold) {
            toks_.push_back((maxPlayer_ >= 0 && rest_[maxPlayer_] == 0) ? D_FLAG_WIND : D_FLAG_SUB);
            passStreak_ = 0;
        }
    } else {
        passStreak_ = 0;
        maxPlayer_ = seat;
        if (rest_[seat] == 0 && !finished_[seat]) {
            finished_[seat] = true;
            toks_.push_back(D_PLAYER_OFFSET + rel);
            toks_.push_back(D_PTYPE_FIN);
        }
    }
}

void DanTokenizer::observeTribute(const std::vector<std::array<int, 3>>& records, bool anti) {
    if (anti) {
        for (const auto& rec : records) {
            int grel = (rec[0] - mySeat_ + 4) & 3;
            int rrel = (rec[1] - mySeat_ + 4) & 3;
            int card = (rec[2] < 0) ? 53 : rec[2];
            toks_.push_back(D_TRI_GIVE);
            toks_.push_back(D_PLAYER_OFFSET + rrel);
            toks_.push_back(D_PLAYER_OFFSET + grel);
            toks_.push_back(D_CARD_OFFSET + card);
        }
        return;
    }
    size_t n = records.size() / 2;
    for (size_t i = 0; i < records.size(); ++i) {
        int grel = (records[i][0] - mySeat_ + 4) & 3;
        int rrel = (records[i][1] - mySeat_ + 4) & 3;
        int card = records[i][2];
        if (i < n) {
            toks_.push_back(D_TRI_GIVE);
            if (n >= 2) {
                toks_.push_back(D_TRI_OPPO);
                toks_.push_back(D_PLAYER_OFFSET + grel);
            } else {
                toks_.push_back(D_PLAYER_OFFSET + rrel);
                toks_.push_back(D_PLAYER_OFFSET + grel);
            }
            toks_.push_back(D_CARD_OFFSET + card);
        } else {
            toks_.push_back(D_TRI_BACK);
            toks_.push_back(D_PLAYER_OFFSET + rrel);
            toks_.push_back(D_PLAYER_OFFSET + grel);
            toks_.push_back(D_CARD_OFFSET + card);
        }
    }
}

std::vector<int> DanTokenizer::decisionTokens() const {
    std::vector<int> out = toks_;
    out.push_back(D_PLAYER_OFFSET + 0);
    if (static_cast<int>(out.size()) > D_MAX_SEQ) {
        // Keep level token + most recent tail if ever exceeding max_seq
        std::vector<int> trimmed;
        trimmed.reserve(D_MAX_SEQ);
        trimmed.push_back(out[0]);
        trimmed.insert(trimmed.end(), out.end() - (D_MAX_SEQ - 1), out.end());
        return trimmed;
    }
    return out;
}

void DanTokenizer::writeTo(std::ostream& out) const {
    auto w32 = [&](int32_t v) { out.write(reinterpret_cast<const char*>(&v), 4); };
    w32(level_);
    w32(mySeat_);
    w32(passStreak_);
    w32(maxPlayer_);
    for (int i = 0; i < 4; ++i) w32(rest_[i]);
    for (int i = 0; i < 4; ++i) w32(finished_[i] ? 1 : 0);
    w32(static_cast<int32_t>(toks_.size()));
    for (int t : toks_) w32(t);
}

bool DanTokenizer::readFrom(std::istream& in) {
    auto r32 = [&](int32_t& v) -> bool {
        in.read(reinterpret_cast<char*>(&v), 4);
        return static_cast<bool>(in);
    };
    int32_t v = 0;
    if (!r32(v) || v < 0 || v > 12) return false;
    level_ = v;
    if (!r32(v) || v < 0 || v > 3) return false;
    mySeat_ = v;
    if (!r32(v) || v < 0 || v > 4) return false;
    passStreak_ = v;
    if (!r32(v) || v < -1 || v > 3) return false;
    maxPlayer_ = v;
    for (int i = 0; i < 4; ++i) { if (!r32(v) || v < 0 || v > 30) return false; rest_[i] = v; }
    for (int i = 0; i < 4; ++i) { if (!r32(v)) return false; finished_[i] = (v != 0); }
    int32_t n = 0;
    if (!r32(n) || n < 0 || n > 10000) return false;
    toks_.resize(n);
    for (int i = 0; i < n; ++i) { if (!r32(v) || v < 0 || v > 127) return false; toks_[i] = v; }
    return true;
}

// ---- Pure C++ Q8 Math Kernels ----

static inline float siluScalar(float x) {
    return x / (1.0f + std::exp(-x));
}

static void rmsNormVec(const float* in, const float* weight, float* out, int dim) {
    float ss = 0.0f;
    for (int i = 0; i < dim; ++i) ss += in[i] * in[i];
    float inv = 1.0f / std::sqrt(ss / static_cast<float>(dim) + 1e-6f);
    for (int i = 0; i < dim; ++i) out[i] = in[i] * inv * weight[i];
}

static void linearQ8Vec(const Q8Linear& layer, const float* x, float* y, bool applySilu = false) {
    const int rows = layer.rows;
    const int cols = layer.cols;
    const int8_t* w = layer.data.data();
    const float* sc = layer.scales.data();
    const float* b = layer.bias.empty() ? nullptr : layer.bias.data();

    for (int r = 0; r < rows; ++r) {
        const int8_t* wr = w + static_cast<size_t>(r) * cols;
        float acc0 = 0.0f, acc1 = 0.0f, acc2 = 0.0f, acc3 = 0.0f;
        int c = 0;
        for (; c + 3 < cols; c += 4) {
            acc0 += x[c]     * static_cast<float>(wr[c]);
            acc1 += x[c + 1] * static_cast<float>(wr[c + 1]);
            acc2 += x[c + 2] * static_cast<float>(wr[c + 2]);
            acc3 += x[c + 3] * static_cast<float>(wr[c + 3]);
        }
        float sum = (acc0 + acc1) + (acc2 + acc3);
        for (; c < cols; ++c) sum += x[c] * static_cast<float>(wr[c]);
        float val = sum * sc[r] + (b ? b[r] : 0.0f);
        y[r] = applySilu ? siluScalar(val) : val;
    }
}

// ---- Model Loader ----

static bool readFloatTensor(std::ifstream& f, std::vector<float>& dst) {
    uint8_t kind = 0;
    uint32_t d0 = 0, d1 = 0, pad = 0;
    f.read(reinterpret_cast<char*>(&kind), 1);
    f.read(reinterpret_cast<char*>(&d0), 4);
    f.read(reinterpret_cast<char*>(&d1), 4);
    f.read(reinterpret_cast<char*>(&pad), 4);
    if (!f || kind != 0) return false;
    size_t n = static_cast<size_t>(d0) * d1;
    dst.resize(n);
    f.read(reinterpret_cast<char*>(dst.data()), static_cast<std::streamsize>(n * sizeof(float)));
    return static_cast<bool>(f);
}

static bool readQ8Tensor(std::ifstream& f, Q8Linear& dst) {
    uint8_t kind = 0;
    uint32_t rows = 0, cols = 0, pad = 0;
    f.read(reinterpret_cast<char*>(&kind), 1);
    f.read(reinterpret_cast<char*>(&rows), 4);
    f.read(reinterpret_cast<char*>(&cols), 4);
    f.read(reinterpret_cast<char*>(&pad), 4);
    if (!f || kind != 1) return false;
    dst.rows = static_cast<int>(rows);
    dst.cols = static_cast<int>(cols);
    dst.scales.resize(rows);
    dst.data.resize(static_cast<size_t>(rows) * cols);
    f.read(reinterpret_cast<char*>(dst.scales.data()), static_cast<std::streamsize>(rows * sizeof(float)));
    f.read(reinterpret_cast<char*>(dst.data.data()), static_cast<std::streamsize>(dst.data.size()));
    return static_cast<bool>(f);
}

bool DanLMModel::load(const std::string& path) {
    loaded_ = false;
    std::ifstream f(path, std::ios::binary);
    if (!f) return false;

    char magic[4]{};
    uint32_t ver = 0, numTensors = 0;
    f.read(magic, 4);
    f.read(reinterpret_cast<char*>(&ver), 4);
    f.read(reinterpret_cast<char*>(&numTensors), 4);
    if (!f || std::memcmp(magic, "DLM1", 4) != 0 || ver != 1 || numTensors != 53) {
        return false;
    }

    if (!readFloatTensor(f, ropeCos_)) return false;
    if (!readFloatTensor(f, ropeSin_)) return false;
    if (!readFloatTensor(f, tokenEmb_)) return false;

    for (int i = 0; i < 3; ++i) {
        DanBlock& b = blocks_[i];
        if (!readFloatTensor(f, b.attnNorm)) return false;
        if (!readQ8Tensor(f, b.qProj)) return false;
        if (!readQ8Tensor(f, b.kProj)) return false;
        if (!readQ8Tensor(f, b.vProj)) return false;
        if (!readQ8Tensor(f, b.outProj)) return false;
        if (!readFloatTensor(f, b.qNorm)) return false;
        if (!readFloatTensor(f, b.kNorm)) return false;
        if (!readFloatTensor(f, b.ffnNorm)) return false;
        if (!readQ8Tensor(f, b.gateProj)) return false;
        if (!readQ8Tensor(f, b.upProj)) return false;
        if (!readQ8Tensor(f, b.downProj)) return false;
    }

    if (!readFloatTensor(f, finalNorm_)) return false;
    for (int i = 0; i < 4; ++i) {
        if (!readQ8Tensor(f, handMlp_[i])) return false;
        if (!readFloatTensor(f, handMlp_[i].bias)) return false;
    }
    for (int i = 0; i < 4; ++i) {
        if (!readQ8Tensor(f, qHead_[i])) return false;
        if (!readFloatTensor(f, qHead_[i].bias)) return false;
    }

    loaded_ = true;
    return true;
}

std::vector<float> DanLMModel::evaluateQ(
    const std::vector<int>& tokens,
    const std::vector<float>& featsFlat,
    int numCands) const {
    std::vector<float> qOut(numCands, 0.0f);
    if (!loaded_ || tokens.empty() || numCands <= 0) return qOut;

    const int T = std::min(static_cast<int>(tokens.size()), D_MAX_SEQ);
    constexpr int D = 128;
    constexpr int H = 3;
    constexpr int QK = 64;
    constexpr int VD = 128;
    constexpr int FFN = 384;

    // 1. Token embeddings: x[T, 128]
    std::vector<float> x(static_cast<size_t>(T) * D);
    for (int t = 0; t < T; ++t) {
        int id = std::clamp(tokens[t], 0, 90);
        std::memcpy(&x[t * D], &tokenEmb_[id * D], D * sizeof(float));
    }

    std::vector<float> xn(D);
    std::vector<float> qAll(static_cast<size_t>(T) * H * QK);
    std::vector<float> kAll(static_cast<size_t>(T) * H * QK);
    std::vector<float> vAll(static_cast<size_t>(T) * H * VD);
    std::vector<float> attScores(T);
    std::vector<float> attnOut(H * VD);
    std::vector<float> projOut(D);
    std::vector<float> gateBuf(FFN);
    std::vector<float> upBuf(FFN);

    // 2. 3 Causal Transformer blocks
    for (int b = 0; b < 3; ++b) {
        const DanBlock& blk = blocks_[b];

        // Project Q, K, V + per-head RMSNorm + half-split RoPE
        for (int t = 0; t < T; ++t) {
            rmsNormVec(&x[t * D], blk.attnNorm.data(), xn.data(), D);
            float* qt = &qAll[t * H * QK];
            float* kt = &kAll[t * H * QK];
            float* vt = &vAll[t * H * VD];
            linearQ8Vec(blk.qProj, xn.data(), qt);
            linearQ8Vec(blk.kProj, xn.data(), kt);
            linearQ8Vec(blk.vProj, xn.data(), vt);

            const float* cs = &ropeCos_[t * 32];
            const float* sn = &ropeSin_[t * 32];
            for (int h = 0; h < H; ++h) {
                float* qh = qt + h * QK;
                float* kh = kt + h * QK;
                rmsNormVec(qh, blk.qNorm.data(), qh, QK);
                rmsNormVec(kh, blk.kNorm.data(), kh, QK);
                for (int i = 0; i < 32; ++i) {
                    float q1 = qh[i], q2 = qh[i + 32];
                    qh[i]      = q1 * cs[i] - q2 * sn[i];
                    qh[i + 32] = q1 * sn[i] + q2 * cs[i];
                    float k1 = kh[i], k2 = kh[i + 32];
                    kh[i]      = k1 * cs[i] - k2 * sn[i];
                    kh[i + 32] = k1 * sn[i] + k2 * cs[i];
                }
            }
        }

        // Causal self-attention + residual + SwiGLU FFN
        // Note: on the final block (b == 2), we only need position T-1!
        int tStart = (b == 2) ? (T - 1) : 0;
        for (int t = tStart; t < T; ++t) {
            for (int h = 0; h < H; ++h) {
                const float* qh = &qAll[(t * H + h) * QK];
                float maxS = -1e30f;
                for (int s = 0; s <= t; ++s) {
                    const float* kh = &kAll[(s * H + h) * QK];
                    float dot = 0.0f;
                    for (int i = 0; i < QK; ++i) dot += qh[i] * kh[i];
                    float sc = dot * 0.125f; // 1 / sqrt(64)
                    attScores[s] = sc;
                    if (sc > maxS) maxS = sc;
                }
                float sumExp = 0.0f;
                for (int s = 0; s <= t; ++s) {
                    attScores[s] = std::exp(attScores[s] - maxS);
                    sumExp += attScores[s];
                }
                float invSum = 1.0f / sumExp;
                float* oh = &attnOut[h * VD];
                std::memset(oh, 0, VD * sizeof(float));
                for (int s = 0; s <= t; ++s) {
                    float w = attScores[s] * invSum;
                    const float* vh = &vAll[(s * H + h) * VD];
                    for (int i = 0; i < VD; ++i) oh[i] += w * vh[i];
                }
            }
            linearQ8Vec(blk.outProj, attnOut.data(), projOut.data());
            float* xt = &x[t * D];
            for (int i = 0; i < D; ++i) xt[i] += projOut[i];

            rmsNormVec(xt, blk.ffnNorm.data(), xn.data(), D);
            linearQ8Vec(blk.gateProj, xn.data(), gateBuf.data(), true);
            linearQ8Vec(blk.upProj, xn.data(), upBuf.data(), false);
            for (int i = 0; i < FFN; ++i) gateBuf[i] *= upBuf[i];
            linearQ8Vec(blk.downProj, gateBuf.data(), projOut.data());
            for (int i = 0; i < D; ++i) xt[i] += projOut[i];
        }
    }

    // 3. Final context embedding from last token
    std::array<float, D> ctx{};
    rmsNormVec(&x[(T - 1) * D], finalNorm_.data(), ctx.data(), D);

    // 4. Evaluate each candidate move through hand_mlp + q_head
    std::vector<float> h0(512), h1(512), h2(512), cat(256);
    std::vector<float> q0(1024), q1(1024), q2(1024);
    float qVal = 0.0f;

    std::memcpy(cat.data(), ctx.data(), D * sizeof(float));

    for (int a = 0; a < numCands; ++a) {
        const float* feat = &featsFlat[static_cast<size_t>(a) * 134];
        linearQ8Vec(handMlp_[0], feat, h0.data(), true);
        linearQ8Vec(handMlp_[1], h0.data(), h1.data(), true);
        linearQ8Vec(handMlp_[2], h1.data(), h2.data(), true);
        linearQ8Vec(handMlp_[3], h2.data(), cat.data() + D, false);

        linearQ8Vec(qHead_[0], cat.data(), q0.data(), true);
        linearQ8Vec(qHead_[1], q0.data(), q1.data(), true);
        linearQ8Vec(qHead_[2], q1.data(), q2.data(), true);
        linearQ8Vec(qHead_[3], q2.data(), &qVal, false);
        qOut[a] = qVal;
    }

    return qOut;
}

std::vector<float> DanLMModel::scoreCandidates(
    const DanTokenizer& tokenizer,
    const std::vector<Card>& hand,
    int levelRank,
    bool includePass,
    const std::vector<Combo>& cands) const {
    int total = static_cast<int>(cands.size()) + (includePass ? 1 : 0);
    if (!loaded_ || total == 0) return {};

    std::array<float, 54> hand54{};
    for (const Card& c : hand) hand54[cardToDan54(c)] += 1.0f;

    std::vector<float> feats(static_cast<size_t>(total) * 134, 0.0f);
    int rowIdx = 0;

    if (includePass) {
        float* row = &feats[0];
        std::memcpy(row, hand54.data(), 54 * sizeof(float));
        row[54 + 54 + 0] = 1.0f; // ptype = 0 (pass), rank suffix all zero
        rowIdx++;
    }

    for (const Combo& c : cands) {
        float* row = &feats[static_cast<size_t>(rowIdx) * 134];
        std::memcpy(row, hand54.data(), 54 * sizeof(float));
        for (const Card& card : c.cards) {
            row[54 + cardToDan54(card)] += 1.0f;
        }
        int pt = comboTypeToDanPtype(c.type);
        row[54 + 54 + pt] = 1.0f;
        if (pt != 0 && pt != 10) {
            int kr = comboToDanKeyRank(c, levelRank);
            if (kr >= 0 && kr < 15) row[54 + 65 + kr] = 1.0f;
        }
        rowIdx++;
    }

    auto toks = tokenizer.decisionTokens();
    return evaluateQ(toks, feats, total);
}

DanLMModel& globalDanLM() {
    static DanLMModel instance;
    return instance;
}

} // namespace gd
