#pragma once

#include <SDL.h>
#include <atomic>
#include <cstdint>
#include <vector>

namespace sgs {

enum class SfxId : uint8_t {
    Click = 0,
    CardSelect,
    CardPlay,
    Slash,
    Damage,
    Peach,
    Skill,
    Victory,
    Defeat
};

class AudioEngine {
public:
    AudioEngine() = default;
    ~AudioEngine();

    bool init();
    void shutdown();
    void playSfx(SfxId id);
    void setMuted(bool m);
    bool isMuted() const { return muted_.load(); }
    void toggleMute() { setMuted(!isMuted()); }

private:
#ifndef __DJGPP__
    struct Voice {
        const std::vector<float>* data = nullptr;
        size_t pos = 0;
        float gain = 0.8f;
    };
    static void audioCb(void* ud, Uint8* stream, int len);
    void buildBank();

    SDL_AudioDeviceID dev_ = 0;
    std::vector<std::vector<float>> bank_;
    std::vector<Voice> voices_;
#endif
    std::atomic<bool> muted_{false};
};

} // namespace sgs
