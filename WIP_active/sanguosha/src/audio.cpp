#include "audio.h"
#include <cmath>
#include <cstring>

namespace sgs {

AudioEngine::~AudioEngine() {
    shutdown();
}

#ifdef __DJGPP__

bool AudioEngine::init() { return true; }

void AudioEngine::shutdown() {
    dosSpeakerStop();
}

void AudioEngine::setMuted(bool m) {
    muted_.store(m);
    if (m) dosSpeakerStop();
}

void AudioEngine::playSfx(SfxId id) {
    if (muted_.load()) return;
    switch (id) {
        case SfxId::Click: {
            static const uint16_t f[] = {920};
            static const uint16_t d[] = {18};
            dosSpeakerPlay(f, d, 1);
            break;
        }
        case SfxId::CardSelect: {
            static const uint16_t f[] = {740, 980};
            static const uint16_t d[] = {16, 20};
            dosSpeakerPlay(f, d, 2);
            break;
        }
        case SfxId::CardPlay: {
            static const uint16_t f[] = {520, 680};
            static const uint16_t d[] = {24, 28};
            dosSpeakerPlay(f, d, 2);
            break;
        }
        case SfxId::Slash: {
            static const uint16_t f[] = {680, 420, 240};
            static const uint16_t d[] = {20, 24, 32};
            dosSpeakerPlay(f, d, 3);
            break;
        }
        case SfxId::Damage: {
            static const uint16_t f[] = {220, 150};
            static const uint16_t d[] = {45, 60};
            dosSpeakerPlay(f, d, 2);
            break;
        }
        case SfxId::Peach: {
            static const uint16_t f[] = {523, 659, 784};
            static const uint16_t d[] = {35, 35, 55};
            dosSpeakerPlay(f, d, 3);
            break;
        }
        case SfxId::Skill: {
            static const uint16_t f[] = {440, 660, 880};
            static const uint16_t d[] = {30, 35, 60};
            dosSpeakerPlay(f, d, 3);
            break;
        }
        case SfxId::Victory: {
            static const uint16_t f[] = {523, 659, 784, 1047};
            static const uint16_t d[] = {65, 65, 65, 160};
            dosSpeakerPlay(f, d, 4);
            break;
        }
        case SfxId::Defeat: {
            static const uint16_t f[] = {440, 392, 330, 262};
            static const uint16_t d[] = {80, 80, 80, 180};
            dosSpeakerPlay(f, d, 4);
            break;
        }
    }
}

#else

void AudioEngine::buildBank() {
    const int sr = 44100;
    auto makeTone = [&](const std::vector<std::pair<float, float>>& notes) {
        std::vector<float> buf;
        for (auto [freq, dur] : notes) {
            int n = static_cast<int>(sr * dur);
            for (int i = 0; i < n; ++i) {
                float t = static_cast<float>(i) / sr;
                float env = 1.0f - static_cast<float>(i) / static_cast<float>(n);
                env *= env;
                float s = std::sin(2.0f * 3.14159265f * freq * t) * 0.35f * env;
                buf.push_back(s);
            }
        }
        return buf;
    };
    bank_.resize(9);
    bank_[static_cast<int>(SfxId::Click)]      = makeTone({{920.0f, 0.025f}});
    bank_[static_cast<int>(SfxId::CardSelect)] = makeTone({{720.0f, 0.02f}, {960.0f, 0.03f}});
    bank_[static_cast<int>(SfxId::CardPlay)]   = makeTone({{500.0f, 0.03f}, {660.0f, 0.04f}});
    bank_[static_cast<int>(SfxId::Slash)]      = makeTone({{640.0f, 0.03f}, {360.0f, 0.04f}, {200.0f, 0.05f}});
    bank_[static_cast<int>(SfxId::Damage)]     = makeTone({{200.0f, 0.06f}, {130.0f, 0.09f}});
    bank_[static_cast<int>(SfxId::Peach)]      = makeTone({{523.0f, 0.05f}, {659.0f, 0.05f}, {784.0f, 0.08f}});
    bank_[static_cast<int>(SfxId::Skill)]      = makeTone({{440.0f, 0.04f}, {660.0f, 0.05f}, {880.0f, 0.09f}});
    bank_[static_cast<int>(SfxId::Victory)]    = makeTone({{523.0f, 0.08f}, {659.0f, 0.08f}, {784.0f, 0.08f}, {1047.0f, 0.20f}});
    bank_[static_cast<int>(SfxId::Defeat)]     = makeTone({{440.0f, 0.10f}, {392.0f, 0.10f}, {330.0f, 0.10f}, {262.0f, 0.22f}});
}

void AudioEngine::audioCb(void* ud, Uint8* stream, int len) {
    auto* self = static_cast<AudioEngine*>(ud);
    float* out = reinterpret_cast<float*>(stream);
    int frames = len / (2 * static_cast<int>(sizeof(float)));
    std::memset(out, 0, static_cast<size_t>(len));
    if (self->muted_.load()) return;

    for (size_t i = 0; i < self->voices_.size(); ) {
        auto& v = self->voices_[i];
        int n = frames;
        for (int f = 0; f < n; ++f) {
            if (v.pos >= v.data->size()) break;
            float s = (*v.data)[v.pos++] * v.gain;
            out[f * 2] += s;
            out[f * 2 + 1] += s;
        }
        if (v.pos >= v.data->size()) {
            self->voices_.erase(self->voices_.begin() + static_cast<ptrdiff_t>(i));
        } else {
            ++i;
        }
    }
}

bool AudioEngine::init() {
    buildBank();
    SDL_AudioSpec want{}, have{};
    want.freq = 44100;
    want.format = AUDIO_F32SYS;
    want.channels = 2;
    want.samples = 1024;
    want.callback = audioCb;
    want.userdata = this;
    dev_ = SDL_OpenAudioDevice(nullptr, 0, &want, &have, 0);
    if (dev_ != 0) SDL_PauseAudioDevice(dev_, 0);
    return dev_ != 0;
}

void AudioEngine::shutdown() {
    if (dev_ != 0) {
        SDL_CloseAudioDevice(dev_);
        dev_ = 0;
    }
}

void AudioEngine::setMuted(bool m) {
    muted_.store(m);
}

void AudioEngine::playSfx(SfxId id) {
    if (muted_.load() || dev_ == 0) return;
    int idx = static_cast<int>(id);
    if (idx < 0 || idx >= static_cast<int>(bank_.size())) return;
    SDL_LockAudioDevice(dev_);
    if (voices_.size() < 8) {
        voices_.push_back(Voice{&bank_[idx], 0, 0.85f});
    }
    SDL_UnlockAudioDevice(dev_);
}

#endif

} // namespace sgs
