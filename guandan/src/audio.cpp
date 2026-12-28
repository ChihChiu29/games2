#include "audio.h"

#include <algorithm>
#include <cmath>
#include <cstring>

namespace gd {

static constexpr int SAMPLE_RATE = 44100;
static constexpr float PI = 3.14159265358979323846f;

// Fast deterministic LCG for warm analog noise / Karplus-Strong excitation
static inline float nextRandSigned(uint32_t& state) {
    state = state * 1664525u + 1013904223u;
    return static_cast<float>(static_cast<int32_t>(state)) / 2147483648.0f;
}

static inline float midiToFreq(int midi) {
    return 440.0f * std::pow(2.0f, (midi - 69) / 12.0f);
}

void AudioEngine::PluckVoice::trigger(float freqHz, float velocity, float pan, uint32_t& rngState, float damping) {
    if (freqHz < 35.0f) return;
    int period = std::clamp(static_cast<int>(std::round(SAMPLE_RATE / freqHz)), 16, static_cast<int>(MAX_RING));
    ringLen = static_cast<size_t>(period);
    // Warm nylon/gut-string excitation: low-pass filtered burst (no harsh metallic buzz)
    float prev = 0.0f;
    for (int i = 0; i < period; ++i) {
        float w = nextRandSigned(rngState);
        prev = 0.62f * prev + 0.38f * w;
        ring[static_cast<size_t>(i)] = prev * velocity;
    }
    idx = 0;
    env = 1.0f;
    damp = damping;
    panL = std::cos((pan * 0.5f + 0.5f) * (PI * 0.5f));
    panR = std::sin((pan * 0.5f + 0.5f) * (PI * 0.5f));
    active = true;
}

void AudioEngine::PluckVoice::step(float& outL, float& outR) {
    if (!active || ringLen == 0) return;
    size_t n = ringLen;
    size_t next = (idx + 1 == n) ? 0 : (idx + 1);
    float s = ring[idx];
    // Karplus-Strong warm averaging filter
    ring[idx] = 0.5f * (s + ring[next]) * damp;
    idx = next;
    env *= 0.99993f;
    if (env < 0.002f) {
        active = false;
        return;
    }
    outL += s * panL;
    outR += s * panR;
}

AudioEngine::AudioEngine() = default;
AudioEngine::~AudioEngine() { shutdown(); }

bool AudioEngine::init() {
    if (dev_ != 0) return true;
    buildSfxBank();

    SDL_AudioSpec want{}, have{};
    want.freq = SAMPLE_RATE;
    want.format = AUDIO_F32SYS;
    want.channels = 2;
    want.samples = 1024;
    want.callback = &AudioEngine::audioCallback;
    want.userdata = this;

    dev_ = SDL_OpenAudioDevice(nullptr, 0, &want, &have, 0);
    if (dev_ == 0) {
        return false;
    }
    stepSamplesLeft_ = SAMPLE_RATE / 4; // gentle 0.25s lead-in
    seqStep_ = 0;
    bgmFadeIn_ = 0.0f;
    SDL_PauseAudioDevice(dev_, 0);
    return true;
}

void AudioEngine::shutdown() {
    if (dev_ != 0) {
        SDL_LockAudioDevice(dev_);
        activeVoices_.clear();
        SDL_UnlockAudioDevice(dev_);
        SDL_CloseAudioDevice(dev_);
        dev_ = 0;
    }
}

void AudioEngine::setPaused(bool paused) {
    if (dev_ != 0) {
        SDL_PauseAudioDevice(dev_, paused ? 1 : 0);
    }
}

void AudioEngine::setMuted(bool muted) {
    muted_.store(muted);
    {
        std::lock_guard<std::mutex> lk(mutex_);
        activeVoices_.clear();
    }
    if (!muted && dev_ != 0) {
        SDL_LockAudioDevice(dev_);
        bgmFadeIn_ = 0.0f;
        SDL_UnlockAudioDevice(dev_);
    }
}

void AudioEngine::playSfx(SfxId id) {
    if (dev_ == 0 || muted_.load()) return;
    size_t idx = static_cast<size_t>(id);
    if (idx >= sfxBank_.size()) return;

    std::lock_guard<std::mutex> lk(mutex_);
    if (activeVoices_.size() >= 16) {
        activeVoices_.erase(activeVoices_.begin());
    }
    activeVoices_.push_back(ActiveVoice{ &sfxBank_[idx], 0, 0.85f });
}

void AudioEngine::buildSfxBank() {
    sfxBank_.assign(9, {});

    // 1. CardSelect: crisp light cardstock flick (~42ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.045f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::CardSelect)];
        v.resize(n);
        float hp = 0.0f, lp = 0.0f;
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            float env = std::exp(-t * 95.0f) * std::min(1.0f, t * 400.0f);
            float nse = nextRandSigned(rng_);
            lp = 0.55f * lp + 0.45f * nse;
            hp = lp - 0.82f * hp;
            float tap = std::sin(2.0f * PI * (680.0f + 420.0f * std::exp(-t * 80.0f)) * t) * std::exp(-t * 140.0f);
            v[i] = (hp * 0.42f + tap * 0.28f) * env;
        }
    }

    // 2. CardDeselect: softer lower-pitched card settle (~38ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.040f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::CardDeselect)];
        v.resize(n);
        float lp = 0.0f;
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            float env = std::exp(-t * 110.0f);
            lp = 0.72f * lp + 0.28f * nextRandSigned(rng_);
            float tap = std::sin(2.0f * PI * 420.0f * t) * std::exp(-t * 150.0f);
            v[i] = (lp * 0.30f + tap * 0.22f) * env;
        }
    }

    // 3. CardPlay: tactile card slap onto felt tabletop (~105ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.11f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::CardPlay)];
        v.resize(n);
        float lp = 0.0f;
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            // Quick paper swish + soft felt thud
            float swishEnv = std::exp(-t * 48.0f) * std::min(1.0f, t * 180.0f);
            lp = 0.60f * lp + 0.40f * nextRandSigned(rng_);
            float thudEnv = (t > 0.012f) ? std::exp(-(t - 0.012f) * 65.0f) : 0.0f;
            float thud = std::sin(2.0f * PI * (155.0f * std::exp(-t * 18.0f)) * t) * thudEnv;
            v[i] = lp * swishEnv * 0.48f + thud * 0.42f;
        }
    }

    // 4. Pass: warm hollow wooden knock on the table (~85ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.09f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::Pass)];
        v.resize(n);
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            float env = std::exp(-t * 55.0f);
            float w1 = std::sin(2.0f * PI * 240.0f * t);
            float w2 = std::sin(2.0f * PI * 515.0f * t) * 0.45f * std::exp(-t * 40.0f);
            v[i] = (w1 + w2) * env * 0.42f;
        }
    }

    // 5. ButtonClick: crisp wooden coin / wax-seal press (~45ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.05f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::ButtonClick)];
        v.resize(n);
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            float env = std::exp(-t * 115.0f);
            float body = std::sin(2.0f * PI * 520.0f * t) * 0.5f + std::sin(2.0f * PI * 1180.0f * t) * 0.25f;
            v[i] = body * env * 0.45f;
        }
    }

    // 6. Hint: warm wooden marimba two-note chime (~180ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.20f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::Hint)];
        v.resize(n);
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            float s1 = std::sin(2.0f * PI * 587.33f * t) * std::exp(-t * 24.0f); // D5
            float s2 = (t > 0.055f)
                ? std::sin(2.0f * PI * 880.0f * (t - 0.055f)) * std::exp(-(t - 0.055f) * 20.0f) // A5
                : 0.0f;
            v[i] = (s1 * 0.34f + s2 * 0.38f);
        }
    }

    // 7. Bomb: vintage bass-drum boom + warm brass/gong shimmer (~420ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.44f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::Bomb)];
        v.resize(n);
        float lp = 0.0f;
        for (int i = 0; i < n; ++i) {
            float t = static_cast<float>(i) / SAMPLE_RATE;
            float boomFreq = 125.0f * std::exp(-t * 12.0f) + 46.0f;
            float boom = std::sin(2.0f * PI * boomFreq * t) * std::exp(-t * 7.5f);
            lp = 0.78f * lp + 0.22f * nextRandSigned(rng_);
            float crack = lp * std::exp(-t * 22.0f) * 0.55f;
            float gong = (std::sin(2.0f * PI * 293.66f * t) + 0.5f * std::sin(2.0f * PI * 440.0f * t)
                        + 0.35f * std::sin(2.0f * PI * 660.0f * t)) * std::exp(-t * 6.5f) * 0.22f;
            v[i] = std::clamp((boom * 0.58f + crack + gong), -0.95f, 0.95f);
        }
    }

    // 8. RoundWin: warm ascending D-major acoustic chord arpeggio (~750ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.78f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::RoundWin)];
        v.resize(n, 0.0f);
        const float notes[4] = { 293.66f, 369.99f, 440.0f, 587.33f }; // D4 F#4 A4 D5
        for (int k = 0; k < 4; ++k) {
            int start = static_cast<int>(k * 0.095f * SAMPLE_RATE);
            for (int i = start; i < n; ++i) {
                float t = static_cast<float>(i - start) / SAMPLE_RATE;
                float env = std::exp(-t * 4.5f) * std::min(1.0f, t * 180.0f);
                float tone = std::sin(2.0f * PI * notes[k] * t) + 0.28f * std::sin(2.0f * PI * notes[k] * 2.0f * t);
                v[i] += tone * env * 0.22f;
            }
        }
    }

    // 9. RoundLose: gentle descending acoustic cadence (~600ms)
    {
        int n = static_cast<int>(SAMPLE_RATE * 0.62f);
        auto& v = sfxBank_[static_cast<size_t>(SfxId::RoundLose)];
        v.resize(n, 0.0f);
        const float notes[3] = { 329.63f, 293.66f, 220.0f }; // E4 D4 A3
        for (int k = 0; k < 3; ++k) {
            int start = static_cast<int>(k * 0.13f * SAMPLE_RATE);
            for (int i = start; i < n; ++i) {
                float t = static_cast<float>(i - start) / SAMPLE_RATE;
                float env = std::exp(-t * 5.2f) * std::min(1.0f, t * 140.0f);
                float tone = std::sin(2.0f * PI * notes[k] * t) + 0.20f * std::sin(2.0f * PI * notes[k] * 2.0f * t);
                v[i] += tone * env * 0.22f;
            }
        }
    }
}

void AudioEngine::audioCallback(void* userdata, Uint8* stream, int len) {
    auto* self = static_cast<AudioEngine*>(userdata);
    float* out = reinterpret_cast<float*>(stream);
    int numFrames = len / (2 * static_cast<int>(sizeof(float)));
    self->mix(out, numFrames);
}

void AudioEngine::mix(float* outStereo, int numFrames) {
    if (muted_.load()) {
        std::memset(outStereo, 0, static_cast<size_t>(numFrames) * 2 * sizeof(float));
        return;
    }

    // 8-bar cozy vintage acoustic folk/pentatonic tavern melody (64 eighth-note steps @ 82 BPM)
    // Scale: D major / B minor pentatonic (D, E, F#, A, B) — warm, nostalgic, relaxed!
    static constexpr int kStepSamples = static_cast<int>(SAMPLE_RATE * (60.0f / 82.0f) * 0.5f); // ~16134 samples
    static constexpr int8_t kMelody[64] = {
        // Bar 1 (D)             Bar 2 (Bm)
        62,  0, 66,  0, 69, 71, 69,  0,   71,  0, 69,  0, 66,  0, 62,  0,
        // Bar 3 (G)             Bar 4 (A)
        64,  0, 66, 69, 66,  0, 64,  0,   62,  0, 64,  0, 69,  0,  0,  0,
        // Bar 5 (D)             Bar 6 (Bm)
        74,  0, 71,  0, 69, 66, 69,  0,   71, 74, 71,  0, 69,  0, 66,  0,
        // Bar 7 (G)             Bar 8 (A -> D)
        64,  0, 69,  0, 66, 64, 62,  0,   64,  0, 66,  0, 62,  0,  0,  0
    };
    static constexpr int8_t kBass[64] = {
        // Gentle thumb-picked acoustic bass roots + 5ths
        50,  0,  0,  0, 57,  0,  0,  0,   47,  0,  0,  0, 54,  0,  0,  0,
        43,  0,  0,  0, 50,  0,  0,  0,   45,  0,  0,  0, 52,  0,  0,  0,
        50,  0,  0,  0, 57,  0,  0,  0,   47,  0,  0,  0, 54,  0,  0,  0,
        43,  0,  0,  0, 50,  0,  0,  0,   45,  0,  0,  0, 50,  0,  0,  0
    };

    std::lock_guard<std::mutex> lk(mutex_);

    for (int f = 0; f < numFrames; ++f) {
        if (--stepSamplesLeft_ <= 0) {
            stepSamplesLeft_ = kStepSamples;
            int step = seqStep_ & 63;
            seqStep_ = (seqStep_ + 1) & 63;

            int8_t mel = kMelody[step];
            if (mel > 0) {
                float vel = (step % 4 == 0) ? 0.14f : 0.105f;
                float pan = (step & 1) ? 0.18f : -0.18f;
                bgmMelody_[nextMelVoice_].trigger(midiToFreq(mel), vel, pan, rng_, 0.9955f);
                nextMelVoice_ = (nextMelVoice_ + 1) & 3;
            }
            int8_t bas = kBass[step];
            if (bas > 0) {
                bgmBass_[nextBassVoice_].trigger(midiToFreq(bas), 0.16f, -0.08f, rng_, 0.9968f);
                nextBassVoice_ = (nextBassVoice_ + 1) & 1;
            }
        }

        float bgmL = 0.0f, bgmR = 0.0f;
        for (auto& v : bgmMelody_) v.step(bgmL, bgmR);
        for (auto& v : bgmBass_)   v.step(bgmL, bgmR);

        if (bgmFadeIn_ < 1.0f) {
            bgmFadeIn_ = std::min(1.0f, bgmFadeIn_ + 1.0f / (SAMPLE_RATE * 1.5f));
        }

        float sfxMix = 0.0f;
        for (size_t i = 0; i < activeVoices_.size(); ) {
            auto& av = activeVoices_[i];
            if (av.pos < av.samples->size()) {
                sfxMix += (*av.samples)[av.pos++] * av.gain;
                ++i;
            } else {
                activeVoices_.erase(activeVoices_.begin() + static_cast<ptrdiff_t>(i));
            }
        }

        // Keep BGM warm & relaxed (~24% level) so tactile card/wood SFX shine cleanly on top
        float outL = bgmL * (0.28f * bgmFadeIn_) + sfxMix * 0.72f;
        float outR = bgmR * (0.28f * bgmFadeIn_) + sfxMix * 0.72f;

        // Soft analog limiter to prevent any digital clipping
        outStereo[f * 2 + 0] = std::tanh(outL);
        outStereo[f * 2 + 1] = std::tanh(outR);
    }
}

} // namespace gd
