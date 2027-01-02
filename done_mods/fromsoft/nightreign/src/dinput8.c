// Elden Ring Nightreign (PC, Windows x64) - Natural HP & FP Regen + 2x Runes + Drop Rate + 1/2 Night's Tide Timer
// Proxy DLL for dinput8.dll (forwards all 6 DirectInput8 exports to System32 or chained DLL).
// 100% data-only (zero .text patches, Arxan-safe). Requires offline / EAC-disabled launch.
//
// Verified nightreign.exe (v1.3.0.0) RVAs & Offsets:
//   WorldChrManImp ptr RVA        = 0x03C06D88 (sig @ 0x00C25A92: 48 89 05 EF 12 FE 02)
//     +0x174E8                    = PlayerIns*
//     PlayerIns + 0x1B8           = ModuleBag* -> +0x00 = CSChrDataModule* (vtable RVA 0x02C09AF8, +0x08 owner PlayerIns*)
//     DataModule                  = +0x140 hp, +0x144 maxHp, +0x14C baseMaxHp, +0x150 fp, +0x154 maxFp,
//                                   +0x168/+0x16C/+0x174 recoverableHp (rally) floats
//   SoloParamRepositoryImp RVA    = 0x03C20560 (sig @ 0x01B6B508: 48 89 05 51 50 0B 02)
//     253 tables (stride 0x48: +0x80 resCnt, +0x88 ParamResCap*[8], Cap+0x80 -> hdr, hdr+0x80 -> pdata)
//     Table 0x06 (NpcParam / NPC_PARAM_ST)             : +0x2C int32_t getSoul
//     Table 0x14 (ItemLotParam_enemy / ITEMLOT_PARAM_ST): +0x00 int32_t lotItemId[8], +0x20 uint32_t lotItemCategory[8],
//       +0x40 uint16_t lotItemBasePoint[8], +0x50 uint16_t cumulateLotPoint[8], +0x8A uint8_t lotItemNum[8], +0x92 uint16_t enableLuck
//     Table 0x92 (GameSystemCommonParam)               : +0x1B4 float playAreaTimeScale (default 96.0, engine clamp [1.0, 999.0])
//     Table 0xD6 (DefeatBossSoulParam)                 : +0x04 int32_t getSoul
//   PlayAreaManager ptr RVA       = 0x03C0AE38 (sig @ 0x005A488E: 48 8B 0D A3 65 66 03)
//     +0x118 float activeTimeScale, +0x11C float baseTimeScale (loaded from GameSystemCommonParam + 0x1B4 in init)

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <math.h>

#ifndef MOD_VERSION
#define MOD_VERSION "1.0"
#endif

#define RVA_WORLD_CHR_MAN     0x03C06D88ULL
#define RVA_SOLO_PARAM_REPO   0x03C20560ULL
#define RVA_PLAY_AREA_MAN     0x03C0AE38ULL
#define RVA_SIG_WCM           0x00C25A92ULL
#define RVA_SIG_SPR           0x01B6B508ULL
#define RVA_SIG_PAM           0x005A488EULL
#define RVA_VTABLE_DATA_MOD   0x02C09AF8ULL

#define OFF_WCM_PLAYER_INS    0x174E8ULL
#define OFF_PI_MODULE_BAG     0x001B8ULL
#define OFF_BAG_DATA_MODULE   0x00000ULL
#define OFF_DM_OWNER          0x00008ULL
#define OFF_DM_HP             0x00140ULL
#define OFF_DM_MAX_HP         0x00144ULL
#define OFF_DM_BASE_MAX_HP    0x0014CULL
#define OFF_DM_FP             0x00150ULL
#define OFF_DM_MAX_FP         0x00154ULL
#define OFF_DM_RALLY_HP       0x00168ULL
#define OFF_DM_RALLY_MAX      0x0016CULL
#define OFF_DM_RALLY_PEND     0x00174ULL

#define OFF_PAM_TIME_SCALE    0x00118ULL
#define OFF_PAM_BASE_SCALE    0x0011CULL

#define REPO_TABLE_STRIDE     0x48ULL
#define OFF_REPO_RES_CNT      0x0080ULL
#define OFF_REPO_RES_CAP      0x0088ULL
#define TABLE_IDX_NPC_PARAM   0x06U
#define TABLE_IDX_ITEMLOT_ENE 0x14U  // ItemLotParam_enemy only (leaves 0x15 ItemLotParam_map untouched)
#define TABLE_IDX_GAME_SYS    0x92U  // GameSystemCommonParam
#define TABLE_IDX_BOSS_SOUL   0xD6U  // DefeatBossSoulParam

#define OFF_NPC_GET_SOUL      0x002CULL
#define OFF_BOSS_GET_SOUL     0x0004ULL
#define OFF_GSC_TIME_SCALE    0x01B4ULL
#define OFF_ITEMLOT_IDS       0x0000ULL
#define OFF_ITEMLOT_CATS      0x0020ULL
#define OFF_ITEMLOT_BASEPTS   0x0040ULL
#define OFF_ITEMLOT_CUMPTS    0x0050ULL
#define OFF_ITEMLOT_NUMS      0x008AULL
#define OFF_ITEMLOT_LUCK_BITS 0x0092ULL

#define MAX_SAFE_RUNES        50000000.0
#define MIN_TIME_SCALE        1.0f
#define MAX_TIME_SCALE        999.0f
#define PAUSED_TIME_SCALE     0.0001f
#define POLL_MS               50
#define PARAM_CHECK_TICKS     7   // ~350ms

typedef HRESULT (WINAPI *PFN_DirectInput8Create)(
    HINSTANCE hinst, DWORD dwVersion, REFIID riidltf, LPVOID *ppvOut, void *punkOuter);
typedef HRESULT (WINAPI *PFN_DllGetClassObject)(REFCLSID rclsid, REFIID riid, LPVOID *ppv);
typedef HRESULT (WINAPI *PFN_DllRegisterServer)(void);
typedef HRESULT (WINAPI *PFN_DllUnregisterServer)(void);
typedef const void * (WINAPI *PFN_GetdfDIJoystick)(void);

static HMODULE g_self_module = NULL;
static INIT_ONCE g_cfg_once = INIT_ONCE_STATIC_INIT;
static INIT_ONCE g_dinput_once = INIT_ONCE_STATIC_INIT;
static HMODULE g_real_dinput8 = NULL;
static PFN_DirectInput8Create  g_pDirectInput8Create = NULL;
static PFN_DllGetClassObject   g_pDllGetClassObject = NULL;
static PFN_DllRegisterServer   g_pDllRegisterServer = NULL;
static PFN_DllUnregisterServer g_pDllUnregisterServer = NULL;
static PFN_GetdfDIJoystick     g_pGetdfDIJoystick = NULL;

static CRITICAL_SECTION g_log_cs;
static int g_log_cs_init = 0;
static volatile LONG g_running = 1;
static HANDLE g_worker_thread = NULL;

static char g_dir[MAX_PATH] = {0};
static char g_ini_path[MAX_PATH] = {0};
static char g_log_path[MAX_PATH] = {0};

static int    g_regen_master_enabled = 1;
static int    g_hp_regen_enabled = 1;
static double g_hp_regen_pct_per_sec = 2.0;
static int    g_fp_regen_enabled = 1;
static double g_fp_regen_pct_per_sec = 2.0;
static double g_rune_multiplier = 2.0;
static double g_drop_rate_multiplier = 2.0;
static double g_rain_speed_multiplier = 0.5;
static int    g_timer_start_paused = 1;
static int    g_timer_paused = 1;
static int    g_sound_enabled = 1;
static char   g_chain_dll[MAX_PATH] = {0};
static int    g_logged_ingame = 0;

static float  g_orig_time_scale = 0.0f;
static float  g_target_time_scale = 0.0f;

typedef struct {
    uintptr_t pdata;
    uintptr_t probe_addr;
    uint32_t  expected_u32;
} PatchedCapSlot;

static PatchedCapSlot g_patched_npc[8] = {{0}};
static PatchedCapSlot g_patched_boss[8] = {{0}};
static PatchedCapSlot g_patched_lot[8] = {{0}};
static PatchedCapSlot g_patched_gsc[8] = {{0}};

static void log_msg(const char *fmt, ...) {
    if (!g_log_path[0]) return;
    if (g_log_cs_init) EnterCriticalSection(&g_log_cs);
    FILE *f = fopen(g_log_path, "a");
    if (f) {
        SYSTEMTIME st;
        GetLocalTime(&st);
        fprintf(f, "[%02u:%02u:%02u] ", st.wHour, st.wMinute, st.wSecond);
        va_list ap;
        va_start(ap, fmt);
        vfprintf(f, fmt, ap);
        va_end(ap);
        fprintf(f, "\n");
        fclose(f);
    }
    if (g_log_cs_init) LeaveCriticalSection(&g_log_cs);
}

static int check_region_access(uintptr_t addr, size_t size, int require_write) {
    if (size == 0) return 1;
    if (addr < 0x10000ULL || addr > 0x00007FFFFFFFFFFFULL) return 0;
    uintptr_t end = addr + size;
    if (end < addr || end > 0x00007FFFFFFFFFFFULL) return 0;

    uintptr_t cur = addr;
    while (cur < end) {
        MEMORY_BASIC_INFORMATION mbi;
        if (VirtualQuery((LPCVOID)cur, &mbi, sizeof(mbi)) != sizeof(mbi)) return 0;
        if (mbi.State != MEM_COMMIT) return 0;
        if (mbi.Protect & (PAGE_GUARD | PAGE_NOCACHE)) return 0;
        DWORD p = mbi.Protect & 0xFF;
        if (require_write) {
            if (!(p == PAGE_READWRITE || p == PAGE_WRITECOPY ||
                  p == PAGE_EXECUTE_READWRITE || p == PAGE_EXECUTE_WRITECOPY)) {
                return 0;
            }
        } else {
            if (!(p == PAGE_READONLY || p == PAGE_READWRITE || p == PAGE_WRITECOPY ||
                  p == PAGE_EXECUTE_READ || p == PAGE_EXECUTE_READWRITE || p == PAGE_EXECUTE_WRITECOPY)) {
                return 0;
            }
        }
        uintptr_t reg_end = (uintptr_t)mbi.BaseAddress + mbi.RegionSize;
        if (reg_end <= cur) return 0;
        cur = reg_end;
    }
    return 1;
}

static int is_readable(uintptr_t addr, size_t size) { return check_region_access(addr, size, 0); }
static int is_writable(uintptr_t addr, size_t size) { return check_region_access(addr, size, 1); }

static int read_ptr(uintptr_t addr, uintptr_t *out) {
    if (!is_readable(addr, sizeof(uintptr_t))) return 0;
    *out = *(volatile uintptr_t *)addr;
    return 1;
}

static int read_u8(uintptr_t addr, uint8_t *out) {
    if (!is_readable(addr, sizeof(uint8_t))) return 0;
    *out = *(volatile uint8_t *)addr;
    return 1;
}

static int read_u16(uintptr_t addr, uint16_t *out) {
    if (!is_readable(addr, sizeof(uint16_t))) return 0;
    *out = *(volatile uint16_t *)addr;
    return 1;
}

static int read_u32(uintptr_t addr, uint32_t *out) {
    if (!is_readable(addr, sizeof(uint32_t))) return 0;
    *out = *(volatile uint32_t *)addr;
    return 1;
}

static int read_i32(uintptr_t addr, int32_t *out) {
    if (!is_readable(addr, sizeof(int32_t))) return 0;
    *out = *(volatile int32_t *)addr;
    return 1;
}

static int read_f32(uintptr_t addr, float *out) {
    uint32_t raw = 0;
    if (!read_u32(addr, &raw)) return 0;
    memcpy(out, &raw, 4);
    return 1;
}

static int read_u64(uintptr_t addr, uint64_t *out) {
    if (!is_readable(addr, sizeof(uint64_t))) return 0;
    *out = *(volatile uint64_t *)addr;
    return 1;
}

static int write_param_bytes(uintptr_t addr, const void *src, size_t sz) {
    if (sz == 0 || addr < 0x10000ULL || addr > 0x00007FFFFFFFFFFFULL) return 0;
    uintptr_t end = addr + sz;
    if (end < addr || end > 0x00007FFFFFFFFFFFULL) return 0;

    if (is_writable(addr, sz)) {
        if (sz == 2 && (addr & 1ULL) == 0) {
            uint16_t v; memcpy(&v, src, 2);
            *(volatile uint16_t *)addr = v;
        } else if (sz == 4 && (addr & 3ULL) == 0) {
            uint32_t v; memcpy(&v, src, 4);
            *(volatile uint32_t *)addr = v;
        } else {
            memcpy((void *)addr, src, sz);
        }
        return 1;
    }

    // Fallback strictly for committed MEM_PRIVATE read-only heap pages (never MEM_IMAGE .rdata/.text or guard pages)
    MEMORY_BASIC_INFORMATION mbi0, mbi1;
    if (VirtualQuery((LPCVOID)addr, &mbi0, sizeof(mbi0)) != sizeof(mbi0)) return 0;
    if (VirtualQuery((LPCVOID)(end - 1), &mbi1, sizeof(mbi1)) != sizeof(mbi1)) return 0;
    if (mbi0.State != MEM_COMMIT || mbi1.State != MEM_COMMIT) return 0;
    if (mbi0.Type != MEM_PRIVATE || mbi1.Type != MEM_PRIVATE) return 0;
    if ((mbi0.Protect & (PAGE_GUARD | PAGE_NOCACHE)) || (mbi1.Protect & (PAGE_GUARD | PAGE_NOCACHE))) return 0;
    DWORD p0 = mbi0.Protect & 0xFF, p1 = mbi1.Protect & 0xFF;
    if ((p0 != PAGE_READONLY && p0 != PAGE_READWRITE && p0 != PAGE_WRITECOPY) ||
        (p1 != PAGE_READONLY && p1 != PAGE_READWRITE && p1 != PAGE_WRITECOPY)) {
        return 0;
    }
    uintptr_t pg0 = addr & ~0xFFFULL;
    uintptr_t pg1 = (end - 1) & ~0xFFFULL;
    DWORD old0 = 0, old1 = 0, dummy = 0;
    if (!VirtualProtect((LPVOID)pg0, 0x1000, PAGE_READWRITE, &old0)) return 0;
    if (pg1 != pg0 && !VirtualProtect((LPVOID)pg1, 0x1000, PAGE_READWRITE, &old1)) {
        VirtualProtect((LPVOID)pg0, 0x1000, old0, &dummy);
        return 0;
    }
    memcpy((void *)addr, src, sz);
    if (pg1 != pg0) VirtualProtect((LPVOID)pg1, 0x1000, old1, &dummy);
    VirtualProtect((LPVOID)pg0, 0x1000, old0, &dummy);
    return 1;
}

static int write_param_u16(uintptr_t addr, uint16_t val) {
    return write_param_bytes(addr, &val, sizeof(val));
}

static int write_param_i32(uintptr_t addr, int32_t val) {
    return write_param_bytes(addr, &val, sizeof(val));
}

static int write_param_f32(uintptr_t addr, float val) {
    uint32_t raw = 0;
    memcpy(&raw, &val, 4);
    return write_param_bytes(addr, &raw, sizeof(raw));
}

static int parse_bool_ini(const char *sec, const char *key, int def_val) {
    char buf[64] = {0};
    GetPrivateProfileStringA(sec, key, "", buf, sizeof(buf), g_ini_path);
    char *p = buf;
    while (*p && isspace((unsigned char)*p)) p++;
    if (*p == '\0') return def_val;
    if (_stricmp(p, "1") == 0 || _stricmp(p, "true") == 0 || _stricmp(p, "yes") == 0 || _stricmp(p, "on") == 0) return 1;
    if (_stricmp(p, "0") == 0 || _stricmp(p, "false") == 0 || _stricmp(p, "no") == 0 || _stricmp(p, "off") == 0) return 0;
    char *end = NULL;
    long v = strtol(p, &end, 10);
    if (end == p) return def_val;
    return v != 0;
}

static double parse_double_ini(const char *sec, const char *key, double def_val, double min_v, double max_v) {
    char buf[128] = {0};
    GetPrivateProfileStringA(sec, key, "", buf, sizeof(buf), g_ini_path);
    char *p = buf;
    while (*p && isspace((unsigned char)*p)) p++;
    if (*p == '\0') return def_val;
    char *end = NULL;
    double v = strtod(p, &end);
    while (end && *end && isspace((unsigned char)*end)) end++;
    if (end == p || (end && *end != '\0') || !isfinite(v)) return def_val;
    if (v < min_v) v = min_v;
    if (v > max_v) v = max_v;
    return v;
}

static BOOL CALLBACK init_config_cb(PINIT_ONCE once, PVOID param, PVOID *ctx) {
    (void)once; (void)param; (void)ctx;
    char path[MAX_PATH] = {0};
    DWORD len = GetModuleFileNameA(g_self_module, path, MAX_PATH);
    if (len > 0 && len < MAX_PATH) {
        char *slash = strrchr(path, '\\');
        if (slash) *(slash + 1) = '\0';
        else strcpy(path, ".\\");
    } else {
        strcpy(path, ".\\");
    }
    if (strlen(path) + 24 >= MAX_PATH) {
        strcpy(g_dir, ".\\");
    } else {
        snprintf(g_dir, sizeof(g_dir), "%s", path);
    }
    snprintf(g_ini_path, sizeof(g_ini_path), "%snightreign_mod.ini", g_dir);
    snprintf(g_log_path, sizeof(g_log_path), "%snightreign_mod.log", g_dir);

    g_hp_regen_enabled      = parse_bool_ini("Regen", "hp_regen_enabled", 1);
    g_hp_regen_pct_per_sec  = parse_double_ini("Regen", "hp_regen_percent_per_sec", 2.0, 0.0, 50.0);
    g_fp_regen_enabled      = parse_bool_ini("Regen", "fp_regen_enabled", 1);
    g_fp_regen_pct_per_sec  = parse_double_ini("Regen", "fp_regen_percent_per_sec", 2.0, 0.0, 50.0);
    g_rune_multiplier       = parse_double_ini("Drops", "rune_multiplier", 2.0, 0.1, 100.0);
    g_drop_rate_multiplier  = parse_double_ini("Drops", "drop_rate_multiplier", 2.0, 0.1, 20.0);
    g_rain_speed_multiplier = parse_double_ini("NightTide", "rain_speed_multiplier", 0.5, 0.05, 10.0);
    g_timer_start_paused    = parse_bool_ini("NightTide", "timer_start_paused", 1);
    g_timer_paused          = g_timer_start_paused;
    g_sound_enabled         = parse_bool_ini("General", "sound_enabled", 1);
    GetPrivateProfileStringA("General", "chain_dinput8_dll", "", g_chain_dll, sizeof(g_chain_dll), g_ini_path);
    return TRUE;
}

static void ensure_config_loaded(void) {
    InitOnceExecuteOnce(&g_cfg_once, init_config_cb, NULL, NULL);
}

static BOOL CALLBACK init_real_dinput8_cb(PINIT_ONCE once, PVOID param, PVOID *ctx) {
    (void)once; (void)param; (void)ctx;
    ensure_config_loaded();

    if (g_chain_dll[0] != '\0') {
        char chain_path[MAX_PATH];
        const char *p = g_chain_dll;
        int is_abs = (strchr(p, ':') != NULL) || (p[0] == '\\' && p[1] == '\\');
        if (is_abs) {
            snprintf(chain_path, sizeof(chain_path), "%s", p);
        } else {
            while (*p == '\\' || *p == '/') p++;
            if (strlen(g_dir) + strlen(p) < MAX_PATH) {
                snprintf(chain_path, sizeof(chain_path), "%s%s", g_dir, p);
            } else {
                snprintf(chain_path, sizeof(chain_path), "%s", p);
            }
        }
        HMODULE mod = LoadLibraryA(chain_path);
        if (mod == g_self_module) {
            FreeLibrary(mod);
            log_msg("WARNING: chain_dinput8_dll '%s' points to self; falling back to System32", chain_path);
        } else if (mod) {
            g_real_dinput8 = mod;
            log_msg("Chained dinput8 DLL: %s", chain_path);
        } else {
            log_msg("WARNING: Failed to load chain_dinput8_dll '%s', falling back to System32", chain_path);
        }
    }

    if (!g_real_dinput8) {
        char sysdir[MAX_PATH];
        UINT n = GetSystemDirectoryA(sysdir, MAX_PATH);
        if (n > 0 && n < MAX_PATH - 16) {
            char full[MAX_PATH];
            snprintf(full, sizeof(full), "%s\\dinput8.dll", sysdir);
            g_real_dinput8 = LoadLibraryA(full);
        }
    }

    if (g_real_dinput8) {
        g_pDirectInput8Create  = (PFN_DirectInput8Create)GetProcAddress(g_real_dinput8, "DirectInput8Create");
        g_pDllGetClassObject   = (PFN_DllGetClassObject)GetProcAddress(g_real_dinput8, "DllGetClassObject");
        g_pDllRegisterServer   = (PFN_DllRegisterServer)GetProcAddress(g_real_dinput8, "DllRegisterServer");
        g_pDllUnregisterServer = (PFN_DllUnregisterServer)GetProcAddress(g_real_dinput8, "DllUnregisterServer");
        g_pGetdfDIJoystick     = (PFN_GetdfDIJoystick)GetProcAddress(g_real_dinput8, "GetdfDIJoystick");
    }
    return TRUE;
}

static void ensure_real_dinput8(void) {
    InitOnceExecuteOnce(&g_dinput_once, init_real_dinput8_cb, NULL, NULL);
}

__declspec(dllexport) HRESULT WINAPI DirectInput8Create(
    HINSTANCE hinst, DWORD dwVersion, REFIID riidltf, LPVOID *ppvOut, void *punkOuter)
{
    ensure_real_dinput8();
    return g_pDirectInput8Create ? g_pDirectInput8Create(hinst, dwVersion, riidltf, ppvOut, punkOuter) : E_FAIL;
}

// Always return S_FALSE so CoFreeUnusedLibraries never unloads this proxy while worker_main is alive
__declspec(dllexport) HRESULT WINAPI DllCanUnloadNow(void) {
    return S_FALSE;
}

__declspec(dllexport) HRESULT WINAPI DllGetClassObject(REFCLSID rclsid, REFIID riid, LPVOID *ppv) {
    ensure_real_dinput8();
    return g_pDllGetClassObject ? g_pDllGetClassObject(rclsid, riid, ppv) : CLASS_E_CLASSNOTAVAILABLE;
}

__declspec(dllexport) HRESULT WINAPI DllRegisterServer(void) {
    ensure_real_dinput8();
    return g_pDllRegisterServer ? g_pDllRegisterServer() : E_FAIL;
}

__declspec(dllexport) HRESULT WINAPI DllUnregisterServer(void) {
    ensure_real_dinput8();
    return g_pDllUnregisterServer ? g_pDllUnregisterServer() : E_FAIL;
}

__declspec(dllexport) const void * WINAPI GetdfDIJoystick(void) {
    ensure_real_dinput8();
    return g_pGetdfDIJoystick ? g_pGetdfDIJoystick() : NULL;
}

static int verify_nr(uintptr_t base) {
    static const uint8_t sig_wcm[7] = {0x48, 0x89, 0x05, 0xEF, 0x12, 0xFE, 0x02};
    static const uint8_t sig_spr[7] = {0x48, 0x89, 0x05, 0x51, 0x50, 0x0B, 0x02};
    static const uint8_t sig_pam[7] = {0x48, 0x8B, 0x0D, 0xA3, 0x65, 0x66, 0x03};
    if (!is_readable(base + RVA_SIG_WCM, 7) ||
        !is_readable(base + RVA_SIG_SPR, 7) ||
        !is_readable(base + RVA_SIG_PAM, 7)) {
        return 0;
    }
    return memcmp((const void *)(base + RVA_SIG_WCM), sig_wcm, 7) == 0 &&
           memcmp((const void *)(base + RVA_SIG_SPR), sig_spr, 7) == 0 &&
           memcmp((const void *)(base + RVA_SIG_PAM), sig_pam, 7) == 0;
}

static void read_cstr_safe(uintptr_t addr, char *out, size_t max_len) {
    size_t i = 0;
    for (; i + 1 < max_len; ++i) {
        uint8_t ch = 0;
        if (!read_u8(addr + i, &ch) || ch == 0) break;
        out[i] = (char)ch;
    }
    out[i] = '\0';
}

static void read_param_type(uintptr_t pdata, uint8_t fmt2d, char out[64]) {
    out[0] = '\0';
    uint8_t ver = fmt2d & 0x7F;
    if (ver <= 4) {
        read_cstr_safe(pdata + 0x0CULL, out, 33);
    } else if (ver == 5) {
        if (fmt2d & 0x80) {
            uint64_t off64 = 0;
            if (read_u64(pdata + 0x10ULL, &off64) && off64 > 0 && off64 < 0x20000000ULL) {
                read_cstr_safe(pdata + (uintptr_t)off64, out, 64);
            }
        } else {
            read_cstr_safe(pdata + 0x0CULL, out, 33);
        }
    }
}

static int str_contains_ci(const char *haystack, const char *needle) {
    if (!haystack || !needle || !needle[0]) return 0;
    size_t nlen = strlen(needle);
    for (const char *p = haystack; *p; ++p) {
        size_t i = 0;
        while (i < nlen && p[i] && tolower((unsigned char)p[i]) == tolower((unsigned char)needle[i])) {
            ++i;
        }
        if (i == nlen) return 1;
    }
    return 0;
}

static int get_param_row_ptr(uintptr_t pdata, uint32_t idx, uint8_t fmt2d, uint8_t fmt2e, uintptr_t *out_row) {
    uint8_t ver = fmt2d & 0x7F;
    uint64_t data_off = 0;
    if (ver == 2) {
        uint32_t off32 = 0;
        if (!read_u32(pdata + 0x34ULL + (uintptr_t)idx * 0x0CULL, &off32)) return 0;
        data_off = off32;
    } else if (ver == 3) {
        uint32_t off32 = 0;
        if (!read_u32(pdata + 0x44ULL + (uintptr_t)idx * 0x0CULL, &off32)) return 0;
        data_off = off32;
    } else if (ver == 4 || ver == 5) {
        if ((ver == 4 || (fmt2d & 0x80)) && (fmt2e & 0x02)) {
            if (!read_u64(pdata + 0x48ULL + (uintptr_t)idx * 0x18ULL, &data_off)) return 0;
        } else {
            uint32_t off32 = 0;
            if (!read_u32(pdata + 0x44ULL + (uintptr_t)idx * 0x0CULL, &off32)) return 0;
            data_off = off32;
        }
    } else {
        return 0;
    }
    if (data_off < 0x30ULL || data_off > 0x20000000ULL) return 0;
    *out_row = pdata + (uintptr_t)data_off;
    return 1;
}

static int is_pdata_patched(const PatchedCapSlot slots[8], uintptr_t pdata, int is_u16) {
    for (int i = 0; i < 8; ++i) {
        if (slots[i].pdata != pdata) continue;
        if (slots[i].probe_addr == 0) return 1;
        if (is_u16) {
            uint16_t cur = 0;
            return read_u16(slots[i].probe_addr, &cur) && (uint32_t)cur == slots[i].expected_u32;
        } else {
            uint32_t cur = 0;
            return read_u32(slots[i].probe_addr, &cur) && cur == slots[i].expected_u32;
        }
    }
    return 0;
}

static void record_pdata_patched(PatchedCapSlot slots[8], const uintptr_t active_pdatas[8], uint32_t active_cnt,
                                 uintptr_t pdata, uintptr_t probe_addr, uint32_t expected_u32)
{
    int target = -1;
    for (int i = 0; i < 8; ++i) {
        if (slots[i].pdata == pdata) { target = i; break; }
    }
    if (target < 0) {
        for (int i = 0; i < 8; ++i) {
            int still_active = 0;
            for (uint32_t a = 0; a < active_cnt; ++a) {
                if (slots[i].pdata != 0 && slots[i].pdata == active_pdatas[a]) { still_active = 1; break; }
            }
            if (!still_active) { target = i; break; }
        }
    }
    if (target < 0) target = 0;
    slots[target].pdata = pdata;
    slots[target].probe_addr = probe_addr;
    slots[target].expected_u32 = expected_u32;
}

static int row_already_seen(uintptr_t row, uintptr_t *seen, uint32_t *n_seen, uintptr_t *max_row) {
    if (row > *max_row) {
        *max_row = row;
        seen[(*n_seen)++] = row;
        return 0;
    }
    for (uint32_t k = *n_seen; k > 0; --k) {
        if (seen[k - 1] == row) return 1;
    }
    seen[(*n_seen)++] = row;
    return 0;
}

static uint32_t collect_table_pdatas(uintptr_t repo, uint32_t table_idx, uintptr_t active[8]) {
    uint32_t res_cnt = 0;
    uintptr_t slot = repo + (uintptr_t)table_idx * REPO_TABLE_STRIDE;
    if (!read_u32(slot + OFF_REPO_RES_CNT, &res_cnt) || res_cnt == 0) return 0;
    if (res_cnt > 8) res_cnt = 8;
    for (uint32_t r = 0; r < res_cnt; ++r) {
        active[r] = 0;
        uintptr_t cap = 0, hdr = 0;
        if (read_ptr(slot + OFF_REPO_RES_CAP + (uintptr_t)r * 8ULL, &cap) && cap &&
            read_ptr(cap + 0x80ULL, &hdr) && hdr) {
            read_ptr(hdr + 0x80ULL, &active[r]);
        }
    }
    return res_cnt;
}

// Sync live PlayAreaManager instance: apply rain_speed_multiplier to baseTimeScale (+0x11C)
// and enforce paused (PAUSED_TIME_SCALE) or running (target_ts) on activeTimeScale (+0x118).
static void sync_play_area_timer(uintptr_t base) {
    uintptr_t pam = 0;
    if (!read_ptr(base + RVA_PLAY_AREA_MAN, &pam) || !pam) return;
    if (!is_writable(pam + OFF_PAM_TIME_SCALE, 8)) return;

    uint32_t base_raw = 0, cur_raw = 0;
    if (!read_u32(pam + OFF_PAM_BASE_SCALE, &base_raw) || !read_u32(pam + OFF_PAM_TIME_SCALE, &cur_raw)) return;
    float base_ts = 0.0f, cur_ts = 0.0f;
    memcpy(&base_ts, &base_raw, 4);
    memcpy(&cur_ts, &cur_raw, 4);
    if (!isfinite(base_ts) || !isfinite(cur_ts)) return;

    int want_scale = fabs(g_rain_speed_multiplier - 1.0) > 0.001;
    if (want_scale && g_orig_time_scale > 0.0f && g_target_time_scale > 0.0f &&
        fabsf(base_ts - g_orig_time_scale) <= 0.05f) {
        uint32_t tgt_base_raw = 0;
        memcpy(&tgt_base_raw, &g_target_time_scale, 4);
        if (InterlockedCompareExchange((volatile LONG *)(pam + OFF_PAM_BASE_SCALE), (LONG)tgt_base_raw, (LONG)base_raw) == (LONG)base_raw) {
            log_msg("Synced live PlayAreaManager baseTimeScale: %.2f -> %.2f (%.2fx)",
                    (double)base_ts, (double)g_target_time_scale, g_rain_speed_multiplier);
            base_ts = g_target_time_scale;
        }
    }

    float run_ts = (g_target_time_scale > 0.0f) ? g_target_time_scale : base_ts;
    if (run_ts < MIN_TIME_SCALE || run_ts > MAX_TIME_SCALE) return;

    float desired_ts = g_timer_paused ? PAUSED_TIME_SCALE : run_ts;
    if (fabsf(cur_ts - desired_ts) <= 0.00001f) return;

    uint32_t desired_raw = 0;
    memcpy(&desired_raw, &desired_ts, 4);
    if (InterlockedCompareExchange((volatile LONG *)(pam + OFF_PAM_TIME_SCALE), (LONG)desired_raw, (LONG)cur_raw) == (LONG)cur_raw) {
        log_msg("PlayAreaManager activeTimeScale: %.4f -> %.4f (%s)",
                (double)cur_ts, (double)desired_ts, g_timer_paused ? "PAUSED" : "RUNNING");
    }
}

static void try_patch_params(uintptr_t base) {
    int want_rune = fabs(g_rune_multiplier - 1.0) > 0.001;
    int want_drop = fabs(g_drop_rate_multiplier - 1.0) > 0.001;
    int want_rain = fabs(g_rain_speed_multiplier - 1.0) > 0.001;
    if (!want_rune && !want_drop && !want_rain) return;

    uintptr_t repo = 0;
    if (!read_ptr(base + RVA_SOLO_PARAM_REPO, &repo) || !repo) return;

    if (want_rune) {
        // 1. NpcParam (table 0x06): regular enemy Runes
        uintptr_t active[8] = {0};
        uint32_t res_cnt = collect_table_pdatas(repo, TABLE_IDX_NPC_PARAM, active);
        for (uint32_t r = 0; r < res_cnt; ++r) {
            uintptr_t pdata = active[r];
            if (!pdata || is_pdata_patched(g_patched_npc, pdata, 0)) continue;
            if (!is_readable(pdata, 0x40)) continue;

            uint16_t row_cnt = 0;
            uint8_t fmt2d = 0, fmt2e = 0;
            if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
            if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;

            char ptype[64];
            read_param_type(pdata, fmt2d, ptype);
            if (strcmp(ptype, "NPC_PARAM_ST") != 0) {
                static int warned_npc_ptype = 0;
                if (!warned_npc_ptype) {
                    warned_npc_ptype = 1;
                    log_msg("WARN: NpcParam (table=0x%02X, cap=%u, fmt=0x%02X/0x%02X) unexpected paramType='%s'",
                            TABLE_IDX_NPC_PARAM, r, fmt2d, fmt2e, ptype);
                }
                continue;
            }

            uintptr_t *seen = (uintptr_t *)HeapAlloc(GetProcessHeap(), 0, (size_t)row_cnt * sizeof(uintptr_t));
            if (!seen) continue;
            uint32_t n_seen = 0, candidates = 0, scaled = 0;
            uintptr_t max_row = 0, probe_addr = 0;

            for (uint32_t i = 0; i < row_cnt; ++i) {
                uintptr_t row = 0;
                int32_t runes = 0;
                if (!get_param_row_ptr(pdata, i, fmt2d, fmt2e, &row)) continue;
                if (row_already_seen(row, seen, &n_seen, &max_row)) continue;
                if (!read_i32(row + OFF_NPC_GET_SOUL, &runes) || runes <= 0) continue;
                candidates++;
                double nr = (double)runes * g_rune_multiplier;
                if (nr > MAX_SAFE_RUNES) nr = MAX_SAFE_RUNES;
                int32_t new_runes = (int32_t)llround(nr);
                if (new_runes < 1) new_runes = 1;
                if (write_param_i32(row + OFF_NPC_GET_SOUL, new_runes)) {
                    if (probe_addr == 0 && new_runes != runes) probe_addr = row + OFF_NPC_GET_SOUL;
                    scaled++;
                }
            }
            HeapFree(GetProcessHeap(), 0, seen);

            if (scaled > 0 || candidates == 0) {
                uint32_t probe_val = 0;
                if (probe_addr != 0 && !read_u32(probe_addr, &probe_val)) probe_addr = 0;
                record_pdata_patched(g_patched_npc, active, res_cnt, pdata, probe_addr, probe_val);
                log_msg("Patched NpcParam (table=0x%02X, cap=%u, rows=%u, fmt=0x%02X/0x%02X): scaled %u/%u unique rows by %.2fx",
                        TABLE_IDX_NPC_PARAM, r, row_cnt, fmt2d, fmt2e, scaled, candidates, g_rune_multiplier);
            }
        }

        // 2. DefeatBossSoulParam (table 0xD6): Nightreign boss defeat Runes (+0x04 int32_t)
        res_cnt = collect_table_pdatas(repo, TABLE_IDX_BOSS_SOUL, active);
        for (uint32_t r = 0; r < res_cnt; ++r) {
            uintptr_t pdata = active[r];
            if (!pdata || is_pdata_patched(g_patched_boss, pdata, 0)) continue;
            if (!is_readable(pdata, 0x40)) continue;

            uint16_t row_cnt = 0;
            uint8_t fmt2d = 0, fmt2e = 0;
            if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
            if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;

            char ptype[64];
            read_param_type(pdata, fmt2d, ptype);
            if (!str_contains_ci(ptype, "BOSS") || (!str_contains_ci(ptype, "SOUL") && !str_contains_ci(ptype, "RUNE"))) {
                static int warned_boss_ptype = 0;
                if (!warned_boss_ptype) {
                    warned_boss_ptype = 1;
                    log_msg("WARN: DefeatBossSoulParam (table=0x%02X, cap=%u, fmt=0x%02X/0x%02X) unexpected paramType='%s'",
                            TABLE_IDX_BOSS_SOUL, r, fmt2d, fmt2e, ptype);
                }
                continue;
            }

            uintptr_t *seen = (uintptr_t *)HeapAlloc(GetProcessHeap(), 0, (size_t)row_cnt * sizeof(uintptr_t));
            if (!seen) continue;
            uint32_t n_seen = 0, candidates = 0, scaled = 0;
            uintptr_t max_row = 0, probe_addr = 0;

            for (uint32_t i = 0; i < row_cnt; ++i) {
                uintptr_t row = 0;
                int32_t runes = 0;
                if (!get_param_row_ptr(pdata, i, fmt2d, fmt2e, &row)) continue;
                if (row_already_seen(row, seen, &n_seen, &max_row)) continue;
                if (!read_i32(row + OFF_BOSS_GET_SOUL, &runes) || runes <= 0) continue;
                candidates++;
                double nr = (double)runes * g_rune_multiplier;
                if (nr > MAX_SAFE_RUNES) nr = MAX_SAFE_RUNES;
                int32_t new_runes = (int32_t)llround(nr);
                if (new_runes < 1) new_runes = 1;
                if (write_param_i32(row + OFF_BOSS_GET_SOUL, new_runes)) {
                    if (probe_addr == 0 && new_runes != runes) probe_addr = row + OFF_BOSS_GET_SOUL;
                    scaled++;
                }
            }
            HeapFree(GetProcessHeap(), 0, seen);

            if (scaled > 0 || candidates == 0) {
                uint32_t probe_val = 0;
                if (probe_addr != 0 && !read_u32(probe_addr, &probe_val)) probe_addr = 0;
                record_pdata_patched(g_patched_boss, active, res_cnt, pdata, probe_addr, probe_val);
                log_msg("Patched DefeatBossSoulParam (%s, table=0x%02X, cap=%u, rows=%u): scaled %u/%u unique rows by %.2fx",
                        ptype, TABLE_IDX_BOSS_SOUL, r, row_cnt, scaled, candidates, g_rune_multiplier);
            }
        }
    }

    if (want_drop) {
        uintptr_t active[8] = {0};
        uint32_t res_cnt = collect_table_pdatas(repo, TABLE_IDX_ITEMLOT_ENE, active);
        for (uint32_t r = 0; r < res_cnt; ++r) {
            uintptr_t pdata = active[r];
            if (!pdata || is_pdata_patched(g_patched_lot, pdata, 1)) continue;
            if (!is_readable(pdata, 0x40)) continue;

            uint16_t row_cnt = 0;
            uint8_t fmt2d = 0, fmt2e = 0;
            if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
            if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;

            char ptype[64];
            read_param_type(pdata, fmt2d, ptype);
            if (strcmp(ptype, "ITEMLOT_PARAM_ST") != 0) {
                static int warned_lot_ptype = 0;
                if (!warned_lot_ptype) {
                    warned_lot_ptype = 1;
                    log_msg("WARN: ItemLotParam_enemy (table=0x%02X, cap=%u, fmt=0x%02X/0x%02X) unexpected paramType='%s'",
                            TABLE_IDX_ITEMLOT_ENE, r, fmt2d, fmt2e, ptype);
                }
                continue;
            }

            uintptr_t *seen = (uintptr_t *)HeapAlloc(GetProcessHeap(), 0, (size_t)row_cnt * sizeof(uintptr_t));
            if (!seen) continue;
            uint32_t n_seen = 0, candidates = 0, scaled_slots = 0;
            uintptr_t max_row = 0, probe_addr = 0;

            for (uint32_t i = 0; i < row_cnt; ++i) {
                uintptr_t row = 0;
                uint16_t luck_bits = 0;
                if (!get_param_row_ptr(pdata, i, fmt2d, fmt2e, &row)) continue;
                if (row_already_seen(row, seen, &n_seen, &max_row)) continue;
                if (!read_u16(row + OFF_ITEMLOT_LUCK_BITS, &luck_bits) || (luck_bits & 0xFF) == 0) continue;
                for (int s = 0; s < 8; ++s) {
                    if (!(luck_bits & (1u << s))) continue;
                    int32_t item_id = 0;
                    uint32_t cat = 0;
                    uint8_t num = 0;
                    uint16_t base_pt = 0, cum_pt = 0;
                    if (!read_i32(row + OFF_ITEMLOT_IDS + (uintptr_t)s * 4ULL, &item_id) || item_id <= 0) continue;
                    if (!read_u32(row + OFF_ITEMLOT_CATS + (uintptr_t)s * 4ULL, &cat) || cat == 0 || cat > 6) continue;
                    if (!read_u8(row + OFF_ITEMLOT_NUMS + (uintptr_t)s, &num) || num == 0) continue;
                    if (!read_u16(row + OFF_ITEMLOT_BASEPTS + (uintptr_t)s * 2ULL, &base_pt)) continue;
                    if (!read_u16(row + OFF_ITEMLOT_CUMPTS + (uintptr_t)s * 2ULL, &cum_pt)) continue;
                    if (base_pt == 0 && cum_pt == 0) continue;

                    candidates++;
                    int slot_wrote = 0;
                    if (base_pt > 0) {
                        double np = (double)base_pt * g_drop_rate_multiplier;
                        if (np > 65535.0) np = 65535.0;
                        uint16_t new_pt = (uint16_t)llround(np);
                        if (new_pt < 1) new_pt = 1;
                        if (write_param_u16(row + OFF_ITEMLOT_BASEPTS + (uintptr_t)s * 2ULL, new_pt)) {
                            if (probe_addr == 0 && new_pt != base_pt) probe_addr = row + OFF_ITEMLOT_BASEPTS + (uintptr_t)s * 2ULL;
                            slot_wrote = 1;
                        }
                    }
                    if (cum_pt > 0) {
                        double nc = (double)cum_pt * g_drop_rate_multiplier;
                        if (nc > 65535.0) nc = 65535.0;
                        uint16_t new_cum = (uint16_t)llround(nc);
                        if (new_cum < 1) new_cum = 1;
                        if (write_param_u16(row + OFF_ITEMLOT_CUMPTS + (uintptr_t)s * 2ULL, new_cum)) {
                            if (probe_addr == 0 && new_cum != cum_pt) probe_addr = row + OFF_ITEMLOT_CUMPTS + (uintptr_t)s * 2ULL;
                            slot_wrote = 1;
                        }
                    }
                    if (slot_wrote) scaled_slots++;
                }
            }
            HeapFree(GetProcessHeap(), 0, seen);

            if (scaled_slots > 0 || candidates == 0) {
                uint16_t probe_val = 0;
                if (probe_addr != 0 && !read_u16(probe_addr, &probe_val)) probe_addr = 0;
                record_pdata_patched(g_patched_lot, active, res_cnt, pdata, probe_addr, (uint32_t)probe_val);
                log_msg("Patched ItemLotParam_enemy (table=0x%02X, cap=%u, rows=%u, fmt=0x%02X/0x%02X): scaled %u/%u unique slots by %.2fx",
                        TABLE_IDX_ITEMLOT_ENE, r, row_cnt, fmt2d, fmt2e, scaled_slots, candidates, g_drop_rate_multiplier);
            }
        }
    }

    if (want_rain) {
        // GameSystemCommonParam (table 0x92): +0x1B4 float playAreaTimeScale (default ~96.0, engine clamp [1.0, 999.0])
        uintptr_t active[8] = {0};
        uint32_t res_cnt = collect_table_pdatas(repo, TABLE_IDX_GAME_SYS, active);
        for (uint32_t r = 0; r < res_cnt; ++r) {
            uintptr_t pdata = active[r];
            if (!pdata || is_pdata_patched(g_patched_gsc, pdata, 0)) continue;
            if (!is_readable(pdata, 0x40)) continue;

            uint16_t row_cnt = 0;
            uint8_t fmt2d = 0, fmt2e = 0;
            if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
            if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;

            char ptype[64];
            read_param_type(pdata, fmt2d, ptype);
            if (!str_contains_ci(ptype, "GAME_SYSTEM_COMMON") && !str_contains_ci(ptype, "GameSystemCommon")) {
                static int warned_gsc_ptype = 0;
                if (!warned_gsc_ptype) {
                    warned_gsc_ptype = 1;
                    log_msg("WARN: GameSystemCommonParam (table=0x%02X, cap=%u, fmt=0x%02X/0x%02X) unexpected paramType='%s'",
                            TABLE_IDX_GAME_SYS, r, fmt2d, fmt2e, ptype);
                }
                continue;
            }

            uintptr_t *seen = (uintptr_t *)HeapAlloc(GetProcessHeap(), 0, (size_t)row_cnt * sizeof(uintptr_t));
            if (!seen) continue;
            uint32_t n_seen = 0, candidates = 0, scaled = 0;
            uintptr_t max_row = 0, probe_addr = 0;

            for (uint32_t i = 0; i < row_cnt; ++i) {
                uintptr_t row = 0;
                float ts = 0.0f;
                if (!get_param_row_ptr(pdata, i, fmt2d, fmt2e, &row)) continue;
                if (row_already_seen(row, seen, &n_seen, &max_row)) continue;
                if (!read_f32(row + OFF_GSC_TIME_SCALE, &ts) || !isfinite(ts)) continue;
                if (ts < MIN_TIME_SCALE || ts > MAX_TIME_SCALE) continue;

                candidates++;
                double nt = (double)ts * g_rain_speed_multiplier;
                if (nt < (double)MIN_TIME_SCALE) nt = (double)MIN_TIME_SCALE;
                if (nt > (double)MAX_TIME_SCALE) nt = (double)MAX_TIME_SCALE;
                float new_ts = (float)nt;
                if (write_param_f32(row + OFF_GSC_TIME_SCALE, new_ts)) {
                    if (g_orig_time_scale <= 0.0f) {
                        g_orig_time_scale = ts;
                        g_target_time_scale = new_ts;
                    }
                    if (probe_addr == 0 && fabsf(new_ts - ts) > 0.001f) probe_addr = row + OFF_GSC_TIME_SCALE;
                    scaled++;
                }
            }
            HeapFree(GetProcessHeap(), 0, seen);

            if (scaled > 0 || candidates == 0) {
                uint32_t probe_val = 0;
                if (probe_addr != 0 && !read_u32(probe_addr, &probe_val)) probe_addr = 0;
                record_pdata_patched(g_patched_gsc, active, res_cnt, pdata, probe_addr, probe_val);
                log_msg("Patched GameSystemCommonParam (%s, table=0x%02X, cap=%u, rows=%u): scaled %u/%u rows (%.2f -> %.2f, %.2fx)",
                        ptype, TABLE_IDX_GAME_SYS, r, row_cnt, scaled, candidates,
                        (double)g_orig_time_scale, (double)g_target_time_scale, g_rain_speed_multiplier);
            }
        }
        sync_play_area_timer(base);
    }
}

static int is_game_foreground(void) {
    HWND fg = GetForegroundWindow();
    if (!fg) return 0;
    DWORD pid = 0;
    GetWindowThreadProcessId(fg, &pid);
    return pid == GetCurrentProcessId();
}

static int dm_still_live_fast(uintptr_t base, uintptr_t wcm, uintptr_t player_ins, uintptr_t mod_bag, uintptr_t dm) {
    return (*(volatile uintptr_t *)(wcm + OFF_WCM_PLAYER_INS) == player_ins) &&
           (*(volatile uintptr_t *)(mod_bag + OFF_BAG_DATA_MODULE) == dm) &&
           (*(volatile uintptr_t *)dm == base + RVA_VTABLE_DATA_MOD) &&
           (*(volatile uintptr_t *)(dm + OFF_DM_OWNER) == player_ins);
}

static void cas_clamp_rally_float(uintptr_t faddr, uintptr_t hp_addr, int32_t expected_hp, float cap) {
    uint32_t raw = *(volatile uint32_t *)faddr;
    float fv = 0.0f;
    memcpy(&fv, &raw, 4);
    if (!isfinite(fv) || fv <= cap) return;
    if (*(volatile int32_t *)hp_addr != expected_hp) return;
    uint32_t cap_bits = 0;
    memcpy(&cap_bits, &cap, 4);
    InterlockedCompareExchange((volatile LONG *)faddr, (LONG)cap_bits, (LONG)raw);
}

static void clamp_rally_atomic(uintptr_t base, uintptr_t wcm, uintptr_t player_ins, uintptr_t mod_bag,
                               uintptr_t dm, int32_t max_hp, int32_t new_hp)
{
    if (!is_writable(dm + OFF_DM_RALLY_HP, 16)) return;
    if (!dm_still_live_fast(base, wcm, player_ins, mod_bag, dm)) return;
    if (*(volatile int32_t *)(dm + OFF_DM_HP) != new_hp) return;
    float cap = (float)(max_hp - new_hp);
    if (cap < 0.0f) cap = 0.0f;
    cas_clamp_rally_float(dm + OFF_DM_RALLY_HP,   dm + OFF_DM_HP, new_hp, cap);
    cas_clamp_rally_float(dm + OFF_DM_RALLY_MAX,  dm + OFF_DM_HP, new_hp, cap);
    cas_clamp_rally_float(dm + OFF_DM_RALLY_PEND, dm + OFF_DM_HP, new_hp, cap);
}

static DWORD WINAPI worker_main(LPVOID param) {
    (void)param;
    ensure_config_loaded();
    uintptr_t base = (uintptr_t)GetModuleHandleA(NULL);
    log_msg("Elden Ring Nightreign QoL Mod v%s loaded (base=0x%llX)", MOD_VERSION, (unsigned long long)base);
    log_msg("Config: hp_regen=%d (%.2f%%/s), fp_regen=%d (%.2f%%/s), rune_mult=%.2fx, drop_rate_mult=%.2fx, rain_speed=%.2fx, timer_start_paused=%d, sound=%d",
            g_hp_regen_enabled, g_hp_regen_pct_per_sec,
            g_fp_regen_enabled, g_fp_regen_pct_per_sec,
            g_rune_multiplier, g_drop_rate_multiplier,
            g_rain_speed_multiplier, g_timer_start_paused, g_sound_enabled);

    int sig_ok = 0;
    for (int i = 0; i < 60 && g_running; ++i) {
        if (verify_nr(base)) {
            sig_ok = 1;
            break;
        }
        Sleep(500);
    }
    if (!sig_ok) {
        log_msg("ERROR: nightreign.exe signature mismatch! Mod disabled.");
        return 0;
    }
    log_msg("Verified nightreign.exe (v1.3.0.0) signatures.");

    int f5_prev = 0;
    int f6_prev = 0;
    int param_tick = PARAM_CHECK_TICKS;
    double hp_accum = 0.0, fp_accum = 0.0;
    ULONGLONG prev_ms = GetTickCount64();

    while (g_running) {
        Sleep(POLL_MS);

        ULONGLONG now_ms = GetTickCount64();
        double dt = (double)(now_ms - prev_ms) / 1000.0;
        prev_ms = now_ms;
        if (dt < 0.0 || dt > 0.5) dt = (double)POLL_MS / 1000.0;

        int raw_f5 = (GetAsyncKeyState(VK_F5) & 0x8000) != 0;
        if (raw_f5 && !f5_prev && is_game_foreground()) {
            g_regen_master_enabled = !g_regen_master_enabled;
            hp_accum = 0.0;
            fp_accum = 0.0;
            if (g_sound_enabled) Beep(g_regen_master_enabled ? 784 : 392, 60);
            log_msg("Hotkey F5: Regen %s", g_regen_master_enabled ? "ON" : "OFF");
        }
        f5_prev = raw_f5;

        int raw_f6 = (GetAsyncKeyState(VK_F6) & 0x8000) != 0;
        if (raw_f6 && !f6_prev && is_game_foreground()) {
            g_timer_paused = !g_timer_paused;
            sync_play_area_timer(base);
            if (g_sound_enabled) Beep(g_timer_paused ? 330 : 1047, 80);
            log_msg("Hotkey F6: Timer %s", g_timer_paused ? "PAUSED (indefinite)" : "RESUMED");
        }
        f6_prev = raw_f6;

        if (++param_tick >= PARAM_CHECK_TICKS) {
            param_tick = 0;
            try_patch_params(base);
            sync_play_area_timer(base);
        }

        if (!g_regen_master_enabled) continue;
        if ((!g_hp_regen_enabled || g_hp_regen_pct_per_sec <= 0.0) &&
            (!g_fp_regen_enabled || g_fp_regen_pct_per_sec <= 0.0)) {
            continue;
        }

        uintptr_t wcm = 0, player_ins = 0, mod_bag = 0, dm = 0, dm_vt = 0, dm_owner = 0;
        if (!read_ptr(base + RVA_WORLD_CHR_MAN, &wcm) || !wcm) { hp_accum = fp_accum = 0.0; continue; }
        if (!read_ptr(wcm + OFF_WCM_PLAYER_INS, &player_ins) || !player_ins) { hp_accum = fp_accum = 0.0; continue; }
        if (!read_ptr(player_ins + OFF_PI_MODULE_BAG, &mod_bag) || !mod_bag) { hp_accum = fp_accum = 0.0; continue; }
        if (!read_ptr(mod_bag + OFF_BAG_DATA_MODULE, &dm) || !dm) { hp_accum = fp_accum = 0.0; continue; }
        if (!is_writable(dm, 0x190)) { hp_accum = fp_accum = 0.0; continue; }
        if (!read_ptr(dm, &dm_vt) || dm_vt != base + RVA_VTABLE_DATA_MOD) { hp_accum = fp_accum = 0.0; continue; }
        if (!read_ptr(dm + OFF_DM_OWNER, &dm_owner) || dm_owner != player_ins) { hp_accum = fp_accum = 0.0; continue; }

        int32_t hp = 0, max_hp = 0, base_max_hp = 0, fp = 0, max_fp = 0;
        if (!read_i32(dm + OFF_DM_HP, &hp) ||
            !read_i32(dm + OFF_DM_MAX_HP, &max_hp) ||
            !read_i32(dm + OFF_DM_BASE_MAX_HP, &base_max_hp) ||
            !read_i32(dm + OFF_DM_FP, &fp) ||
            !read_i32(dm + OFF_DM_MAX_FP, &max_fp)) {
            continue;
        }
        if (base_max_hp < 50 || base_max_hp > 100000 || max_hp < 1 || max_hp > 100000) continue;

        if (!g_logged_ingame) {
            g_logged_ingame = 1;
            log_msg("In-game detected: HP=%d/%d, FP=%d/%d", hp, max_hp, fp, max_fp);
        }

        if (hp <= 0) {
            hp_accum = 0.0;
            fp_accum = 0.0;
            continue;
        }

        if (g_hp_regen_enabled && g_hp_regen_pct_per_sec > 0.0 && hp < max_hp) {
            hp_accum += (double)max_hp * (g_hp_regen_pct_per_sec / 100.0) * dt;
            int32_t heal = (int32_t)hp_accum;
            if (heal >= 1) {
                int32_t new_hp = hp + heal;
                if (new_hp > max_hp) new_hp = max_hp;
                if (dm_still_live_fast(base, wcm, player_ins, mod_bag, dm)) {
                    if (InterlockedCompareExchange((volatile LONG *)(dm + OFF_DM_HP), (LONG)new_hp, (LONG)hp) == (LONG)hp) {
                        hp_accum -= (double)heal;
                        clamp_rally_atomic(base, wcm, player_ins, mod_bag, dm, max_hp, new_hp);
                    }
                }
            }
        } else {
            hp_accum = 0.0;
        }

        if (g_fp_regen_enabled && g_fp_regen_pct_per_sec > 0.0 && max_fp > 0 && fp < max_fp) {
            fp_accum += (double)max_fp * (g_fp_regen_pct_per_sec / 100.0) * dt;
            int32_t heal = (int32_t)fp_accum;
            if (heal >= 1) {
                int32_t new_fp = fp + heal;
                if (new_fp > max_fp) new_fp = max_fp;
                if (dm_still_live_fast(base, wcm, player_ins, mod_bag, dm)) {
                    if (InterlockedCompareExchange((volatile LONG *)(dm + OFF_DM_FP), (LONG)new_fp, (LONG)fp) == (LONG)fp) {
                        fp_accum -= (double)heal;
                    }
                }
            }
        } else {
            fp_accum = 0.0;
        }
    }
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE hinstDLL, DWORD fdwReason, LPVOID lpReserved) {
    (void)lpReserved;
    if (fdwReason == DLL_PROCESS_ATTACH) {
        g_self_module = hinstDLL;
        // Pin proxy DLL in process address space so dynamic FreeLibrary / CoFreeUnusedLibraries can never unmap worker_main
        HMODULE pinned = NULL;
        GetModuleHandleExA(GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_PIN,
                           (LPCSTR)(uintptr_t)DllMain, &pinned);
        InitializeCriticalSection(&g_log_cs);
        g_log_cs_init = 1;
        g_worker_thread = CreateThread(NULL, 0, worker_main, NULL, 0, NULL);
    } else if (fdwReason == DLL_PROCESS_DETACH) {
        InterlockedExchange(&g_running, 0);
    }
    return TRUE;
}
