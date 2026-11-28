#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

#ifndef MOD_VERSION
#define MOD_VERSION "1.0"
#endif

/* ============================================================================
 * DOOM: The Dark Ages (DOOMTheDarkAges.exe, PE timestamp 0x6913CFBA)
 * Verified RVAs & idTech 8 TypeInfo offsets (100% data-only, Denuvo-safe):
 * ============================================================================ */
#define RVA_GAME_SYSTEM_LOCAL     0x09F5CB20ULL  /* idGameSystemLocal singleton */
#define RVA_VT_GAME_SYSTEM_LOCAL  0x0315CB30ULL  /* idGameSystemLocal vtable */
#define RVA_VT_MAP_INSTANCE_LOCAL 0x03164968ULL  /* idMapInstanceLocal vtable */
#define RVA_VT_PLAYER             0x03469708ULL  /* idPlayer vtable */
#define RVA_VT_PLAYER_HEALTH      0x03469210ULL  /* idPlayerHealth vtable */
#define RVA_VT_AMMO_ITEM          0x034E7A50ULL  /* idAmmoItem vtable */

/* idGameSystemLocal offsets */
#define OFF_GS_MAP_INSTANCE       0x00048ULL     /* idMapInstance* mapInstance */
#define OFF_GS_MAP_INSTANCES      0x01CB8ULL     /* idMapInstanceLocal* mapInstances[15] */

/* idMapInstanceLocal offsets */
#define OFF_MAP_PLAYER0           0x01A58ULL     /* idPlayer* players[12] */

/* idPlayer offsets */
#define OFF_PLAYER_INVENTORY      0x017E8ULL     /* idInventoryCollection inventory */
#define OFF_PLAYER_HEALTH         0x2C450ULL     /* idPlayerHealth playerHealth */

/* idPlayerHealth offsets (component stride = 0xA8) */
#define OFF_HLTH_MAX_HP           0x0001CULL     /* float maxHealth */
#define OFF_HLTH_CUR_HP           0x0003CULL     /* float curHealth */
#define OFF_HLTH_MAX_ARMOR        0x000C4ULL     /* float maxArmor */
#define OFF_HLTH_CUR_ARMOR        0x000E4ULL     /* float curArmor */

/* idInventoryCollection / idList / idManagedClassPtr / idAmmoItem offsets */
#define OFF_LIST_PTR              0x00000ULL     /* T* list */
#define OFF_LIST_NUM              0x00008ULL     /* int num */
#define OFF_LIST_SIZE             0x0000CULL     /* int size */
#define SIZEOF_MANAGED_PTR        0x00020ULL     /* sizeof(idManagedClassPtr<idInventoryItem>) */
#define OFF_MANAGED_PTR_OBJ       0x00008ULL     /* idInventoryItem* ptr */

#define OFF_ITEM_DECL             0x00058ULL     /* idDeclInventory* decl */
#define OFF_ITEM_COUNT            0x00060ULL     /* int count */
#define OFF_AMMO_EXTRA_CAP        0x00140ULL     /* int extraCapacity */
#define OFF_DECL_MAX_COUNT        0x00254ULL     /* int maxCount */
#define OFF_DECL_USE_CLIP_MAX     0x004B9ULL     /* bool idDeclAmmo::useWeaponsClipMax */
#define OFF_DECL_HIDE_HUD         0x005DCULL     /* bool idDeclAmmo::hideHUDAmmoCount */

/* ============================================================================
 * Real System32\version.dll Forwarding (all 17 exports)
 * ============================================================================ */
static HMODULE g_real_version = NULL;
static INIT_ONCE g_init_once = INIT_ONCE_STATIC_INIT;

static BOOL CALLBACK load_real_version_cb(PINIT_ONCE once, PVOID param, PVOID *ctx) {
    (void)once; (void)param; (void)ctx;
    wchar_t sysdir[MAX_PATH];
    UINT len = GetSystemDirectoryW(sysdir, MAX_PATH);
    if (len > 0 && len < MAX_PATH - 16) {
        wcscat(sysdir, L"\\version.dll");
        g_real_version = LoadLibraryW(sysdir);
    }
    return TRUE;
}

static FARPROC get_real(const char *name) {
    InitOnceExecuteOnce(&g_init_once, load_real_version_cb, NULL, NULL);
    return g_real_version ? GetProcAddress(g_real_version, name) : NULL;
}

#define FWD_RET(ret, name, params, args) \
    ret WINAPI name params { \
        typedef ret (WINAPI *fn_t) params; \
        fn_t fn = (fn_t)get_real(#name); \
        return fn ? fn args : (ret)0; \
    }

FWD_RET(BOOL,  GetFileVersionInfoA,        (LPCSTR a, DWORD b, DWORD c, LPVOID d), (a, b, c, d))
FWD_RET(BOOL,  GetFileVersionInfoW,        (LPCWSTR a, DWORD b, DWORD c, LPVOID d), (a, b, c, d))
FWD_RET(int,   GetFileVersionInfoByHandle, (int a, LPCWSTR b, int c, LPVOID d), (a, b, c, d))
FWD_RET(BOOL,  GetFileVersionInfoExA,      (DWORD a, LPCSTR b, DWORD c, DWORD d, LPVOID e), (a, b, c, d, e))
FWD_RET(BOOL,  GetFileVersionInfoExW,      (DWORD a, LPCWSTR b, DWORD c, DWORD d, LPVOID e), (a, b, c, d, e))
FWD_RET(DWORD, GetFileVersionInfoSizeA,    (LPCSTR a, LPDWORD b), (a, b))
FWD_RET(DWORD, GetFileVersionInfoSizeW,    (LPCWSTR a, LPDWORD b), (a, b))
FWD_RET(DWORD, GetFileVersionInfoSizeExA,  (DWORD a, LPCSTR b, LPDWORD c), (a, b, c))
FWD_RET(DWORD, GetFileVersionInfoSizeExW,  (DWORD a, LPCWSTR b, LPDWORD c), (a, b, c))
FWD_RET(DWORD, VerFindFileA,               (DWORD a, LPSTR b, LPSTR c, LPSTR d, LPSTR e, PUINT f, LPSTR g, PUINT h), (a, b, c, d, e, f, g, h))
FWD_RET(DWORD, VerFindFileW,               (DWORD a, LPWSTR b, LPWSTR c, LPWSTR d, LPWSTR e, PUINT f, LPWSTR g, PUINT h), (a, b, c, d, e, f, g, h))
FWD_RET(DWORD, VerInstallFileA,            (DWORD a, LPSTR b, LPSTR c, LPSTR d, LPSTR e, LPSTR f, LPSTR g, PUINT h), (a, b, c, d, e, f, g, h))
FWD_RET(DWORD, VerInstallFileW,            (DWORD a, LPWSTR b, LPWSTR c, LPWSTR d, LPWSTR e, LPWSTR f, LPWSTR g, PUINT h), (a, b, c, d, e, f, g, h))
FWD_RET(DWORD, VerLanguageNameA,           (DWORD a, LPSTR b, DWORD c), (a, b, c))
FWD_RET(DWORD, VerLanguageNameW,           (DWORD a, LPWSTR b, DWORD c), (a, b, c))
FWD_RET(BOOL,  VerQueryValueA,             (LPCVOID a, LPCSTR b, LPVOID *c, PUINT d), (a, b, c, d))
FWD_RET(BOOL,  VerQueryValueW,             (LPCVOID a, LPCWSTR b, LPVOID *c, PUINT d), (a, b, c, d))

/* ============================================================================
 * Config & Logging
 * ============================================================================ */
typedef struct {
    double hp_regen_percent_per_sec;
    double hp_regen_flat_per_sec;
    double armor_regen_percent_per_sec;
    double ammo_regen_percent_per_sec;
    double ammo_regen_min_per_sec;
    double regen_delay_after_damage_sec;
    int    only_when_alive;
    int    enable_log;
} ModConfig;

static ModConfig g_cfg = {
    .hp_regen_percent_per_sec     = 3.0,
    .hp_regen_flat_per_sec        = 0.0,
    .armor_regen_percent_per_sec  = 0.0,
    .ammo_regen_percent_per_sec   = 5.0,
    .ammo_regen_min_per_sec       = 0.5,
    .regen_delay_after_damage_sec = 0.0,
    .only_when_alive              = 1,
    .enable_log                   = 1,
};

static char g_mod_dir[MAX_PATH] = {0};
static HMODULE g_self_module = NULL;
static volatile LONG g_stop_flag = 0;
static HANDLE g_worker_thread = NULL;

static void log_msg(const char *fmt, ...) {
    if (!g_cfg.enable_log) return;
    char log_path[MAX_PATH];
    snprintf(log_path, sizeof(log_path), "%s\\doom_regen.log", g_mod_dir[0] ? g_mod_dir : ".");
    FILE *f = fopen(log_path, "a");
    if (!f) return;
    va_list ap;
    va_start(ap, fmt);
    vfprintf(f, fmt, ap);
    fprintf(f, "\n");
    va_end(ap);
    fclose(f);
}

static char *trim_ws(char *s) {
    while (*s == ' ' || *s == '\t' || *s == '\r' || *s == '\n') s++;
    size_t len = strlen(s);
    while (len > 0 && (s[len - 1] == ' ' || s[len - 1] == '\t' || s[len - 1] == '\r' || s[len - 1] == '\n')) {
        s[--len] = '\0';
    }
    return s;
}

static void load_config(void) {
    char ini_path[MAX_PATH];
    snprintf(ini_path, sizeof(ini_path), "%s\\doom_regen.ini", g_mod_dir[0] ? g_mod_dir : ".");
    FILE *f = fopen(ini_path, "r");
    if (!f) return;

    char line[256];
    while (fgets(line, sizeof(line), f)) {
        char *s = trim_ws(line);
        if (!s[0] || s[0] == '#' || s[0] == ';' || s[0] == '[') continue;
        char *eq = strchr(s, '=');
        if (!eq) continue;
        *eq = '\0';
        char *key = trim_ws(s);
        char *val = trim_ws(eq + 1);

        if (_stricmp(key, "hp_regen_percent_per_sec") == 0)
            g_cfg.hp_regen_percent_per_sec = atof(val);
        else if (_stricmp(key, "hp_regen_flat_per_sec") == 0)
            g_cfg.hp_regen_flat_per_sec = atof(val);
        else if (_stricmp(key, "armor_regen_percent_per_sec") == 0)
            g_cfg.armor_regen_percent_per_sec = atof(val);
        else if (_stricmp(key, "ammo_regen_percent_per_sec") == 0)
            g_cfg.ammo_regen_percent_per_sec = atof(val);
        else if (_stricmp(key, "ammo_regen_min_per_sec") == 0)
            g_cfg.ammo_regen_min_per_sec = atof(val);
        else if (_stricmp(key, "regen_delay_after_damage_sec") == 0)
            g_cfg.regen_delay_after_damage_sec = atof(val);
        else if (_stricmp(key, "only_when_alive") == 0)
            g_cfg.only_when_alive = atoi(val);
        else if (_stricmp(key, "enable_log") == 0)
            g_cfg.enable_log = atoi(val);
    }
    fclose(f);
}

/* ============================================================================
 * Safe Memory Helpers (no SEH required on MinGW/Clang)
 * ============================================================================ */
static int is_mem_readable(uintptr_t addr, size_t size) {
    if (addr < 0x10000ULL || addr > 0x00007FFFFFFFFFFFULL) return 0;
    MEMORY_BASIC_INFORMATION mbi;
    if (VirtualQuery((LPCVOID)addr, &mbi, sizeof(mbi)) != sizeof(mbi)) return 0;
    if (mbi.State != MEM_COMMIT) return 0;
    DWORD p = mbi.Protect & 0xFF;
    if (p == PAGE_NOACCESS || (mbi.Protect & PAGE_GUARD)) return 0;
    if (p != PAGE_READONLY && p != PAGE_READWRITE && p != PAGE_WRITECOPY &&
        p != PAGE_EXECUTE_READ && p != PAGE_EXECUTE_READWRITE && p != PAGE_EXECUTE_WRITECOPY)
        return 0;
    uintptr_t region_end = (uintptr_t)mbi.BaseAddress + mbi.RegionSize;
    return (addr + size) <= region_end;
}

static int is_mem_writable(uintptr_t addr, size_t size) {
    if (addr < 0x10000ULL || addr > 0x00007FFFFFFFFFFFULL) return 0;
    MEMORY_BASIC_INFORMATION mbi;
    if (VirtualQuery((LPCVOID)addr, &mbi, sizeof(mbi)) != sizeof(mbi)) return 0;
    if (mbi.State != MEM_COMMIT) return 0;
    DWORD p = mbi.Protect & 0xFF;
    if (p == PAGE_NOACCESS || (mbi.Protect & PAGE_GUARD)) return 0;
    if (p != PAGE_READWRITE && p != PAGE_WRITECOPY &&
        p != PAGE_EXECUTE_READWRITE && p != PAGE_EXECUTE_WRITECOPY)
        return 0;
    uintptr_t region_end = (uintptr_t)mbi.BaseAddress + mbi.RegionSize;
    return (addr + size) <= region_end;
}

static int read_u8(uintptr_t addr, uint8_t *out) {
    if (!is_mem_readable(addr, 1)) return 0;
    *out = *(const volatile uint8_t *)addr;
    return 1;
}

static int read_u64(uintptr_t addr, uint64_t *out) {
    if (!is_mem_readable(addr, 8)) return 0;
    *out = *(const volatile uint64_t *)addr;
    return 1;
}

static int read_i32(uintptr_t addr, int32_t *out) {
    if (!is_mem_readable(addr, 4)) return 0;
    *out = *(const volatile int32_t *)addr;
    return 1;
}

static int read_f32(uintptr_t addr, float *out) {
    if (!is_mem_readable(addr, 4)) return 0;
    *out = *(const volatile float *)addr;
    return 1;
}

/* ============================================================================
 * Per-Ammo-Pool State (fractional accumulator + observed cap)
 * ============================================================================ */
#define MAX_TRACKED_AMMO 64
typedef struct {
    uintptr_t item_ptr;
    double    accum;
    int32_t   observed_max;
    int       logged;
} AmmoState;

static AmmoState g_ammo_state[MAX_TRACKED_AMMO];
static int g_ammo_state_count = 0;

static AmmoState *get_ammo_state(uintptr_t item_ptr, int32_t initial_cur) {
    for (int i = 0; i < g_ammo_state_count; i++) {
        if (g_ammo_state[i].item_ptr == item_ptr)
            return &g_ammo_state[i];
    }
    if (g_ammo_state_count < MAX_TRACKED_AMMO) {
        AmmoState *st = &g_ammo_state[g_ammo_state_count++];
        st->item_ptr = item_ptr;
        st->accum = 0.0;
        st->observed_max = (initial_cur > 0 && initial_cur < 900) ? initial_cur : 0;
        st->logged = 0;
        return st;
    }
    return NULL;
}

static void reset_ammo_state(void) {
    g_ammo_state_count = 0;
}

/* ============================================================================
 * Find Live Local idPlayer* via idGameSystemLocal -> idMapInstanceLocal
 * ============================================================================ */
static uintptr_t find_local_player(uintptr_t base) {
    uintptr_t gs = base + RVA_GAME_SYSTEM_LOCAL;
    uint64_t gs_vt = 0;
    if (!read_u64(gs, &gs_vt) || gs_vt != (base + RVA_VT_GAME_SYSTEM_LOCAL)) {
        return 0;
    }

    uintptr_t candidates[16];
    int ncand = 0;

    uint64_t primary_map = 0;
    if (read_u64(gs + OFF_GS_MAP_INSTANCE, &primary_map) && primary_map != 0) {
        candidates[ncand++] = (uintptr_t)primary_map;
    }
    for (int i = 0; i < 15; i++) {
        uint64_t m = 0;
        if (read_u64(gs + OFF_GS_MAP_INSTANCES + (uintptr_t)i * 8ULL, &m) && m != 0) {
            int dup = 0;
            for (int j = 0; j < ncand; j++) {
                if (candidates[j] == (uintptr_t)m) { dup = 1; break; }
            }
            if (!dup && ncand < 16) candidates[ncand++] = (uintptr_t)m;
        }
    }

    for (int i = 0; i < ncand; i++) {
        uintptr_t map = candidates[i];
        uint64_t map_vt = 0;
        if (!read_u64(map, &map_vt) || map_vt != (base + RVA_VT_MAP_INSTANCE_LOCAL)) {
            continue;
        }
        uint64_t player = 0;
        if (!read_u64(map + OFF_MAP_PLAYER0, &player) || player == 0) {
            continue;
        }
        uint64_t player_vt = 0;
        if (read_u64((uintptr_t)player, &player_vt) && player_vt == (base + RVA_VT_PLAYER)) {
            return (uintptr_t)player;
        }
    }
    return 0;
}

/* ============================================================================
 * Worker Thread (10 Hz)
 * ============================================================================ */
static DWORD WINAPI regen_worker(LPVOID unused) {
    (void)unused;

    uintptr_t base = (uintptr_t)GetModuleHandleW(NULL);
    log_msg("[DOOM Dark Ages Regen v%s] Loaded (exe base=0x%llX)", MOD_VERSION, (unsigned long long)base);
    log_msg("  hp_regen_percent_per_sec=%.2f, hp_regen_flat_per_sec=%.2f, armor_regen_percent_per_sec=%.2f",
            g_cfg.hp_regen_percent_per_sec, g_cfg.hp_regen_flat_per_sec, g_cfg.armor_regen_percent_per_sec);
    log_msg("  ammo_regen_percent_per_sec=%.2f, ammo_regen_min_per_sec=%.2f, delay_after_dmg=%.2fs",
            g_cfg.ammo_regen_percent_per_sec, g_cfg.ammo_regen_min_per_sec, g_cfg.regen_delay_after_damage_sec);

    /* Wait a bit for Denuvo unpack & engine startup before scanning */
    Sleep(3000);

    uintptr_t last_player = 0;
    int logged_vitals = 0;
    float last_hp = -1.0f;
    ULONGLONG last_dmg_tick = 0;
    ULONGLONG last_tick = GetTickCount64();

    while (!InterlockedCompareExchange(&g_stop_flag, 0, 0)) {
        Sleep(100);
        ULONGLONG now = GetTickCount64();
        double dt = (double)(now - last_tick) / 1000.0;
        last_tick = now;
        if (dt <= 0.0 || dt > 1.0) dt = 0.1;

        uintptr_t player = find_local_player(base);
        if (!player) {
            if (last_player != 0) {
                last_player = 0;
                logged_vitals = 0;
                last_hp = -1.0f;
                reset_ammo_state();
            }
            continue;
        }

        if (player != last_player) {
            last_player = player;
            logged_vitals = 0;
            last_hp = -1.0f;
            reset_ammo_state();
            log_msg("[DOOM Dark Ages Regen] Attached to idPlayer @ 0x%llX", (unsigned long long)player);
        }

        /* --- 1. Health & Armor Regen --- */
        uintptr_t hlth = player + OFF_PLAYER_HEALTH;
        uint64_t hlth_vt = 0;
        int player_alive = 1;
        if (read_u64(hlth, &hlth_vt) && hlth_vt == (base + RVA_VT_PLAYER_HEALTH)) {
            float cur_hp = 0.0f, max_hp = 0.0f;
            if (read_f32(hlth + OFF_HLTH_CUR_HP, &cur_hp) &&
                read_f32(hlth + OFF_HLTH_MAX_HP, &max_hp) &&
                isfinite(cur_hp) && isfinite(max_hp) && max_hp > 1.0f && max_hp < 100000.0f) {

                if (!logged_vitals) {
                    float cur_ar = 0.0f, max_ar = 0.0f;
                    read_f32(hlth + OFF_HLTH_CUR_ARMOR, &cur_ar);
                    read_f32(hlth + OFF_HLTH_MAX_ARMOR, &max_ar);
                    log_msg("  [Vitals] HP=%.1f/%.1f, Armor=%.1f/%.1f", cur_hp, max_hp, cur_ar, max_ar);
                    logged_vitals = 1;
                }

                if (last_hp >= 0.0f && cur_hp < last_hp - 0.1f) {
                    last_dmg_tick = now;
                }
                player_alive = (cur_hp > 0.01f);

                int delay_ok = (g_cfg.regen_delay_after_damage_sec <= 0.0) ||
                               ((double)(now - last_dmg_tick) / 1000.0 >= g_cfg.regen_delay_after_damage_sec);

                if (delay_ok && (!g_cfg.only_when_alive || player_alive)) {
                    double hp_rate = (g_cfg.hp_regen_percent_per_sec > 0.0 ? (max_hp * g_cfg.hp_regen_percent_per_sec / 100.0) : 0.0)
                                   + (g_cfg.hp_regen_flat_per_sec > 0.0 ? g_cfg.hp_regen_flat_per_sec : 0.0);
                    if (hp_rate > 0.0 && cur_hp < max_hp && is_mem_writable(hlth + OFF_HLTH_CUR_HP, 4)) {
                        float next_hp = cur_hp + (float)(hp_rate * dt);
                        if (next_hp > max_hp) next_hp = max_hp;
                        *(volatile float *)(hlth + OFF_HLTH_CUR_HP) = next_hp;
                        cur_hp = next_hp;
                    }

                    if (g_cfg.armor_regen_percent_per_sec > 0.0) {
                        float cur_ar = 0.0f, max_ar = 0.0f;
                        if (read_f32(hlth + OFF_HLTH_CUR_ARMOR, &cur_ar) &&
                            read_f32(hlth + OFF_HLTH_MAX_ARMOR, &max_ar) &&
                            isfinite(cur_ar) && isfinite(max_ar) && max_ar > 0.5f && max_ar < 100000.0f &&
                            cur_ar < max_ar && is_mem_writable(hlth + OFF_HLTH_CUR_ARMOR, 4)) {
                            float next_ar = cur_ar + (float)((max_ar * g_cfg.armor_regen_percent_per_sec / 100.0) * dt);
                            if (next_ar > max_ar) next_ar = max_ar;
                            *(volatile float *)(hlth + OFF_HLTH_CUR_ARMOR) = next_ar;
                        }
                    }
                }
                last_hp = cur_hp;
            }
        }

        /* --- 2. Ammo Regen (walk idInventoryCollection -> idAmmoItem) --- */
        if ((g_cfg.ammo_regen_percent_per_sec > 0.0 || g_cfg.ammo_regen_min_per_sec > 0.0) &&
            (!g_cfg.only_when_alive || player_alive)) {
            uintptr_t inv_list = player + OFF_PLAYER_INVENTORY;
            uint64_t list_ptr = 0;
            int32_t list_num = 0, list_size = 0;
            if (read_u64(inv_list + OFF_LIST_PTR, &list_ptr) &&
                read_i32(inv_list + OFF_LIST_NUM, &list_num) &&
                read_i32(inv_list + OFF_LIST_SIZE, &list_size) &&
                list_ptr != 0 && list_num > 0 && list_num <= 512 &&
                list_size >= list_num && list_size <= 2048) {

                for (int32_t i = 0; i < list_num; i++) {
                    uintptr_t elem = (uintptr_t)list_ptr + (uintptr_t)i * SIZEOF_MANAGED_PTR;
                    uint64_t item = 0;
                    if (!read_u64(elem + OFF_MANAGED_PTR_OBJ, &item) || item == 0) continue;

                    uint64_t item_vt = 0;
                    if (!read_u64((uintptr_t)item, &item_vt) || item_vt != (base + RVA_VT_AMMO_ITEM)) {
                        continue;
                    }

                    uint64_t decl = 0;
                    int32_t cur_ammo = 0, base_max = 0, extra_cap = 0;
                    uint8_t use_clip_max = 0, hide_hud = 0;
                    if (!read_u64((uintptr_t)item + OFF_ITEM_DECL, &decl) || decl == 0) continue;
                    if (!read_i32((uintptr_t)item + OFF_ITEM_COUNT, &cur_ammo)) continue;
                    if (!read_i32((uintptr_t)decl + OFF_DECL_MAX_COUNT, &base_max)) continue;
                    if (!read_i32((uintptr_t)item + OFF_AMMO_EXTRA_CAP, &extra_cap)) extra_cap = 0;
                    read_u8((uintptr_t)decl + OFF_DECL_USE_CLIP_MAX, &use_clip_max);
                    read_u8((uintptr_t)decl + OFF_DECL_HIDE_HUD, &hide_hud);

                    AmmoState *st = get_ammo_state((uintptr_t)item, cur_ammo);
                    if (!st) continue;

                    if (cur_ammo > st->observed_max && cur_ammo < 900) {
                        st->observed_max = cur_ammo;
                    }

                    int32_t decl_max = base_max + extra_cap;
                    int32_t eff_max = 0;
                    if (hide_hud != 0) {
                        eff_max = 0; /* internal/hidden ammo pool: do not touch */
                    } else if (use_clip_max != 0 || decl_max >= 900 || decl_max <= 0) {
                        /* Placeholder 999 or clip-capped weapon: never exceed natural observed cap */
                        eff_max = st->observed_max;
                    } else {
                        eff_max = decl_max;
                    }

                    if (!st->logged) {
                        log_msg("  [Ammo] item=0x%llX cur=%d decl_max=%d (base=%d+extra=%d) clip=%u hide=%u -> cap=%d",
                                (unsigned long long)item, cur_ammo, decl_max, base_max, extra_cap,
                                (unsigned)use_clip_max, (unsigned)hide_hud, eff_max);
                        st->logged = 1;
                    }

                    if (eff_max <= 0) continue;

                    if (cur_ammo >= eff_max) {
                        st->accum = 0.0;
                        continue;
                    }
                    if (cur_ammo < 0) cur_ammo = 0;

                    double rate = (double)eff_max * g_cfg.ammo_regen_percent_per_sec / 100.0;
                    if (g_cfg.ammo_regen_min_per_sec > 0.0 && rate < g_cfg.ammo_regen_min_per_sec) {
                        rate = g_cfg.ammo_regen_min_per_sec;
                    }
                    st->accum += rate * dt;
                    if (st->accum >= 1.0) {
                        int32_t add = (int32_t)(st->accum);
                        st->accum -= (double)add;
                        int32_t next_ammo = cur_ammo + add;
                        if (next_ammo > eff_max) next_ammo = eff_max;
                        if (is_mem_writable((uintptr_t)item + OFF_ITEM_COUNT, 4)) {
                            *(volatile int32_t *)((uintptr_t)item + OFF_ITEM_COUNT) = next_ammo;
                        }
                    }
                }
            }
        }
    }
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE hinst, DWORD reason, LPVOID reserved) {
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH) {
        g_self_module = hinst;
        DisableThreadLibraryCalls(hinst);
        if (GetModuleFileNameA(hinst, g_mod_dir, MAX_PATH) > 0) {
            char *slash = strrchr(g_mod_dir, '\\');
            if (slash) *slash = '\0';
        }
        load_config();
        g_worker_thread = CreateThread(NULL, 0, regen_worker, NULL, 0, NULL);
    } else if (reason == DLL_PROCESS_DETACH) {
        InterlockedExchange(&g_stop_flag, 1);
        if (g_worker_thread) {
            WaitForSingleObject(g_worker_thread, 500);
            CloseHandle(g_worker_thread);
            g_worker_thread = NULL;
        }
    }
    return TRUE;
}
