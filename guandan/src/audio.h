#pragma once

#include <SDL.h>
#include <array>
#include <atomic>
#include <cstdint>
#include <mutex>
#include <vector>

namespace gd {

enum class SfxId {
    CardSelect = 0,
    CardDeselect,
    CardPlay,
    Pass,
    ButtonClick,
    Hint,
    Bomb,
    RoundWin,
    RoundLose
};

class AudioEngine {
public:
    AudioEngine();
    ~AudioEngine();

    bool init();
    void shutdown();

    void playSfx(SfxId id);
    void setPaused(bool paused);
    void setMuted(bool muted);
    bool isMuted() const { return muted_.load(); }
    void toggleMute() { setMuted(!isMuted()); }

private:
    static void audioCallback(void* userdata, Uint8* stream, int len);
    void mix(float* outStereo, int numFrames);
    void buildSfxBank();

    struct ActiveVoice {
        const std::vector<float>* samples = nullptr; // mono 44100 Hz
        size_t pos = 0;
        float gain = 1.0f;
    };

    // Plucked-string Karplus-Strong voice for warm vintage acoustic BGM (zero heap alloc in callback)
    struct PluckVoice {
        static constexpr size_t MAX_RING = 2048;
        std::array<float, MAX_RING> ring{};
        size_t ringLen = 0;
        size_t idx = 0;
        float env = 0.0f;
        float damp = 0.994f;
        float panL = 0.5f;
        float panR = 0.5f;
        bool active = false;

        void trigger(float freqHz, float velocity, float pan, uint32_t& rngState, float damping = 0.9945f);
        void step(float& outL, float& outR);
    };

    SDL_AudioDeviceID dev_ = 0;
    std::atomic<bool> muted_{ false };
    std::mutex mutex_;
    uint32_t rng_ = 0x5A17C3D1u;

    std::vector<std::vector<float>> sfxBank_;
    std::vector<ActiveVoice> activeVoices_;

    // Cozy vintage acoustic tavern BGM state (8-bar pentatonic plucked-string loop @ 82 BPM)
    PluckVoice bgmMelody_[4];
    PluckVoice bgmBass_[2];
    int nextMelVoice_ = 0;
    int nextBassVoice_ = 0;
    int stepSamplesLeft_ = 0;
    int seqStep_ = 0;
    float bgmFadeIn_ = 0.0f;
};

} // namespace gd
