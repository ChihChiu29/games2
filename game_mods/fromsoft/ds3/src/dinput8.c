// Dark Souls III (PC, Windows x64) - Natural HP Regen + 2x Soul Drops + Drop Rate Boost Mod
// Proxy DLL for dinput8.dll (forwards all 6 DirectInput8 exports to System32 or chained DLL).
// 100% data-only (zero .text patches, Arxan-safe).
//
// Verified DarkSoulsIII.exe (v1.15.0) RVAs & Offsets:
//   WorldChrMan ptr RVA      = 0x4768E78  (sig @ 0x8E1DDA: 48 89 05 97 70 E8 03; vtable RVA 0x284A850)
//     +0x80                  = PlayerIns* (vtable 0x2846A38) -> +0x1F90 = module bag array (no vtable, 0x200B)
//     +0x18                  = SprjChrDataModule* (vtable 0x288CEE8, +0x08 owner PlayerIns*)
//     DataModule             = +0xD8 int32_t hp, +0xDC int32_t maxHp (effective, incl. Ember/Rings/Jailer drain),
//                              +0xE0 int32_t baseMaxHp
//   SoloParamRepository RVA  = 0x4782838  (97 tables, stride 0x48: +0x68 resCnt, +0x70 ParamResCap*[8])
//     Table 0x06 (NpcParam / NPC_PARAM_ST)       : +0x28 int32_t getSoul
//     Table 0x13 (ItemLotParam / ITEMLOT_PARAM_ST): +0x00 int32_t ItemLotId[8], +0x20 int32_t LotItemCategory[8]
//       (<0 = None, 0 = Weapon!), +0x40 uint16_t LotItemBasePoint[8], +0x50 uint16_t cumulateLotPoint[8],
//       +0x8A uint8_t LotItemNum[8], +0x92 uint8_t EnableLuckBits

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include <math.h>

#ifndef MOD_VERSION
#define MOD_VERSION "1.6"
#endif

#define RVA_WORLD_CHR_MAN     0x4768E78ULL
#define RVA_SOLO_PARAM_REPO   0x4782838ULL
#define RVA_SIG_WCM           0x08E1DDAULL
#define RVA_VTABLE_WCM        0x284A850ULL
#define RVA_VTABLE_PLAYER_INS 0x2846A38ULL
#define RVA_VTABLE_DATA_MOD   0x288CEE8ULL

#define OFF_WCM_PLAYER_INS    0x0080ULL
#define OFF_PI_MODULE_BAG     0x1F90ULL
#define OFF_BAG_DATA_MODULE   0x0018ULL
#define OFF_DM_OWNER          0x0008ULL
#define OFF_DM_HP             0x00D8ULL
#define OFF_DM_MAX_HP         0x00DCULL
#define OFF_DM_BASE_MAX_HP    0x00E0ULL

#define REPO_TABLE_STRIDE     0x48ULL
#define OFF_REPO_RES_CNT      0x0068ULL
#define OFF_REPO_RES_CAP      0x0070ULL
#define TABLE_IDX_NPC_PARAM   0x06U
#define TABLE_IDX_ITEMLOT     0x13U

#define OFF_NPC_GET_SOUL      0x0028ULL
#define OFF_ITEMLOT_IDS       0x0000ULL
#define OFF_ITEMLOT_CATS      0x0020ULL
#define OFF_ITEMLOT_BASEPTS   0x0040ULL
#define OFF_ITEMLOT_CUMPTS    0x0050ULL
#define OFF_ITEMLOT_NUMS      0x008AULL
#define OFF_ITEMLOT_LUCK_BITS 0x0092ULL

#define MAX_SAFE_SOULS        50000000.0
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

static int    g_hp_regen_enabled = 1;
static double g_hp_regen_pct_per_sec = 2.0;
static double g_soul_multiplier = 2.0;
static double g_drop_rate_multiplier = 2.0;
static int    g_sound_enabled = 1;
static char   g_chain_dll[MAX_PATH] = {0};
static int    g_logged_ingame = 0;

typedef struct {
    uintptr_t pdata;
    uintptr_t probe_addr;
    uint32_t  expected_u32;
} PatchedCapSlot;

static PatchedCapSlot g_patched_npc[8] = {{0}};
static PatchedCapSlot g_patched_lot[8] = {{0}};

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
    while (end && *end && isspace((unsigned char)*end)) end++;
    if (end == p || (end && *end != '\0')) return def_val;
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
    if (strlen(path) + 20 >= MAX_PATH) {
        strcpy(g_dir, ".\\");
    } else {
        snprintf(g_dir, sizeof(g_dir), "%s", path);
    }
    snprintf(g_ini_path, sizeof(g_ini_path), "%sds3_regen.ini", g_dir);
    snprintf(g_log_path, sizeof(g_log_path), "%sds3_regen.log", g_dir);

    g_hp_regen_enabled     = parse_bool_ini("Regen", "hp_regen_enabled", 1);
    g_hp_regen_pct_per_sec = parse_double_ini("Regen", "hp_regen_percent_per_sec", 2.0, 0.0, 50.0);
    g_soul_multiplier      = parse_double_ini("Drops", "soul_multiplier", 2.0, 0.1, 100.0);
    g_drop_rate_multiplier = parse_double_ini("Drops", "drop_rate_multiplier", 2.0, 0.1, 20.0);
    g_sound_enabled        = parse_bool_ini("General", "sound_enabled", 1);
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

static int verify_ds3(uintptr_t base) {
    static const uint8_t sig_wcm[7] = {0x48, 0x89, 0x05, 0x97, 0x70, 0xE8, 0x03};
    if (!is_readable(base + RVA_SIG_WCM, 7)) return 0;
    return memcmp((const void *)(base + RVA_SIG_WCM), sig_wcm, 7) == 0;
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

static void read_param_type(uintptr_t pdata, uint8_t fmt2d, uint8_t fmt2e, char out[64]) {
    out[0] = '\0';
    uint8_t ver = fmt2d & 0x7F;
    if (ver <= 4) {
        read_cstr_safe(pdata + 0x0CULL, out, 33);
    } else if (ver == 5) {
        if ((fmt2d & 0x80) && (fmt2e & 0x02)) {
            uint64_t off64 = 0;
            if (read_u64(pdata + 0x10ULL, &off64) && off64 > 0 && off64 < 0x10000000ULL) {
                read_cstr_safe(pdata + (uintptr_t)off64, out, 64);
            }
        } else {
            uint32_t off32 = 0;
            if (read_u32(pdata + 0x0CULL, &off32) && off32 > 0 && off32 < 0x10000000ULL) {
                read_cstr_safe(pdata + (uintptr_t)off32, out, 64);
            }
        }
    }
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
    if (data_off < 0x30ULL || data_off > 0x10000000ULL) return 0;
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

static void try_patch_params(uintptr_t base) {
    int want_soul = fabs(g_soul_multiplier - 1.0) > 0.001;
    int want_drop = fabs(g_drop_rate_multiplier - 1.0) > 0.001;
    if (!want_soul && !want_drop) return;

    uintptr_t repo = 0;
    if (!read_ptr(base + RVA_SOLO_PARAM_REPO, &repo) || !repo) return;

    if (want_soul) {
        uint32_t res_cnt = 0;
        uintptr_t slot = repo + (uintptr_t)TABLE_IDX_NPC_PARAM * REPO_TABLE_STRIDE;
        if (read_u32(slot + OFF_REPO_RES_CNT, &res_cnt) && res_cnt > 0) {
            if (res_cnt > 8) res_cnt = 8;
            uintptr_t active[8] = {0};
            for (uint32_t r = 0; r < res_cnt; ++r) {
                uintptr_t cap = 0, hdr = 0;
                if (read_ptr(slot + OFF_REPO_RES_CAP + (uintptr_t)r * 8ULL, &cap) && cap &&
                    read_ptr(cap + 0x68ULL, &hdr) && hdr) {
                    read_ptr(hdr + 0x68ULL, &active[r]);
                }
            }
            for (uint32_t r = 0; r < res_cnt; ++r) {
                uintptr_t pdata = active[r];
                if (!pdata || is_pdata_patched(g_patched_npc, pdata, 0)) continue;
                if (!is_readable(pdata, 0x40)) continue;

                uint16_t row_cnt = 0;
                uint8_t fmt2d = 0, fmt2e = 0;
                if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
                if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;

                char ptype[64];
                read_param_type(pdata, fmt2d, fmt2e, ptype);
                if (strcmp(ptype, "NPC_PARAM_ST") != 0) continue;

                uintptr_t *seen = (uintptr_t *)HeapAlloc(GetProcessHeap(), 0, (size_t)row_cnt * sizeof(uintptr_t));
                if (!seen) continue;
                uint32_t n_seen = 0, candidates = 0, scaled = 0;
                uintptr_t max_row = 0, probe_addr = 0;

                for (uint32_t i = 0; i < row_cnt; ++i) {
                    uintptr_t row = 0;
                    int32_t souls = 0;
                    if (!get_param_row_ptr(pdata, i, fmt2d, fmt2e, &row)) continue;
                    if (row_already_seen(row, seen, &n_seen, &max_row)) continue;
                    if (!read_i32(row + OFF_NPC_GET_SOUL, &souls) || souls <= 0) continue;
                    candidates++;
                    double ns = (double)souls * g_soul_multiplier;
                    if (ns > MAX_SAFE_SOULS) ns = MAX_SAFE_SOULS;
                    int32_t new_souls = (int32_t)llround(ns);
                    if (new_souls < 1) new_souls = 1;
                    if (write_param_i32(row + OFF_NPC_GET_SOUL, new_souls)) {
                        if (probe_addr == 0 && new_souls != souls) probe_addr = row + OFF_NPC_GET_SOUL;
                        scaled++;
                    }
                }
                HeapFree(GetProcessHeap(), 0, seen);

                if (scaled > 0 || candidates == 0) {
                    uint32_t probe_val = 0;
                    if (probe_addr != 0 && !read_u32(probe_addr, &probe_val)) probe_addr = 0;
                    record_pdata_patched(g_patched_npc, active, res_cnt, pdata, probe_addr, probe_val);
                    log_msg("Patched NpcParam (table=0x%02X, cap=%u, rows=%u, fmt=0x%02X/0x%02X): scaled %u/%u unique rows by %.2fx",
                            TABLE_IDX_NPC_PARAM, r, row_cnt, fmt2d, fmt2e, scaled, candidates, g_soul_multiplier);
                }
            }
        }
    }

    if (want_drop) {
        uint32_t res_cnt = 0;
        uintptr_t slot = repo + (uintptr_t)TABLE_IDX_ITEMLOT * REPO_TABLE_STRIDE;
        if (read_u32(slot + OFF_REPO_RES_CNT, &res_cnt) && res_cnt > 0) {
            if (res_cnt > 8) res_cnt = 8;
            uintptr_t active[8] = {0};
            for (uint32_t r = 0; r < res_cnt; ++r) {
                uintptr_t cap = 0, hdr = 0;
                if (read_ptr(slot + OFF_REPO_RES_CAP + (uintptr_t)r * 8ULL, &cap) && cap &&
                    read_ptr(cap + 0x68ULL, &hdr) && hdr) {
                    read_ptr(hdr + 0x68ULL, &active[r]);
                }
            }
            for (uint32_t r = 0; r < res_cnt; ++r) {
                uintptr_t pdata = active[r];
                if (!pdata || is_pdata_patched(g_patched_lot, pdata, 1)) continue;
                if (!is_readable(pdata, 0x40)) continue;

                uint16_t row_cnt = 0;
                uint8_t fmt2d = 0, fmt2e = 0;
                if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
                if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;

                char ptype[64];
                read_param_type(pdata, fmt2d, fmt2e, ptype);
                if (strcmp(ptype, "ITEMLOT_PARAM_ST") != 0) continue;

                uintptr_t *seen = (uintptr_t *)HeapAlloc(GetProcessHeap(), 0, (size_t)row_cnt * sizeof(uintptr_t));
                if (!seen) continue;
                uint32_t n_seen = 0, candidates = 0, scaled_slots = 0;
                uintptr_t max_row = 0, probe_addr = 0;

                for (uint32_t i = 0; i < row_cnt; ++i) {
                    uintptr_t row = 0;
                    uint8_t luck_bits = 0;
                    if (!get_param_row_ptr(pdata, i, fmt2d, fmt2e, &row)) continue;
                    if (row_already_seen(row, seen, &n_seen, &max_row)) continue;
                    if (!read_u8(row + OFF_ITEMLOT_LUCK_BITS, &luck_bits) || luck_bits == 0) continue;
                    for (int s = 0; s < 8; ++s) {
                        if (!(luck_bits & (1u << s))) continue;
                        int32_t item_id = 0;
                        int32_t cat = 0;
                        uint8_t num = 0;
                        uint16_t base_pt = 0, cum_pt = 0;
                        if (!read_i32(row + OFF_ITEMLOT_IDS + (uintptr_t)s * 4ULL, &item_id) || item_id < 0) continue;
                        // In DS3, LotItemCategory < 0 (0xFFFFFFFF) = None, 0x00000000 = Weapon!
                        if (!read_i32(row + OFF_ITEMLOT_CATS + (uintptr_t)s * 4ULL, &cat) || cat < 0) continue;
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
                    log_msg("Patched ItemLotParam (table=0x%02X, cap=%u, rows=%u, fmt=0x%02X/0x%02X): scaled %u/%u unique slots by %.2fx",
                            TABLE_IDX_ITEMLOT, r, row_cnt, fmt2d, fmt2e, scaled_slots, candidates, g_drop_rate_multiplier);
                }
            }
        }
    }
}

static int is_game_foreground(void) {
    HWND fg = GetForegroundWindow();
    if (!fg) return 0;
    DWORD pid = 0;
    GetWindowThreadProcessId(fg, &pid);
    return pid == GetCurrentProcessId();
}

static int ds3_dm_still_live_fast(uintptr_t base, uintptr_t wcm, uintptr_t player_ins, uintptr_t mod_bag, uintptr_t dm) {
    return (*(volatile uintptr_t *)(base + RVA_WORLD_CHR_MAN) == wcm) &&
           (*(volatile uintptr_t *)wcm == base + RVA_VTABLE_WCM) &&
           (*(volatile uintptr_t *)(wcm + OFF_WCM_PLAYER_INS) == player_ins) &&
           (*(volatile uintptr_t *)player_ins == base + RVA_VTABLE_PLAYER_INS) &&
           (*(volatile uintptr_t *)(player_ins + OFF_PI_MODULE_BAG) == mod_bag) &&
           (*(volatile uintptr_t *)(mod_bag + OFF_BAG_DATA_MODULE) == dm) &&
           (*(volatile uintptr_t *)dm == base + RVA_VTABLE_DATA_MOD) &&
           (*(volatile uintptr_t *)(dm + OFF_DM_OWNER) == player_ins);
}

static DWORD WINAPI worker_main(LPVOID param) {
    (void)param;
    ensure_config_loaded();
    uintptr_t base = (uintptr_t)GetModuleHandleA(NULL);
    log_msg("DS3 QoL Mod v%s loaded (base=0x%llX)", MOD_VERSION, (unsigned long long)base);
    log_msg("Config: hp_regen=%d (%.2f%%/s), soul_mult=%.2fx, drop_rate_mult=%.2fx, sound=%d",
            g_hp_regen_enabled, g_hp_regen_pct_per_sec, g_soul_multiplier, g_drop_rate_multiplier, g_sound_enabled);

    int sig_ok = 0;
    for (int i = 0; i < 60 && g_running; ++i) {
        if (verify_ds3(base)) {
            sig_ok = 1;
            break;
        }
        Sleep(500);
    }
    if (!sig_ok) {
        log_msg("ERROR: DarkSoulsIII.exe signature mismatch! Mod disabled.");
        return 0;
    }
    log_msg("Verified DarkSoulsIII.exe signature.");

    int f5_prev = 0;
    int param_tick = PARAM_CHECK_TICKS;
    double hp_accum = 0.0;
    ULONGLONG prev_ms = GetTickCount64();

    while (g_running) {
        Sleep(POLL_MS);

        ULONGLONG now_ms = GetTickCount64();
        double dt = (double)(now_ms - prev_ms) / 1000.0;
        prev_ms = now_ms;
        if (dt < 0.0 || dt > 0.5) dt = (double)POLL_MS / 1000.0;

        int raw_f5 = (GetAsyncKeyState(VK_F5) & 0x8000) != 0;
        if (raw_f5 && !f5_prev && is_game_foreground()) {
            g_hp_regen_enabled = !g_hp_regen_enabled;
            hp_accum = 0.0;
            if (g_sound_enabled) Beep(g_hp_regen_enabled ? 784 : 392, 60);
            log_msg("Hotkey F5: HP Regen %s", g_hp_regen_enabled ? "ON" : "OFF");
        }
        f5_prev = raw_f5;

        if (++param_tick >= PARAM_CHECK_TICKS) {
            param_tick = 0;
            try_patch_params(base);
        }

        if (!g_hp_regen_enabled || g_hp_regen_pct_per_sec <= 0.0) continue;

        uintptr_t wcm = 0, wcm_vt = 0, player_ins = 0, pi_vt = 0, mod_bag = 0, dm = 0, dm_vt = 0, dm_owner = 0;
        if (!read_ptr(base + RVA_WORLD_CHR_MAN, &wcm) || !wcm) { hp_accum = 0.0; continue; }
        if (!read_ptr(wcm, &wcm_vt) || wcm_vt != base + RVA_VTABLE_WCM) { hp_accum = 0.0; continue; }
        if (!read_ptr(wcm + OFF_WCM_PLAYER_INS, &player_ins) || !player_ins) { hp_accum = 0.0; continue; }
        if (!read_ptr(player_ins, &pi_vt) || pi_vt != base + RVA_VTABLE_PLAYER_INS) { hp_accum = 0.0; continue; }
        if (!read_ptr(player_ins + OFF_PI_MODULE_BAG, &mod_bag) || !mod_bag) { hp_accum = 0.0; continue; }
        if (!read_ptr(mod_bag + OFF_BAG_DATA_MODULE, &dm) || !dm) { hp_accum = 0.0; continue; }
        if (!is_writable(dm, 0xF0)) { hp_accum = 0.0; continue; }
        if (!read_ptr(dm, &dm_vt) || dm_vt != base + RVA_VTABLE_DATA_MOD) { hp_accum = 0.0; continue; }
        if (!read_ptr(dm + OFF_DM_OWNER, &dm_owner) || dm_owner != player_ins) { hp_accum = 0.0; continue; }

        int32_t hp = 0, max_hp = 0, base_max_hp = 0;
        if (!read_i32(dm + OFF_DM_HP, &hp) ||
            !read_i32(dm + OFF_DM_MAX_HP, &max_hp) ||
            !read_i32(dm + OFF_DM_BASE_MAX_HP, &base_max_hp)) {
            continue;
        }
        if (base_max_hp < 100 || base_max_hp > 100000 || max_hp < 1 || max_hp > 100000) continue;

        if (!g_logged_ingame) {
            g_logged_ingame = 1;
            log_msg("In-game detected: HP=%d/%d (baseMaxHp=%d)", hp, max_hp, base_max_hp);
        }

        if (hp > 0 && hp < max_hp) {
            hp_accum += (double)max_hp * (g_hp_regen_pct_per_sec / 100.0) * dt;
            int32_t heal = (int32_t)hp_accum;
            if (heal >= 1) {
                int32_t new_hp = hp + heal;
                if (new_hp > max_hp) new_hp = max_hp;
                if (ds3_dm_still_live_fast(base, wcm, player_ins, mod_bag, dm)) {
                    if (InterlockedCompareExchange((volatile LONG *)(dm + OFF_DM_HP), (LONG)new_hp, (LONG)hp) == (LONG)hp) {
                        hp_accum -= (double)heal;
                    }
                }
            }
        } else {
            hp_accum = 0.0;
        }
    }
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE hinstDLL, DWORD fdwReason, LPVOID lpReserved) {
    (void)lpReserved;
    if (fdwReason == DLL_PROCESS_ATTACH) {
        g_self_module = hinstDLL;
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
