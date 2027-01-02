#pragma once

// Minimal drop-in SDL2 shim for 32-bit DOS (DJGPP + VESA VBE 2.0 + INT 09h/33h + SB16 DMA)
// Implements the exact SDL2 subset used by Guandan.

#include <cmath>
#ifdef PI
#undef PI
#endif
#include <cstddef>
#include <cstdint>

#ifdef __DJGPP__
namespace std {
using ::round;
using ::lround;
}
#endif

typedef uint8_t  Uint8;
typedef uint16_t Uint16;
typedef uint32_t Uint32;
typedef uint64_t Uint64;
typedef int16_t  Sint16;
typedef int32_t  Sint32;
typedef int64_t  SDL_FingerID;
typedef int32_t  SDL_JoystickID;
typedef uint32_t SDL_AudioDeviceID;
typedef int32_t  SDL_Keycode;

typedef enum { SDL_FALSE = 0, SDL_TRUE = 1 } SDL_bool;

// Init flags
#define SDL_INIT_VIDEO          0x00000020u
#define SDL_INIT_AUDIO          0x00000010u
#define SDL_INIT_GAMECONTROLLER 0x00002000u

// Window flags & positions
#define SDL_WINDOW_SHOWN              0x00000004u
#define SDL_WINDOW_RESIZABLE          0x00000020u
#define SDL_WINDOW_FULLSCREEN_DESKTOP 0x00001001u
#define SDL_WINDOWPOS_CENTERED        0x2FFF0000

// Renderer flags
#define SDL_RENDERER_SOFTWARE      0x00000001u
#define SDL_RENDERER_ACCELERATED   0x00000002u
#define SDL_RENDERER_PRESENTVSYNC  0x00000004u

// Hints
#define SDL_HINT_RENDER_SCALE_QUALITY "SDL_RENDER_SCALE_QUALITY"

// Blend modes
typedef enum {
    SDL_BLENDMODE_NONE  = 0x00000000,
    SDL_BLENDMODE_BLEND = 0x00000001
} SDL_BlendMode;

// Texture access
typedef enum {
    SDL_TEXTUREACCESS_STATIC = 0
} SDL_TextureAccess;

// Pixel formats
#define SDL_PIXELFORMAT_ABGR8888 0x16762004u
#define SDL_PIXELFORMAT_ARGB8888 0x16362004u
#define SDL_PIXELFORMAT_RGB565   0x15151002u

// Audio format
#define AUDIO_F32SYS 0x8120u

// Mouse buttons & touch
#define SDL_BUTTON_LEFT   1
#define SDL_BUTTON_LMASK  (1u << (SDL_BUTTON_LEFT - 1))
#define SDL_TOUCH_MOUSEID ((Uint32)-1)

// Window events
#define SDL_WINDOWEVENT_LEAVE      11
#define SDL_WINDOWEVENT_FOCUS_LOST 13

// Event types
enum {
    SDL_QUIT = 0x100,
    SDL_APP_TERMINATING = 0x101,
    SDL_APP_WILLENTERBACKGROUND = 0x103,
    SDL_APP_DIDENTERFOREGROUND = 0x106,
    SDL_WINDOWEVENT = 0x200,
    SDL_KEYDOWN = 0x300,
    SDL_MOUSEMOTION = 0x400,
    SDL_MOUSEBUTTONDOWN = 0x401,
    SDL_MOUSEBUTTONUP = 0x402,
    SDL_CONTROLLERAXISMOTION = 0x650,
    SDL_CONTROLLERBUTTONDOWN = 0x651,
    SDL_CONTROLLERDEVICEADDED = 0x653,
    SDL_CONTROLLERDEVICEREMOVED = 0x654,
    SDL_FINGERDOWN = 0x700,
    SDL_FINGERUP = 0x701,
    SDL_FINGERMOTION = 0x702,
    SDL_RENDER_TARGETS_RESET = 0x2000,
    SDL_RENDER_DEVICE_RESET = 0x2001
};

// Keycodes
enum {
    SDLK_RETURN    = '\r',
    SDLK_ESCAPE    = 27,
    SDLK_BACKSPACE = '\b',
    SDLK_TAB       = '\t',
    SDLK_SPACE     = ' ',
    SDLK_c         = 'c',
    SDLK_h         = 'h',
    SDLK_m         = 'm',
    SDLK_RIGHT     = 0x4000004F,
    SDLK_LEFT      = 0x40000050,
    SDLK_DOWN      = 0x40000051,
    SDLK_UP        = 0x40000052,
    SDLK_AC_BACK   = 0x4000010E
};

// Game controller buttons & axes
enum {
    SDL_CONTROLLER_BUTTON_A = 0,
    SDL_CONTROLLER_BUTTON_B,
    SDL_CONTROLLER_BUTTON_X,
    SDL_CONTROLLER_BUTTON_Y,
    SDL_CONTROLLER_BUTTON_START,
    SDL_CONTROLLER_BUTTON_LEFTSHOULDER,
    SDL_CONTROLLER_BUTTON_RIGHTSHOULDER,
    SDL_CONTROLLER_BUTTON_DPAD_UP,
    SDL_CONTROLLER_BUTTON_DPAD_DOWN,
    SDL_CONTROLLER_BUTTON_DPAD_LEFT,
    SDL_CONTROLLER_BUTTON_DPAD_RIGHT
};

enum {
    SDL_CONTROLLER_AXIS_LEFTX = 0,
    SDL_CONTROLLER_AXIS_LEFTY = 1
};

// Basic geometry & color types
typedef struct SDL_Rect {
    int x, y, w, h;
} SDL_Rect;

typedef struct SDL_Color {
    Uint8 r, g, b, a;
} SDL_Color;

// Forward opaque handles
struct SDL_Window;
struct SDL_Renderer;
struct SDL_Texture;
struct SDL_GameController;
struct SDL_Joystick;

typedef struct SDL_Surface {
    int w;
    int h;
    int pitch;
    Uint32 format;
    void* pixels;
    int ownsPixels;
} SDL_Surface;

// Events
typedef struct SDL_WindowEvent {
    Uint32 type;
    Uint8 event;
} SDL_WindowEvent;

typedef struct SDL_Keysym {
    SDL_Keycode sym;
} SDL_Keysym;

typedef struct SDL_KeyboardEvent {
    Uint32 type;
    Uint8 repeat;
    SDL_Keysym keysym;
} SDL_KeyboardEvent;

typedef struct SDL_MouseMotionEvent {
    Uint32 type;
    Uint32 which;
    Uint32 state;
    Sint32 x;
    Sint32 y;
} SDL_MouseMotionEvent;

typedef struct SDL_MouseButtonEvent {
    Uint32 type;
    Uint32 which;
    Uint8 button;
    Sint32 x;
    Sint32 y;
} SDL_MouseButtonEvent;

typedef struct SDL_ControllerAxisEvent {
    Uint32 type;
    Uint8 axis;
    Sint16 value;
} SDL_ControllerAxisEvent;

typedef struct SDL_ControllerButtonEvent {
    Uint32 type;
    Uint8 button;
} SDL_ControllerButtonEvent;

typedef struct SDL_ControllerDeviceEvent {
    Uint32 type;
    Sint32 which;
} SDL_ControllerDeviceEvent;

typedef struct SDL_TouchFingerEvent {
    Uint32 type;
    SDL_FingerID fingerId;
    float x;
    float y;
} SDL_TouchFingerEvent;

typedef union SDL_Event {
    Uint32 type;
    SDL_WindowEvent window;
    SDL_KeyboardEvent key;
    SDL_MouseMotionEvent motion;
    SDL_MouseButtonEvent button;
    SDL_ControllerAxisEvent caxis;
    SDL_ControllerButtonEvent cbutton;
    SDL_ControllerDeviceEvent cdevice;
    SDL_TouchFingerEvent tfinger;
} SDL_Event;

// Audio
typedef void (*SDL_AudioCallback)(void* userdata, Uint8* stream, int len);

typedef struct SDL_AudioSpec {
    int freq;
    Uint16 format;
    Uint8 channels;
    Uint16 samples;
    SDL_AudioCallback callback;
    void* userdata;
} SDL_AudioSpec;

// Core lifecycle & hints
int SDL_Init(Uint32 flags);
void SDL_Quit(void);
const char* SDL_GetError(void);
SDL_bool SDL_SetHint(const char* name, const char* value);
char* SDL_GetBasePath(void);
char* SDL_GetPrefPath(const char* org, const char* app);
void SDL_free(void* mem);

// Timing
Uint64 SDL_GetPerformanceCounter(void);
Uint64 SDL_GetPerformanceFrequency(void);
void SDL_Delay(Uint32 ms);

// Window & renderer
SDL_Window* SDL_CreateWindow(const char* title, int x, int y, int w, int h, Uint32 flags);
void SDL_DestroyWindow(SDL_Window* window);
void SDL_GetWindowSize(SDL_Window* window, int* w, int* h);
void SDL_SetWindowIcon(SDL_Window* window, SDL_Surface* icon);

SDL_Renderer* SDL_CreateRenderer(SDL_Window* window, int index, Uint32 flags);
void SDL_DestroyRenderer(SDL_Renderer* renderer);
int SDL_GetRendererOutputSize(SDL_Renderer* renderer, int* w, int* h);
int SDL_SetRenderDrawBlendMode(SDL_Renderer* renderer, SDL_BlendMode blendMode);
int SDL_SetRenderDrawColor(SDL_Renderer* renderer, Uint8 r, Uint8 g, Uint8 b, Uint8 a);
int SDL_RenderSetViewport(SDL_Renderer* renderer, const SDL_Rect* rect);
int SDL_RenderSetScale(SDL_Renderer* renderer, float scaleX, float scaleY);
void SDL_RenderGetScale(SDL_Renderer* renderer, float* scaleX, float* scaleY);
int SDL_RenderClear(SDL_Renderer* renderer);
int SDL_RenderFillRect(SDL_Renderer* renderer, const SDL_Rect* rect);
int SDL_RenderDrawRect(SDL_Renderer* renderer, const SDL_Rect* rect);
int SDL_RenderDrawPoint(SDL_Renderer* renderer, int x, int y);
int SDL_RenderDrawLine(SDL_Renderer* renderer, int x1, int y1, int x2, int y2);
int SDL_RenderCopy(SDL_Renderer* renderer, SDL_Texture* texture, const SDL_Rect* srcrect, const SDL_Rect* dstrect);
void SDL_RenderPresent(SDL_Renderer* renderer);
int SDL_RenderReadPixels(SDL_Renderer* renderer, const SDL_Rect* rect, Uint32 format, void* pixels, int pitch);

// Surfaces & textures
SDL_Surface* SDL_CreateRGBSurfaceWithFormat(Uint32 flags, int width, int height, int depth, Uint32 format);
SDL_Surface* SDL_CreateRGBSurfaceWithFormatFrom(void* pixels, int width, int height, int depth, int pitch, Uint32 format);
void SDL_FreeSurface(SDL_Surface* surface);
int SDL_SaveBMP(SDL_Surface* surface, const char* file);

SDL_Texture* SDL_CreateTexture(SDL_Renderer* renderer, Uint32 format, int access, int w, int h);
SDL_Texture* SDL_CreateTextureFromSurface(SDL_Renderer* renderer, SDL_Surface* surface);
void SDL_DestroyTexture(SDL_Texture* texture);
int SDL_UpdateTexture(SDL_Texture* texture, const SDL_Rect* rect, const void* pixels, int pitch);
int SDL_QueryTexture(SDL_Texture* texture, Uint32* format, int* access, int* w, int* h);
int SDL_SetTextureBlendMode(SDL_Texture* texture, SDL_BlendMode blendMode);
int SDL_SetTextureColorMod(SDL_Texture* texture, Uint8 r, Uint8 g, Uint8 b);
int SDL_SetTextureAlphaMod(SDL_Texture* texture, Uint8 alpha);

// Events & controllers
int SDL_PollEvent(SDL_Event* event);
int SDL_NumJoysticks(void);
SDL_bool SDL_IsGameController(int joystick_index);
SDL_GameController* SDL_GameControllerOpen(int joystick_index);
void SDL_GameControllerClose(SDL_GameController* gamecontroller);
SDL_Joystick* SDL_GameControllerGetJoystick(SDL_GameController* gamecontroller);
SDL_JoystickID SDL_JoystickInstanceID(SDL_Joystick* joystick);

// Audio
SDL_AudioDeviceID SDL_OpenAudioDevice(const char* device, int iscapture, const SDL_AudioSpec* desired, SDL_AudioSpec* obtained, int allowed_changes);
void SDL_CloseAudioDevice(SDL_AudioDeviceID dev);
void SDL_PauseAudioDevice(SDL_AudioDeviceID dev, int pause_on);
void SDL_LockAudioDevice(SDL_AudioDeviceID dev);
void SDL_UnlockAudioDevice(SDL_AudioDeviceID dev);

// Lightweight non-blocking PC Speaker beeper (PIT channel 2, zero DMA/mixing overhead)
void dosSpeakerPlay(const uint16_t* freqsHz, const uint16_t* durationsMs, int count);
void dosSpeakerStop(void);
