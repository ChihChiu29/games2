// Dark Souls III (PC, Windows x64) - Natural HP Regen + 2x Soul Drops + Drop Rate Boost Mod
// Proxy DLL for dinput8.dll (forwards DirectInput8Create to system dinput8.dll or chained DLL).
// 100% data-only (zero .text patches, Arxan-safe).
//
// Verified DarkSoulsIII.exe RVAs / Offsets:
//   WorldChrMan ptr RVA      = 0x4768E78  (signature at 0x8E1DDA: 48 89 05 97 70 e8 03)
//     +0x80                  = PlayerIns*
//     PlayerIns + 0x1F90     = SprjChrModuleBag*
//     ModuleBag + 0x18       = SprjChrDataModule* (index 3)
//     DataModule + 0xD8      = int32_t hp
//     DataModule + 0xDC      = int32_t maxHp
//   SoloParamRepository RVA  = 0x4782838  (97 tables, stride 0x48: +0x68 resCnt, +0x70 ParamResCap*)
//     ParamResCap + 0x68     = ParamHeader* -> +0x68 = PARAM binary in RAM
//     NPC_PARAM_ST + 0x28    = int32_t getSoul
//     ITEMLOT_PARAM_ST       = +0x00 int32_t ItemLotId[8], +0x40 int16_t LotItemBasePoint[8], +0x92 uint8_t EnableLuckBits

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#ifndef MOD_VERSION
#define MOD_VERSION "1.1"
#endif

#define RVA_WORLD_CHR_MAN     0x4768E78ULL
#define RVA_SOLO_PARAM_REPO   0x4782838ULL
#define RVA_SIG_WCM           0x08E1DDAULL

#define OFF_WCM_PLAYER_INS    0x0080ULL
#define OFF_PI_MODULE_BAG     0x1F90ULL
#define OFF_BAG_DATA_MODULE   0x0018ULL
#define OFF_DM_HP             0x00D8ULL
#define OFF_DM_MAX_HP         0x00DCULL

#define REPO_TABLE_COUNT      0x61U
#define REPO_TABLE_STRIDE     0x48ULL
#define OFF_REPO_RES_CNT      0x0068ULL
#define OFF_REPO_RES_CAP      0x0070ULL

#define OFF_NPC_GET_SOUL      0x0028ULL
#define OFF_ITEMLOT_IDS       0x0000ULL
#define OFF_ITEMLOT_BASEPTS   0x0040ULL
#define OFF_ITEMLOT_LUCK_BITS 0x0092ULL

#define TICK_MS               333  // ~3 ticks/sec

typedef HRESULT (WINAPI *PFN_DirectInput8Create)(
    HINSTANCE hinst, DWORD dwVersion, REFIID riidltf, LPVOID *ppvOut, void *punkOuter);

static HMODULE g_real_dinput8 = NULL;
static PFN_DirectInput8Create g_real_DirectInput8Create = NULL;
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

static uintptr_t g_patched_npc_param = 0;
static uintptr_t g_patched_itemlot_param = 0;

static void log_msg(const char *fmt, ...) {
    FILE *f = fopen(g_log_path, "a");
    if (!f) return;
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

static int is_readable(uintptr_t addr, size_t size) {
    if (addr < 0x10000ULL || addr > 0x00007FFFFFFFFFFFULL) return 0;
    MEMORY_BASIC_INFORMATION mbi;
    if (VirtualQuery((LPCVOID)addr, &mbi, sizeof(mbi)) != sizeof(mbi)) return 0;
    if (mbi.State != MEM_COMMIT) return 0;
    DWORD p = mbi.Protect & 0xFF;
    if (p == PAGE_NOACCESS || (mbi.Protect & PAGE_GUARD)) return 0;
    if (!(p == PAGE_READONLY || p == PAGE_READWRITE || p == PAGE_WRITECOPY ||
          p == PAGE_EXECUTE_READ || p == PAGE_EXECUTE_READWRITE || p == PAGE_EXECUTE_WRITECOPY)) {
        return 0;
    }
    return (addr + size) <= ((uintptr_t)mbi.BaseAddress + mbi.RegionSize);
}

static int is_writable(uintptr_t addr, size_t size) {
    if (addr < 0x10000ULL || addr > 0x00007FFFFFFFFFFFULL) return 0;
    MEMORY_BASIC_INFORMATION mbi;
    if (VirtualQuery((LPCVOID)addr, &mbi, sizeof(mbi)) != sizeof(mbi)) return 0;
    if (mbi.State != MEM_COMMIT) return 0;
    DWORD p = mbi.Protect & 0xFF;
    if (p == PAGE_NOACCESS || (mbi.Protect & PAGE_GUARD)) return 0;
    if (!(p == PAGE_READWRITE || p == PAGE_WRITECOPY ||
          p == PAGE_EXECUTE_READWRITE || p == PAGE_EXECUTE_WRITECOPY)) {
        return 0;
    }
    return (addr + size) <= ((uintptr_t)mbi.BaseAddress + mbi.RegionSize);
}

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

static int read_i16(uintptr_t addr, int16_t *out) {
    if (!is_readable(addr, sizeof(int16_t))) return 0;
    *out = *(volatile int16_t *)addr;
    return 1;
}

static int write_i16(uintptr_t addr, int16_t val) {
    if (!is_writable(addr, sizeof(int16_t))) return 0;
    *(volatile int16_t *)addr = val;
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

static int write_i32(uintptr_t addr, int32_t val) {
    if (!is_writable(addr, sizeof(int32_t))) return 0;
    *(volatile int32_t *)addr = val;
    return 1;
}

static int read_u64(uintptr_t addr, uint64_t *out) {
    if (!is_readable(addr, sizeof(uint64_t))) return 0;
    *out = *(volatile uint64_t *)addr;
    return 1;
}

static void init_paths(HMODULE hMod) {
    char path[MAX_PATH] = {0};
    GetModuleFileNameA(hMod, path, MAX_PATH);
    char *slash = strrchr(path, '\\');
    if (slash) *(slash + 1) = '\0';
    else strcpy(path, ".\\");
    snprintf(g_dir, sizeof(g_dir), "%s", path);
    snprintf(g_ini_path, sizeof(g_ini_path), "%sds3_regen.ini", g_dir);
    snprintf(g_log_path, sizeof(g_log_path), "%sds3_regen.log", g_dir);
}

static void load_config(void) {
    char buf[128];
    g_hp_regen_enabled = GetPrivateProfileIntA("Regen", "hp_regen_enabled", 1, g_ini_path);
    GetPrivateProfileStringA("Regen", "hp_regen_percent_per_sec", "2.0", buf, sizeof(buf), g_ini_path);
    g_hp_regen_pct_per_sec = atof(buf);
    if (g_hp_regen_pct_per_sec < 0.0) g_hp_regen_pct_per_sec = 0.0;
    if (g_hp_regen_pct_per_sec > 50.0) g_hp_regen_pct_per_sec = 50.0;

    GetPrivateProfileStringA("Drops", "soul_multiplier", "2.0", buf, sizeof(buf), g_ini_path);
    g_soul_multiplier = atof(buf);
    if (g_soul_multiplier < 0.1) g_soul_multiplier = 0.1;
    if (g_soul_multiplier > 100.0) g_soul_multiplier = 100.0;

    GetPrivateProfileStringA("Drops", "drop_rate_multiplier", "2.0", buf, sizeof(buf), g_ini_path);
    g_drop_rate_multiplier = atof(buf);
    if (g_drop_rate_multiplier < 0.1) g_drop_rate_multiplier = 0.1;
    if (g_drop_rate_multiplier > 20.0) g_drop_rate_multiplier = 20.0;

    g_sound_enabled = GetPrivateProfileIntA("General", "sound_enabled", 1, g_ini_path);
    GetPrivateProfileStringA("General", "chain_dinput8_dll", "", g_chain_dll, sizeof(g_chain_dll), g_ini_path);
}

static void load_real_dinput8(void) {
    if (g_real_dinput8) return;

    if (g_chain_dll[0] != '\0') {
        char chain_path[MAX_PATH];
        if (strchr(g_chain_dll, '\\') || strchr(g_chain_dll, ':')) {
            snprintf(chain_path, sizeof(chain_path), "%s", g_chain_dll);
        } else {
            snprintf(chain_path, sizeof(chain_path), "%s%s", g_dir, g_chain_dll);
        }
        g_real_dinput8 = LoadLibraryA(chain_path);
        if (g_real_dinput8) log_msg("Chained dinput8 DLL: %s", chain_path);
        else log_msg("WARNING: Failed to load chain_dinput8_dll '%s', falling back to System32", chain_path);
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
        g_real_DirectInput8Create = (PFN_DirectInput8Create)GetProcAddress(g_real_dinput8, "DirectInput8Create");
    }
}

__declspec(dllexport) HRESULT WINAPI DirectInput8Create(
    HINSTANCE hinst, DWORD dwVersion, REFIID riidltf, LPVOID *ppvOut, void *punkOuter)
{
    load_real_dinput8();
    if (!g_real_DirectInput8Create) return E_FAIL;
    return g_real_DirectInput8Create(hinst, dwVersion, riidltf, ppvOut, punkOuter);
}

static int verify_ds3(uintptr_t base) {
    static const uint8_t sig_wcm[7] = {0x48, 0x89, 0x05, 0x97, 0x70, 0xE8, 0x03};
    if (!is_readable(base + RVA_SIG_WCM, 7)) return 0;
    return memcmp((const void *)(base + RVA_SIG_WCM), sig_wcm, 7) == 0;
}

static int get_param_row_ptr(uintptr_t pdata, uint32_t idx, int is_64, uintptr_t *out_row) {
    uint64_t data_off = 0;
    if (is_64) {
        if (!read_u64(pdata + 0x40ULL + (uintptr_t)idx * 0x18ULL + 8ULL, &data_off)) return 0;
    } else {
        uint32_t off32 = 0;
        if (!read_u32(pdata + 0x40ULL + (uintptr_t)idx * 0x0CULL + 4ULL, &off32)) return 0;
        data_off = off32;
    }
    if (data_off < 0x40ULL || data_off > 0x10000000ULL) return 0;
    *out_row = pdata + (uintptr_t)data_off;
    return 1;
}

static void try_patch_params(uintptr_t base) {
    int want_soul = fabs(g_soul_multiplier - 1.0) > 0.001;
    int want_drop = fabs(g_drop_rate_multiplier - 1.0) > 0.001;
    if (!want_soul && !want_drop) return;

    uintptr_t repo = 0;
    if (!read_ptr(base + RVA_SOLO_PARAM_REPO, &repo) || !repo) return;

    for (uint32_t t = 0; t < REPO_TABLE_COUNT; ++t) {
        uint32_t res_cnt = 0;
        uintptr_t cap = 0, hdr = 0, pdata = 0;
        uintptr_t slot = repo + (uintptr_t)t * REPO_TABLE_STRIDE;
        if (!read_u32(slot + OFF_REPO_RES_CNT, &res_cnt) || res_cnt == 0) continue;
        if (!read_ptr(slot + OFF_REPO_RES_CAP, &cap) || !cap) continue;
        if (!read_ptr(cap + 0x68ULL, &hdr) || !hdr) continue;
        if (!read_ptr(hdr + 0x68ULL, &pdata) || !pdata) continue;
        if (!is_readable(pdata, 0x40)) continue;

        char ptype[33];
        memcpy(ptype, (const void *)(pdata + 0x0CULL), 32);
        ptype[32] = '\0';

        uint16_t row_cnt = 0;
        uint8_t fmt2d = 0, fmt2e = 0;
        if (!read_u16(pdata + 0x0AULL, &row_cnt) || row_cnt == 0) continue;
        if (!read_u8(pdata + 0x2DULL, &fmt2d) || !read_u8(pdata + 0x2EULL, &fmt2e)) continue;
        uint8_t ver = fmt2d & 0x7F;
        int is_64 = ((ver == 4 && (fmt2d & 0x80) && (fmt2e & 0x02)) || (ver == 5 && (fmt2e & 0x02)));

        if (want_soul && strcmp(ptype, "NPC_PARAM_ST") == 0 && g_patched_npc_param != pdata) {
            uint32_t scaled = 0;
            for (uint32_t i = 0; i < row_cnt; ++i) {
                uintptr_t row = 0;
                int32_t souls = 0;
                if (!get_param_row_ptr(pdata, i, is_64, &row)) continue;
                if (!read_i32(row + OFF_NPC_GET_SOUL, &souls)) continue;
                if (souls > 0) {
                    double ns = (double)souls * g_soul_multiplier;
                    if (ns > 2147483647.0) ns = 2147483647.0;
                    int32_t new_souls = (int32_t)llround(ns);
                    if (new_souls < 1) new_souls = 1;
                    if (write_i32(row + OFF_NPC_GET_SOUL, new_souls)) scaled++;
                }
            }
            g_patched_npc_param = pdata;
            log_msg("Patched NPC_PARAM_ST (table=0x%02X, rows=%u, 64bit=%d): scaled %u rows' getSoul by %.2fx",
                    t, row_cnt, is_64, scaled, g_soul_multiplier);
        } else if (want_drop && strcmp(ptype, "ITEMLOT_PARAM_ST") == 0 && g_patched_itemlot_param != pdata) {
            uint32_t scaled_slots = 0;
            for (uint32_t i = 0; i < row_cnt; ++i) {
                uintptr_t row = 0;
                uint8_t luck_bits = 0;
                if (!get_param_row_ptr(pdata, i, is_64, &row)) continue;
                if (!read_u8(row + OFF_ITEMLOT_LUCK_BITS, &luck_bits) || luck_bits == 0) continue;
                for (int s = 0; s < 8; ++s) {
                    if (!(luck_bits & (1u << s))) continue;
                    int32_t item_id = 0;
                    int16_t base_pt = 0;
                    if (!read_i32(row + OFF_ITEMLOT_IDS + (uintptr_t)s * 4ULL, &item_id) || item_id <= 0) continue;
                    if (!read_i16(row + OFF_ITEMLOT_BASEPTS + (uintptr_t)s * 2ULL, &base_pt) || base_pt <= 0) continue;
                    double np = (double)base_pt * g_drop_rate_multiplier;
                    if (np > 32767.0) np = 32767.0;
                    int16_t new_pt = (int16_t)llround(np);
                    if (new_pt < 1) new_pt = 1;
                    if (write_i16(row + OFF_ITEMLOT_BASEPTS + (uintptr_t)s * 2ULL, new_pt)) scaled_slots++;
                }
            }
            g_patched_itemlot_param = pdata;
            log_msg("Patched ITEMLOT_PARAM_ST (table=0x%02X, rows=%u, 64bit=%d): scaled %u luck-enabled drop slots by %.2fx",
                    t, row_cnt, is_64, scaled_slots, g_drop_rate_multiplier);
        }
    }
}

static DWORD WINAPI worker_main(LPVOID param) {
    (void)param;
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
    while (g_running) {
        Sleep(TICK_MS);

        int f5_now = (GetAsyncKeyState(VK_F5) & 0x8000) != 0;
        if (f5_now && !f5_prev) {
            g_hp_regen_enabled = !g_hp_regen_enabled;
            if (g_sound_enabled) Beep(g_hp_regen_enabled ? 784 : 392, 80);
            log_msg("Hotkey F5: HP Regen %s", g_hp_regen_enabled ? "ON" : "OFF");
        }
        f5_prev = f5_now;

        try_patch_params(base);

        if (!g_hp_regen_enabled || g_hp_regen_pct_per_sec <= 0.0) continue;

        uintptr_t wcm = 0, player_ins = 0, mod_bag = 0, dm = 0;
        if (!read_ptr(base + RVA_WORLD_CHR_MAN, &wcm) || !wcm) continue;
        if (!read_ptr(wcm + OFF_WCM_PLAYER_INS, &player_ins) || !player_ins) continue;
        if (!read_ptr(player_ins + OFF_PI_MODULE_BAG, &mod_bag) || !mod_bag) continue;
        if (!read_ptr(mod_bag + OFF_BAG_DATA_MODULE, &dm) || !dm) continue;

        int32_t hp = 0, max_hp = 0;
        if (!read_i32(dm + OFF_DM_HP, &hp) ||
            !read_i32(dm + OFF_DM_MAX_HP, &max_hp)) {
            continue;
        }
        if (max_hp < 100 || max_hp > 100000) continue;

        if (!g_logged_ingame) {
            g_logged_ingame = 1;
            log_msg("In-game detected: HP=%d/%d", hp, max_hp);
        }

        if (hp > 0 && hp < max_hp) {
            double per_tick = (double)max_hp * (g_hp_regen_pct_per_sec / 100.0) * ((double)TICK_MS / 1000.0);
            int32_t heal = (int32_t)llround(per_tick);
            if (heal < 1) heal = 1;
            int32_t new_hp = hp + heal;
            if (new_hp > max_hp) new_hp = max_hp;
            write_i32(dm + OFF_DM_HP, new_hp);
        }
    }
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE hinstDLL, DWORD fdwReason, LPVOID lpReserved) {
    (void)lpReserved;
    if (fdwReason == DLL_PROCESS_ATTACH) {
        DisableThreadLibraryCalls(hinstDLL);
        init_paths(hinstDLL);
        load_config();
        g_worker_thread = CreateThread(NULL, 0, worker_main, NULL, 0, NULL);
    } else if (fdwReason == DLL_PROCESS_DETACH) {
        InterlockedExchange(&g_running, 0);
        if (g_worker_thread) {
            WaitForSingleObject(g_worker_thread, 1000);
            CloseHandle(g_worker_thread);
            g_worker_thread = NULL;
        }
    }
    return TRUE;
}
