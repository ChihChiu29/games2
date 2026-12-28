/*
 * Lightweight OpenAL-over-SDL2-Audio compatibility library for Android.
 * Implements the OpenAL 1.1 subset used by T-Engine4's music.c (static +
 * streaming Ogg Vorbis PCM buffers, looping, gain, play/pause/stop, queue/unqueue).
 */

#include <AL/al.h>
#include <AL/alc.h>
#include <SDL.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#define MAX_AL_BUFFERS 512
#define MAX_AL_SOURCES 64
#define MAX_QUEUE_LEN  16
#define MIX_FREQ       44100

typedef struct {
    int used;
    int16_t *samples;   /* resampled to stereo 16-bit @ MIX_FREQ */
    int num_frames;     /* number of stereo frames */
} ALBuf;

typedef struct {
    int used;
    ALenum state;       /* AL_INITIAL, AL_PLAYING, AL_PAUSED, AL_STOPPED */
    int looping;
    float gain;
    float pitch;
    float pos[3];
    ALuint queue[MAX_QUEUE_LEN];
    int q_count;
    int q_processed;
    int cur_frame;
} ALSrc;

static ALBuf s_bufs[MAX_AL_BUFFERS];
static ALSrc s_srcs[MAX_AL_SOURCES];
static float s_listener_gain = 1.0f;
static SDL_AudioDeviceID s_dev = 0;
static int s_inited = 0;
static volatile int s_paused = 0;
static SDL_mutex *s_pause_mutex = NULL;
static SDL_cond  *s_pause_cond  = NULL;

int alcompat_is_paused(void)
{
    return s_paused ? 1 : 0;
}

void alcompat_signal_under_pause_lock(void (*set_fn)(void *), void *ctx)
{
    if (!s_pause_mutex || !s_pause_cond) {
        if (set_fn) set_fn(ctx);
        return;
    }
    SDL_LockMutex(s_pause_mutex);
    if (set_fn) set_fn(ctx);
    SDL_CondBroadcast(s_pause_cond);
    SDL_UnlockMutex(s_pause_mutex);
}

void alcompat_wait_if_paused_cb(int (*should_abort)(void *), void *ctx)
{
    if (!s_paused || !s_pause_mutex || !s_pause_cond) return;
    SDL_LockMutex(s_pause_mutex);
    while (s_paused && (!should_abort || !should_abort(ctx))) {
        SDL_CondWait(s_pause_cond, s_pause_mutex);
    }
    SDL_UnlockMutex(s_pause_mutex);
}

void alcompat_set_paused(int paused)
{
    int p = paused ? 1 : 0;
    if (s_pause_mutex) SDL_LockMutex(s_pause_mutex);
    s_paused = p;
    if (!p && s_pause_cond) SDL_CondBroadcast(s_pause_cond);
    if (s_pause_mutex) SDL_UnlockMutex(s_pause_mutex);
    /* Do NOT call SDL_PauseAudioDevice(s_dev, 1) on Android: SDL 2.0.7's
     * ANDROIDAUDIO_PauseDevices() skips locking mixer_lock if device->paused
     * is already 1, which causes SDL_RunAudio to busy-spin while backgrounded.
     * Letting ANDROIDAUDIO_PauseDevices() own device->paused parks SDL_RunAudio
     * on mixer_lock at 0% CPU; mix_callback() already outputs silence while
     * s_paused is set. */
}

static void mix_callback(void *userdata, Uint8 *stream, int len)
{
    (void)userdata;
    int frames = len / (2 * (int)sizeof(int16_t));
    memset(stream, 0, (size_t)len);
    if (s_paused) return;
    int16_t *out = (int16_t *)stream;

    for (int i = 1; i < MAX_AL_SOURCES; i++) {
        ALSrc *src = &s_srcs[i];
        if (!src->used || src->state != AL_PLAYING) continue;
        float g = src->gain * s_listener_gain;

        int out_pos = 0;
        while (out_pos < frames && src->state == AL_PLAYING) {
            if (src->q_processed >= src->q_count) {
                src->state = AL_STOPPED;
                break;
            }
            ALuint bid = src->queue[src->q_processed];
            if (bid == 0 || bid >= MAX_AL_BUFFERS || !s_bufs[bid].used || !s_bufs[bid].samples || s_bufs[bid].num_frames <= 0) {
                src->q_processed++;
                src->cur_frame = 0;
                continue;
            }
            ALBuf *buf = &s_bufs[bid];
            int avail = buf->num_frames - src->cur_frame;
            int need = frames - out_pos;
            int n = avail < need ? avail : need;

            if (g > 0.0001f) {
                const int16_t *in = buf->samples + src->cur_frame * 2;
                for (int f = 0; f < n; f++) {
                    int l = (int)out[(out_pos + f) * 2 + 0] + (int)((float)in[f * 2 + 0] * g);
                    int r = (int)out[(out_pos + f) * 2 + 1] + (int)((float)in[f * 2 + 1] * g);
                    if (l > 32767) l = 32767; else if (l < -32768) l = -32768;
                    if (r > 32767) r = 32767; else if (r < -32768) r = -32768;
                    out[(out_pos + f) * 2 + 0] = (int16_t)l;
                    out[(out_pos + f) * 2 + 1] = (int16_t)r;
                }
            }

            src->cur_frame += n;
            out_pos += n;
            if (src->cur_frame >= buf->num_frames) {
                src->cur_frame = 0;
                if (src->looping && src->q_count == 1) {
                    /* loop single static buffer */
                } else {
                    src->q_processed++;
                    if (src->q_processed >= src->q_count) {
                        if (src->looping) {
                            src->q_processed = 0;
                        } else {
                            src->state = AL_STOPPED;
                        }
                    }
                }
            }
        }
    }
}

ALCdevice *alcOpenDevice(const ALCchar *devicename)
{
    (void)devicename;
    if (!s_inited) {
        if (!s_pause_mutex) s_pause_mutex = SDL_CreateMutex();
        if (!s_pause_cond)  s_pause_cond  = SDL_CreateCond();
        if (SDL_WasInit(SDL_INIT_AUDIO) == 0) {
            SDL_InitSubSystem(SDL_INIT_AUDIO);
        }
        SDL_AudioSpec want, have;
        memset(&want, 0, sizeof(want));
        want.freq = MIX_FREQ;
        want.format = AUDIO_S16SYS;
        want.channels = 2;
        want.samples = 1024;
        want.callback = mix_callback;
        s_dev = SDL_OpenAudioDevice(NULL, 0, &want, &have, 0);
        if (s_dev != 0) {
            /* Always unpause at SDL level so ANDROIDAUDIO_PauseDevices/ResumeDevices
             * own device->paused; mix_callback() outputs silence while s_paused==1 and
             * SDLAudioManager parks SDL_RunAudio on sAudioLock while mAudioPaused==true. */
            SDL_PauseAudioDevice(s_dev, 0);
        }
        s_inited = 1;
    }
    return (ALCdevice *)0x1;
}

ALCboolean alcCloseDevice(ALCdevice *device)
{
    (void)device;
    if (s_dev != 0) {
        SDL_CloseAudioDevice(s_dev);
        s_dev = 0;
    }
    s_inited = 0;
    return ALC_TRUE;
}

ALCcontext *alcCreateContext(ALCdevice *device, const ALCint *attrlist)
{
    (void)device; (void)attrlist;
    return (ALCcontext *)0x1;
}

ALCboolean alcMakeContextCurrent(ALCcontext *context)
{
    (void)context;
    return ALC_TRUE;
}

void alcDestroyContext(ALCcontext *context)
{
    (void)context;
}

ALCboolean alcIsExtensionPresent(ALCdevice *device, const ALCchar *extname)
{
    (void)device; (void)extname;
    return ALC_FALSE;
}

const ALCchar *alcGetString(ALCdevice *device, ALCenum param)
{
    (void)device;
    if (param == ALC_DEFAULT_DEVICE_SPECIFIER || param == ALC_DEVICE_SPECIFIER || param == ALC_ALL_DEVICES_SPECIFIER)
        return "SDL2 Android Audio\0";
    return "";
}

ALenum alGetError(void) { return AL_NO_ERROR; }

const ALchar *alGetString(ALenum param)
{
    switch (param) {
    case AL_VENDOR: return "ALCompat-SDL2";
    case AL_VERSION: return "1.1";
    case AL_RENDERER: return "SDL2 Audio Mixer";
    case AL_EXTENSIONS: return "";
    default: return "";
    }
}

void alDistanceModel(ALenum distanceModel) { (void)distanceModel; }

void alListenerf(ALenum param, ALfloat value)
{
    if (param == AL_GAIN) s_listener_gain = value;
}

void alListener3f(ALenum param, ALfloat v1, ALfloat v2, ALfloat v3)
{
    (void)param; (void)v1; (void)v2; (void)v3;
}

void alListenerfv(ALenum param, const ALfloat *values)
{
    (void)param; (void)values;
}

void alGenBuffers(ALsizei n, ALuint *buffers)
{
    if (s_dev) SDL_LockAudioDevice(s_dev);
    for (ALsizei k = 0; k < n; k++) {
        buffers[k] = 0;
        for (int i = 1; i < MAX_AL_BUFFERS; i++) {
            if (!s_bufs[i].used) {
                memset(&s_bufs[i], 0, sizeof(ALBuf));
                s_bufs[i].used = 1;
                buffers[k] = (ALuint)i;
                break;
            }
        }
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alDeleteBuffers(ALsizei n, const ALuint *buffers)
{
    if (s_dev) SDL_LockAudioDevice(s_dev);
    for (ALsizei k = 0; k < n; k++) {
        ALuint id = buffers[k];
        if (id > 0 && id < MAX_AL_BUFFERS && s_bufs[id].used) {
            free(s_bufs[id].samples);
            memset(&s_bufs[id], 0, sizeof(ALBuf));
        }
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alBufferData(ALuint buffer, ALenum format, const ALvoid *data, ALsizei size, ALsizei freq)
{
    if (buffer == 0 || buffer >= MAX_AL_BUFFERS || !data || size <= 0 || freq <= 0) return;

    int src_ch = (format == AL_FORMAT_STEREO16 || format == AL_FORMAT_STEREO8) ? 2 : 1;
    int src_bits = (format == AL_FORMAT_STEREO8 || format == AL_FORMAT_MONO8) ? 8 : 16;
    int bytes_per_frame = src_ch * (src_bits / 8);
    int src_frames = size / bytes_per_frame;
    if (src_frames <= 0) return;

    int dst_frames = (int)(((int64_t)src_frames * MIX_FREQ + freq / 2) / freq);
    if (dst_frames <= 0) return;

    int16_t *pcm = (int16_t *)malloc((size_t)dst_frames * 2 * sizeof(int16_t));
    if (!pcm) return;

    const int16_t *s16 = (const int16_t *)data;
    const uint8_t *u8  = (const uint8_t *)data;

    for (int f = 0; f < dst_frames; f++) {
        int sf = (int)(((int64_t)f * freq) / MIX_FREQ);
        if (sf >= src_frames) sf = src_frames - 1;
        int16_t l, r;
        if (src_bits == 16) {
            if (src_ch == 2) { l = s16[sf * 2]; r = s16[sf * 2 + 1]; }
            else             { l = r = s16[sf]; }
        } else {
            if (src_ch == 2) { l = (int16_t)(((int)u8[sf * 2] - 128) << 8); r = (int16_t)(((int)u8[sf * 2 + 1] - 128) << 8); }
            else             { l = r = (int16_t)(((int)u8[sf] - 128) << 8); }
        }
        pcm[f * 2 + 0] = l;
        pcm[f * 2 + 1] = r;
    }

    if (s_dev) SDL_LockAudioDevice(s_dev);
    free(s_bufs[buffer].samples);
    s_bufs[buffer].samples = pcm;
    s_bufs[buffer].num_frames = dst_frames;
    s_bufs[buffer].used = 1;
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alGenSources(ALsizei n, ALuint *sources)
{
    if (s_dev) SDL_LockAudioDevice(s_dev);
    for (ALsizei k = 0; k < n; k++) {
        sources[k] = 0;
        for (int i = 1; i < MAX_AL_SOURCES; i++) {
            if (!s_srcs[i].used) {
                memset(&s_srcs[i], 0, sizeof(ALSrc));
                s_srcs[i].used = 1;
                s_srcs[i].state = AL_INITIAL;
                s_srcs[i].gain = 1.0f;
                s_srcs[i].pitch = 1.0f;
                sources[k] = (ALuint)i;
                break;
            }
        }
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alDeleteSources(ALsizei n, const ALuint *sources)
{
    if (s_dev) SDL_LockAudioDevice(s_dev);
    for (ALsizei k = 0; k < n; k++) {
        ALuint id = sources[k];
        if (id > 0 && id < MAX_AL_SOURCES) {
            memset(&s_srcs[id], 0, sizeof(ALSrc));
        }
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSourcef(ALuint source, ALenum param, ALfloat value)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    if (param == AL_GAIN) s_srcs[source].gain = value;
    else if (param == AL_PITCH) s_srcs[source].pitch = value;
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSource3f(ALuint source, ALenum param, ALfloat v1, ALfloat v2, ALfloat v3)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (param == AL_POSITION) {
        s_srcs[source].pos[0] = v1;
        s_srcs[source].pos[1] = v2;
        s_srcs[source].pos[2] = v3;
    }
}

void alSourcei(ALuint source, ALenum param, ALint value)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    if (param == AL_LOOPING) {
        s_srcs[source].looping = (value != 0);
    } else if (param == AL_BUFFER) {
        s_srcs[source].q_count = 0;
        s_srcs[source].q_processed = 0;
        s_srcs[source].cur_frame = 0;
        if (value > 0) {
            s_srcs[source].queue[0] = (ALuint)value;
            s_srcs[source].q_count = 1;
        }
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alGetSourcef(ALuint source, ALenum param, ALfloat *value)
{
    if (!value || source == 0 || source >= MAX_AL_SOURCES) return;
    if (param == AL_GAIN) *value = s_srcs[source].gain;
    else if (param == AL_PITCH) *value = s_srcs[source].pitch;
    else *value = 0.0f;
}

void alGetSource3f(ALuint source, ALenum param, ALfloat *v1, ALfloat *v2, ALfloat *v3)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (param == AL_POSITION) {
        if (v1) *v1 = s_srcs[source].pos[0];
        if (v2) *v2 = s_srcs[source].pos[1];
        if (v3) *v3 = s_srcs[source].pos[2];
    }
}

void alGetSourcei(ALuint source, ALenum param, ALint *value)
{
    if (!value || source == 0 || source >= MAX_AL_SOURCES) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    switch (param) {
    case AL_SOURCE_STATE:      *value = s_srcs[source].state; break;
    case AL_LOOPING:           *value = s_srcs[source].looping ? AL_TRUE : AL_FALSE; break;
    case AL_BUFFERS_QUEUED:    *value = s_srcs[source].q_count; break;
    case AL_BUFFERS_PROCESSED: *value = s_srcs[source].q_processed; break;
    case AL_BUFFER:            *value = s_srcs[source].q_count > 0 ? (ALint)s_srcs[source].queue[0] : 0; break;
    default:                   *value = 0; break;
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSourcePlay(ALuint source)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    if (s_srcs[source].state == AL_STOPPED || s_srcs[source].state == AL_INITIAL) {
        s_srcs[source].q_processed = 0;
        s_srcs[source].cur_frame = 0;
    }
    s_srcs[source].state = AL_PLAYING;
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSourceStop(ALuint source)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    s_srcs[source].state = AL_STOPPED;
    s_srcs[source].q_processed = s_srcs[source].q_count;
    s_srcs[source].cur_frame = 0;
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSourcePause(ALuint source)
{
    if (source == 0 || source >= MAX_AL_SOURCES) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    if (s_srcs[source].state == AL_PLAYING) s_srcs[source].state = AL_PAUSED;
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSourceQueueBuffers(ALuint source, ALsizei nb, const ALuint *buffers)
{
    if (source == 0 || source >= MAX_AL_SOURCES || !buffers || nb <= 0) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    ALSrc *src = &s_srcs[source];
    for (ALsizei i = 0; i < nb && src->q_count < MAX_QUEUE_LEN; i++) {
        src->queue[src->q_count++] = buffers[i];
    }
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}

void alSourceUnqueueBuffers(ALuint source, ALsizei nb, ALuint *buffers)
{
    if (source == 0 || source >= MAX_AL_SOURCES || nb <= 0) return;
    if (s_dev) SDL_LockAudioDevice(s_dev);
    ALSrc *src = &s_srcs[source];
    int n = nb < src->q_processed ? nb : src->q_processed;
    for (int i = 0; i < n; i++) {
        if (buffers) buffers[i] = src->queue[i];
    }
    int rem = src->q_count - n;
    if (rem > 0) memmove(&src->queue[0], &src->queue[n], (size_t)rem * sizeof(ALuint));
    src->q_count = rem;
    src->q_processed -= n;
    if (s_dev) SDL_UnlockAudioDevice(s_dev);
}
