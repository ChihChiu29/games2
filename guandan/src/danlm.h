#pragma once

#include "cards.h"

#include <array>
#include <cstdint>
#include <string>
#include <vector>

namespace gd {

// Convert gd::Card (id 0..107, suit 0=S,1=H,2=C,3=D) -> DanLM 54-card index (0..53, suit 0=H,1=S,2=C,3=D, 52=SB, 53=HR)
int cardToDan54(const Card& c);

// Convert gd::ComboType -> DanLM play_type (0=pass,1=single,2=double,3=triple,4=fullhouse,5=tube,6=plate,7=straight,8=normalbomb,9=flushbomb,10=jokerbomb)
int comboTypeToDanPtype(ComboType t);

// Extract DanLM key_rank (natural rank 0..14; for sequences, the LAST rank of the sequence, e.g. A2345 -> 3 ('5'), TJQKA -> 12 ('A'))
int comboToDanKeyRank(const Combo& c, int levelRank);

struct Q8Linear {
    int rows = 0;
    int cols = 0;
    std::vector<float> scales; // [rows]
    std::vector<int8_t> data;  // [rows * cols]
    std::vector<float> bias;   // [rows] (empty if no bias)
};

struct DanBlock {
    std::vector<float> attnNorm; // [128]
    Q8Linear qProj;              // [192, 128]
    Q8Linear kProj;              // [192, 128]
    Q8Linear vProj;              // [384, 128]
    Q8Linear outProj;            // [128, 384]
    std::vector<float> qNorm;    // [64]
    std::vector<float> kNorm;    // [64]
    std::vector<float> ffnNorm;  // [128]
    Q8Linear gateProj;           // [384, 128]
    Q8Linear upProj;             // [384, 128]
    Q8Linear downProj;           // [128, 384]
};

class DanTokenizer {
public:
    void reset(int levelRank, int mySeat);
    void observePlay(int seat, const Combo& combo, const std::array<int, 4>& postRest);
    void observeTribute(const std::vector<std::array<int, 3>>& records, bool anti);
    std::vector<int> decisionTokens() const;

    void writeTo(std::ostream& out) const;
    bool readFrom(std::istream& in);

private:
    void emitPlay(int ptype, int keyRank, const std::vector<int>& cards54);

    int level_ = 0;
    int mySeat_ = 0;
    std::vector<int> toks_;
    int passStreak_ = 0;
    std::array<int, 4> rest_{ 27, 27, 27, 27 };
    int maxPlayer_ = -1;
    std::array<bool, 4> finished_{ false, false, false, false };
};

class DanLMModel {
public:
    bool load(const std::string& path);
    bool isLoaded() const { return loaded_; }

    // Evaluate Q-values for a batch of 134-dim [hand54 | action80] candidate rows given decision tokens.
    std::vector<float> evaluateQ(const std::vector<int>& tokens, const std::vector<float>& featsFlat, int numCands) const;

    // Convenience: build 134-dim feature rows for (optional pass + legal plays) and return Q-values.
    std::vector<float> scoreCandidates(
        const DanTokenizer& tokenizer,
        const std::vector<Card>& hand,
        int levelRank,
        bool includePass,
        const std::vector<Combo>& cands) const;

private:
    bool loaded_ = false;
    std::vector<float> ropeCos_;  // [1280 * 32]
    std::vector<float> ropeSin_;  // [1280 * 32]
    std::vector<float> tokenEmb_; // [91 * 128]
    DanBlock blocks_[3];
    std::vector<float> finalNorm_; // [128]
    Q8Linear handMlp_[4];          // 134->512->512->512->128
    Q8Linear qHead_[4];            // 256->1024->1024->1024->1
};

// Global shared DanLM model instance (loaded once at startup from assets/models/danlm_v1_q8.bin)
DanLMModel& globalDanLM();

} // namespace gd
