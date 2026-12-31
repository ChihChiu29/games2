#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

#ifndef MOD_VERSION
#define MOD_VERSION "1.0"
#endif

/* ============================================================================
 * HARMA (v2026.11.25, Unity 6 IL2CPP v39 x86_64)
 * GameAssembly.dll PE TimeDateStamp: 0x6B041AE7
 * Verified unique RVAs (zero RIP-relative instructions in copied prologues):
 * ============================================================================ */
#define RVA_PLAYER_SET_GOLD                0x01668E00ULL /* 10B prologue */
#define RVA_PLAYER_ADD_EXP_INTERNAL        0x01666510ULL /* 10B prologue */
#define RVA_PC_GET_STARTING_DRAW_COUNT     0x0165D500ULL /* 10B prologue */
#define RVA_PC_GET_MAX_HAND_SIZE           0x0165CF30ULL /* 10B prologue */
#define RVA_PC_GET_TURN_START_EXTRA_DRAW   0x0165D9E0ULL /* 10B prologue */
#define RVA_INV_APPLY_OPEN_CONSUMABLE_SLOT 0x01041A30ULL /* 11B prologue */
#define RVA_INV_CTOR                       0x010448E0ULL /*  9B prologue */
#define RVA_RIFT_APPLY_SHOP_ALCH_GOLD      0x009138B0ULL /*  8B prologue */
#define RVA_ALCH_GET_CARD_MORPH_CNT        0x00F03DD0ULL /*  8B check -> xor eax,eax; ret */
#define RVA_ALCH_GET_CARD_REVERSION_CNT    0x00F03E00ULL /*  8B check -> xor eax,eax; ret */
#define RVA_ALCH_GET_CARD_TRANSMUTE_CNT    0x00F03E30ULL /*  8B check -> xor eax,eax; ret */
#define RVA_HELP_ENQUEUE_FIRST_TIME        0x010521C0ULL /* 10B check -> ret */
#define RVA_ALTAR_MOON_FINALIZE_UPGRADE    0x00EF5EF0ULL /*  6B prologue */
#define RVA_ALTAR_MOON_DEACTIVATE_ROUTINE  0x00EF5970ULL /* 10B prologue */
#define RVA_ALTAR_SUN_FINALIZE_REMOVAL     0x00EA8100ULL /*  6B prologue */

#define OFF_PLAYER_GOLD                    0x38ULL       /* int32_t Player.Gold */
#define OFF_SUN_IS_IN_PROGRESS             0xF0ULL       /* bool AltarOfSunHandler.mIsSelectionInProgress */
#define OFF_SUN_HAS_COMPLETED              0xF1ULL       /* bool AltarOfSunHandler.mHasCompletedSelection */
#define OFF_ENUMERATOR_STATE               0x10ULL       /* int32_t IEnumerator.<>1__state */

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
FWD_RET(int,   GetFileVersionInfoByHandle, (DWORD a, HANDLE b, LPVOID *c, PDWORD d), (a, b, c, d))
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
 * Configuration & Logging
 * ============================================================================ */
typedef struct {
    int gold_multiplier;
    int exp_multiplier;
    int extra_draw;
    int extra_max_hand_size;
    int starting_consumable_slots;
    int altar_moon_uses;
    int unlimited_card_removal;
    int flat_alchemist_mutation_prices;
    int shop_discount_percent;
    int disable_tutorials;
    int enable_log;
} ModConfig;

static ModConfig g_cfg = {
    .gold_multiplier                = 5,
    .exp_multiplier                 = 3,
    .extra_draw                     = 1,
    .extra_max_hand_size            = 2,
    .starting_consumable_slots      = 5,
    .altar_moon_uses                = 3,
    .unlimited_card_removal         = 1,
    .flat_alchemist_mutation_prices = 1,
    .shop_discount_percent          = 0,
    .disable_tutorials              = 1,
    .enable_log                     = 1,
};

static FILE *g_log = NULL;
static HMODULE g_self_module = NULL;

static void log_printf(const char *fmt, ...) {
    if (!g_cfg.enable_log || !g_log) return;
    va_list ap;
    va_start(ap, fmt);
    vfprintf(g_log, fmt, ap);
    va_end(ap);
    fflush(g_log);
}

static char *trim(char *s) {
    while (*s && isspace((unsigned char)*s)) s++;
    size_t n = strlen(s);
    while (n > 0 && isspace((unsigned char)s[n - 1])) s[--n] = '\0';
    return s;
}

static int clamp_int(int v, int lo, int hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

static void get_module_dir(wchar_t *out, size_t cap) {
    DWORD n = GetModuleFileNameW(g_self_module, out, (DWORD)cap);
    if (n == 0 || n >= cap) {
        out[0] = L'.';
        out[1] = L'\0';
        return;
    }
    wchar_t *sep = wcsrchr(out, L'\\');
    if (sep) *sep = L'\0';
}

static void load_config_and_log(void) {
    wchar_t dir[MAX_PATH];
    wchar_t path[MAX_PATH];
    get_module_dir(dir, MAX_PATH);

    _snwprintf(path, MAX_PATH, L"%ls\\harma_mod.ini", dir);
    path[MAX_PATH - 1] = L'\0';
    FILE *f = _wfopen(path, L"r");
    if (f) {
        char line[512];
        while (fgets(line, sizeof(line), f)) {
            char *cmt = strpbrk(line, ";#");
            if (cmt) *cmt = '\0';
            char *p = trim(line);
            if (*p == '\0' || *p == '[') continue;
            char *eq = strchr(p, '=');
            if (!eq) continue;
            *eq = '\0';
            char *k = trim(p);
            char *v = trim(eq + 1);
            int iv = atoi(v);
            if (_stricmp(k, "gold_multiplier") == 0) g_cfg.gold_multiplier = clamp_int(iv, 1, 100);
            else if (_stricmp(k, "exp_multiplier") == 0) g_cfg.exp_multiplier = clamp_int(iv, 1, 100);
            else if (_stricmp(k, "extra_draw") == 0) g_cfg.extra_draw = clamp_int(iv, 0, 10);
            else if (_stricmp(k, "extra_max_hand_size") == 0) g_cfg.extra_max_hand_size = clamp_int(iv, 0, 10);
            else if (_stricmp(k, "starting_consumable_slots") == 0) g_cfg.starting_consumable_slots = clamp_int(iv, 0, 20);
            else if (_stricmp(k, "altar_moon_uses") == 0) g_cfg.altar_moon_uses = clamp_int(iv, 1, 20);
            else if (_stricmp(k, "unlimited_card_removal") == 0) g_cfg.unlimited_card_removal = iv ? 1 : 0;
            else if (_stricmp(k, "flat_alchemist_mutation_prices") == 0) g_cfg.flat_alchemist_mutation_prices = iv ? 1 : 0;
            else if (_stricmp(k, "shop_discount_percent") == 0) g_cfg.shop_discount_percent = clamp_int(iv, 0, 95);
            else if (_stricmp(k, "disable_tutorials") == 0) g_cfg.disable_tutorials = iv ? 1 : 0;
            else if (_stricmp(k, "enable_log") == 0) g_cfg.enable_log = iv ? 1 : 0;
        }
        fclose(f);
    }

    if (g_cfg.enable_log) {
        _snwprintf(path, MAX_PATH, L"%ls\\harma_mod.log", dir);
        path[MAX_PATH - 1] = L'\0';
        g_log = _wfopen(path, L"w");
    }

    log_printf("[HARMA Mod v%s] Loaded config: gold=%dx, exp=%dx, extra_draw=+%d, extra_hand=+%d, "
               "consumable_slots=%d, altar_moon_uses=%d, unlimited_card_removal=%d, "
               "flat_alchemist=%d, shop_discount=%d%%, disable_tutorials=%d\n",
               MOD_VERSION, g_cfg.gold_multiplier, g_cfg.exp_multiplier, g_cfg.extra_draw,
               g_cfg.extra_max_hand_size, g_cfg.starting_consumable_slots,
               g_cfg.altar_moon_uses, g_cfg.unlimited_card_removal,
               g_cfg.flat_alchemist_mutation_prices, g_cfg.shop_discount_percent,
               g_cfg.disable_tutorials);
}

/* ============================================================================
 * Minimal x86_64 Near-Trampoline Hooking Engine (5-byte E9 rel32 -> near RWX)
 * ============================================================================ */
static uint8_t *g_tramp_page = NULL;
static size_t   g_tramp_used = 0;
static const size_t TRAMP_PAGE_SIZE = 4096;

static uint8_t *alloc_near_page(uintptr_t target) {
    /* Search ±1.5 GB around target in 64 KB steps for a free VA so 5-byte E9 rel32 reaches it. */
    const uintptr_t step = 0x10000ULL;
    const uintptr_t max_dist = 0x60000000ULL;
    for (uintptr_t d = step; d < max_dist; d += step) {
        for (int dir = 0; dir < 2; dir++) {
            uintptr_t cand = dir == 0 ? (target + d) : (target > d ? target - d : 0);
            if (cand < 0x10000000ULL) continue;
            cand &= ~(step - 1);
            MEMORY_BASIC_INFORMATION mbi;
            if (VirtualQuery((LPCVOID)cand, &mbi, sizeof(mbi)) && mbi.State == MEM_FREE) {
                void *p = VirtualAlloc((LPVOID)cand, TRAMP_PAGE_SIZE,
                                       MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
                if (p) return (uint8_t *)p;
            }
        }
    }
    return NULL;
}

static void write_abs_jmp(uint8_t *dst, uintptr_t target) {
    /* FF 25 00 00 00 00 <8-byte addr> (jmp qword ptr [rip+0]) */
    dst[0] = 0xFF; dst[1] = 0x25;
    dst[2] = 0x00; dst[3] = 0x00; dst[4] = 0x00; dst[5] = 0x00;
    memcpy(dst + 6, &target, 8);
}

static int install_hook(uint8_t *ga_base, uint64_t rva, const uint8_t *expected,
                        size_t copy_len, void *detour, void **out_orig, const char *name) {
    if (!g_tramp_page || copy_len < 5 || g_tramp_used + 14 + copy_len + 14 > TRAMP_PAGE_SIZE) {
        log_printf("  [FAIL] %s: trampoline space unavailable\n", name);
        return 0;
    }
    uint8_t *target = ga_base + rva;
    if (memcmp(target, expected, copy_len) != 0) {
        log_printf("  [SKIP] %s @ RVA 0x%llx: prologue bytes mismatch (different game build?)\n",
                   name, (unsigned long long)rva);
        return 0;
    }

    uint8_t *relay = g_tramp_page + g_tramp_used;
    uint8_t *orig_tramp = relay + 14;
    int64_t rel = (int64_t)((uintptr_t)relay - ((uintptr_t)target + 5));
    if (rel < INT32_MIN || rel > INT32_MAX) {
        log_printf("  [FAIL] %s: rel32 out of range (%lld)\n", name, (long long)rel);
        return 0;
    }

    write_abs_jmp(relay, (uintptr_t)detour);
    memcpy(orig_tramp, target, copy_len);
    write_abs_jmp(orig_tramp + copy_len, (uintptr_t)(target + copy_len));
    FlushInstructionCache(GetCurrentProcess(), relay, 14 + copy_len + 14);

    *out_orig = orig_tramp;

    DWORD old_prot = 0;
    /* Atomically patch first 8 bytes (preserving any bytes >= copy_len if copy_len < 8). */
    size_t prot_len = copy_len < 8 ? 8 : copy_len;
    if (!VirtualProtect(target, prot_len, PAGE_EXECUTE_READWRITE, &old_prot)) {
        log_printf("  [FAIL] %s: VirtualProtect failed (%lu)\n", name, GetLastError());
        return 0;
    }

    uint8_t patch8[8];
    memcpy(patch8, target, 8);
    patch8[0] = 0xE9;
    int32_t rel32 = (int32_t)rel;
    memcpy(patch8 + 1, &rel32, 4);
    for (size_t i = 5; i < copy_len && i < 8; i++) patch8[i] = 0x90;
    LONG64 val64 = 0;
    memcpy(&val64, patch8, 8);
    InterlockedExchange64((volatile LONG64 *)target, val64);
    for (size_t i = 8; i < copy_len; i++) target[i] = 0x90;

    VirtualProtect(target, prot_len, old_prot, &old_prot);
    FlushInstructionCache(GetCurrentProcess(), target, prot_len);
    g_tramp_used += 14 + copy_len + 14;

    log_printf("  [OK]   %s @ RVA 0x%llx (copy=%zuB)\n", name, (unsigned long long)rva, copy_len);
    return 1;
}

static int patch_bytes(uint8_t *ga_base, uint64_t rva, const uint8_t *expected,
                       size_t exp_len, const uint8_t *patch, size_t patch_len, const char *name) {
    uint8_t *target = ga_base + rva;
    if (memcmp(target, expected, exp_len) != 0) {
        log_printf("  [SKIP] %s @ RVA 0x%llx: bytes mismatch\n", name, (unsigned long long)rva);
        return 0;
    }
    DWORD old_prot = 0;
    if (!VirtualProtect(target, patch_len, PAGE_EXECUTE_READWRITE, &old_prot)) {
        log_printf("  [FAIL] %s: VirtualProtect failed (%lu)\n", name, GetLastError());
        return 0;
    }
    memcpy(target, patch, patch_len);
    VirtualProtect(target, patch_len, old_prot, &old_prot);
    FlushInstructionCache(GetCurrentProcess(), target, patch_len);
    log_printf("  [OK]   %s @ RVA 0x%llx (%zuB patch)\n", name, (unsigned long long)rva, patch_len);
    return 1;
}

/* ============================================================================
 * Gameplay Detours
 * ============================================================================ */
typedef void    (*fn_set_gold_t)(void *self, int32_t new_gold, void *method);
typedef void    (*fn_add_exp_internal_t)(void *self, int32_t exp, uint64_t a2, uint64_t a3, void *method);
typedef int32_t (*fn_get_int_t)(void *self, void *method);
typedef void    (*fn_apply_slots_t)(void *self, int32_t count, void *method);
typedef void    (*fn_inv_ctor_t)(void *self, void *player, void *method);
typedef int32_t (*fn_apply_gold_req_t)(void *self, int32_t base_gold, void *method);
typedef void    (*fn_void_self_t)(void *self, void *method);
typedef void *  (*fn_ptr_self_t)(void *self, void *method);

static fn_set_gold_t         orig_set_gold            = NULL;
static fn_add_exp_internal_t orig_add_exp_internal    = NULL;
static fn_get_int_t          orig_get_start_draw      = NULL;
static fn_get_int_t          orig_get_max_hand        = NULL;
static fn_get_int_t          orig_get_extra_draw      = NULL;
static fn_apply_slots_t      orig_apply_slots         = NULL;
static fn_inv_ctor_t         orig_inv_ctor            = NULL;
static fn_apply_gold_req_t   orig_apply_gold_req      = NULL;
static fn_void_self_t        orig_moon_finalize_upg   = NULL;
static fn_ptr_self_t         orig_moon_deactivate     = NULL;
static fn_void_self_t        orig_sun_finalize_rem    = NULL;

static void *g_last_moon_handler = NULL;
static int   g_moon_uses         = 0;

static void detour_set_gold(void *self, int32_t new_gold, void *method) {
    if (self && g_cfg.gold_multiplier > 1) {
        int32_t old_gold = *(int32_t *)((uint8_t *)self + OFF_PLAYER_GOLD);
        if (new_gold > old_gold) {
            int64_t delta = (int64_t)new_gold - (int64_t)old_gold;
            int64_t boosted = (int64_t)old_gold + delta * (int64_t)g_cfg.gold_multiplier;
            if (boosted > 0x7FFFFFFFLL) boosted = 0x7FFFFFFFLL;
            new_gold = (int32_t)boosted;
        }
    }
    orig_set_gold(self, new_gold, method);
}

static void detour_add_exp_internal(void *self, int32_t exp, uint64_t a2, uint64_t a3, void *method) {
    if (exp > 0 && g_cfg.exp_multiplier > 1) {
        int64_t boosted = (int64_t)exp * (int64_t)g_cfg.exp_multiplier;
        if (boosted > 0x7FFFFFFFLL) boosted = 0x7FFFFFFFLL;
        exp = (int32_t)boosted;
    }
    orig_add_exp_internal(self, exp, a2, a3, method);
}

static int32_t detour_get_start_draw(void *self, void *method) {
    int32_t v = orig_get_start_draw(self, method);
    if (v > 0 && g_cfg.extra_draw > 0) v += g_cfg.extra_draw;
    return v;
}

static int32_t detour_get_extra_draw(void *self, void *method) {
    int32_t v = orig_get_extra_draw(self, method);
    if (g_cfg.extra_draw > 0) v += g_cfg.extra_draw;
    return v;
}

static int32_t detour_get_max_hand(void *self, void *method) {
    int32_t v = orig_get_max_hand(self, method);
    if (v > 0 && g_cfg.extra_max_hand_size > 0) v += g_cfg.extra_max_hand_size;
    return v;
}

static void detour_apply_slots(void *self, int32_t count, void *method) {
    if (g_cfg.starting_consumable_slots > 0 && count < g_cfg.starting_consumable_slots) {
        count = g_cfg.starting_consumable_slots;
    }
    orig_apply_slots(self, count, method);
}

static void detour_inv_ctor(void *self, void *player, void *method) {
    orig_inv_ctor(self, player, method);
    if (self && g_cfg.starting_consumable_slots > 0 && orig_apply_slots) {
        orig_apply_slots(self, g_cfg.starting_consumable_slots, NULL);
    }
}

static int32_t detour_apply_gold_req(void *self, int32_t base_gold, void *method) {
    int32_t price = orig_apply_gold_req(self, base_gold, method);
    if (price > 0 && g_cfg.shop_discount_percent > 0) {
        int64_t disc = ((int64_t)price * (int64_t)(100 - g_cfg.shop_discount_percent)) / 100LL;
        if (disc < 0) disc = 0;
        price = (int32_t)disc;
    }
    return price;
}

static int consume_moon_use(void *self) {
    if (self != g_last_moon_handler) {
        g_last_moon_handler = self;
        g_moon_uses = 0;
    }
    g_moon_uses++;
    return g_moon_uses;
}

static void detour_moon_finalize_upgrade(void *self, void *method) {
    if (self && g_cfg.altar_moon_uses > 1) {
        int used = consume_moon_use(self);
        if (used < g_cfg.altar_moon_uses) {
            return; /* Keep Upgrade & Heal buttons active for remaining uses */
        }
        g_last_moon_handler = NULL;
        g_moon_uses = 0;
    }
    orig_moon_finalize_upg(self, method);
}

static void *detour_moon_deactivate(void *self, void *method) {
    void *enumerator = orig_moon_deactivate(self, method);
    if (self && enumerator && g_cfg.altar_moon_uses > 1) {
        int used = consume_moon_use(self);
        if (used < g_cfg.altar_moon_uses) {
            /* Mark coroutine finished so StartCoroutine ends immediately without disabling buttons */
            *(int32_t *)((uint8_t *)enumerator + OFF_ENUMERATOR_STATE) = -1;
        } else {
            g_last_moon_handler = NULL;
            g_moon_uses = 0;
        }
    }
    return enumerator;
}

static void detour_sun_finalize_removal(void *self, void *method) {
    if (self && g_cfg.unlimited_card_removal) {
        *(uint8_t *)((uint8_t *)self + OFF_SUN_IS_IN_PROGRESS) = 0;
        *(uint8_t *)((uint8_t *)self + OFF_SUN_HAS_COMPLETED) = 0;
        return; /* Keep Remove Card button active until player clicks Leave or picks Passive Skill */
    }
    orig_sun_finalize_rem(self, method);
}

/* ============================================================================
 * Initialization Thread
 * ============================================================================ */
static DWORD WINAPI mod_init_thread(LPVOID param) {
    (void)param;
    load_config_and_log();

    HMODULE ga = NULL;
    for (int i = 0; i < 1200; i++) {
        ga = GetModuleHandleW(L"GameAssembly.dll");
        if (ga) break;
        Sleep(50);
    }
    if (!ga) {
        log_printf("[HARMA Mod] Timed out waiting for GameAssembly.dll\n");
        return 0;
    }

    uint8_t *base = (uint8_t *)ga;
    log_printf("[HARMA Mod] GameAssembly.dll @ %p\n", (void *)base);

    g_tramp_page = alloc_near_page((uintptr_t)base + 0x01000000ULL);
    if (!g_tramp_page) {
        log_printf("[HARMA Mod] ERROR: Failed to allocate near RWX trampoline page\n");
        return 0;
    }
    log_printf("[HARMA Mod] Trampoline page @ %p\n", (void *)g_tramp_page);

    static const uint8_t exp_set_gold[10]   = {0x48,0x89,0x5c,0x24,0x08,0x48,0x89,0x74,0x24,0x10};
    static const uint8_t exp_add_exp[10]    = {0x4c,0x89,0x4c,0x24,0x20,0x4c,0x89,0x44,0x24,0x18};
    static const uint8_t exp_start_draw[10] = {0x48,0x89,0x5c,0x24,0x18,0x56,0x48,0x83,0xec,0x60};
    static const uint8_t exp_max_hand[10]   = {0x48,0x89,0x5c,0x24,0x18,0x56,0x48,0x83,0xec,0x20};
    static const uint8_t exp_extra_draw[10] = {0x48,0x89,0x5c,0x24,0x18,0x56,0x48,0x83,0xec,0x60};
    static const uint8_t exp_slots[11]      = {0x48,0x89,0x6c,0x24,0x20,0x41,0x56,0x48,0x83,0xec,0x20};
    static const uint8_t exp_inv_ctor[9]    = {0x40,0x53,0x57,0x41,0x55,0x48,0x83,0xec,0x30};
    static const uint8_t exp_gold_req[8]    = {0x48,0x83,0xec,0x38,0x0f,0xaf,0x51,0x24};
    static const uint8_t exp_morph[8]       = {0x48,0x83,0xec,0x28,0x4c,0x8b,0x41,0x20};
    static const uint8_t exp_revert[8]      = {0x48,0x83,0xec,0x28,0x4c,0x8b,0x41,0x30};
    static const uint8_t exp_transmute[8]   = {0x48,0x83,0xec,0x28,0x4c,0x8b,0x41,0x28};
    static const uint8_t exp_tut[10]        = {0x48,0x89,0x5c,0x24,0x08,0x48,0x89,0x74,0x24,0x10};
    static const uint8_t exp_moon_upg[6]    = {0x40,0x53,0x48,0x83,0xec,0x20};
    static const uint8_t exp_moon_deact[10] = {0x48,0x89,0x5c,0x24,0x08,0x57,0x48,0x83,0xec,0x20};
    static const uint8_t exp_sun_rem[6]     = {0x40,0x53,0x48,0x83,0xec,0x20};

    static const uint8_t patch_ret0[3] = {0x31, 0xC0, 0xC3}; /* xor eax, eax; ret */
    static const uint8_t patch_ret[1]  = {0xC3};             /* ret */

    if (g_cfg.gold_multiplier > 1) {
        install_hook(base, RVA_PLAYER_SET_GOLD, exp_set_gold, sizeof(exp_set_gold),
                     (void *)detour_set_gold, (void **)&orig_set_gold, "Player::SetGold");
    }
    if (g_cfg.exp_multiplier > 1) {
        install_hook(base, RVA_PLAYER_ADD_EXP_INTERNAL, exp_add_exp, sizeof(exp_add_exp),
                     (void *)detour_add_exp_internal, (void **)&orig_add_exp_internal, "Player::AddExpInternal");
    }
    if (g_cfg.extra_draw > 0) {
        install_hook(base, RVA_PC_GET_STARTING_DRAW_COUNT, exp_start_draw, sizeof(exp_start_draw),
                     (void *)detour_get_start_draw, (void **)&orig_get_start_draw, "PlayerCombatant::GetStartingDrawCount");
        install_hook(base, RVA_PC_GET_TURN_START_EXTRA_DRAW, exp_extra_draw, sizeof(exp_extra_draw),
                     (void *)detour_get_extra_draw, (void **)&orig_get_extra_draw, "PlayerCombatant::GetTurnStartExtraDrawCount");
    }
    if (g_cfg.extra_max_hand_size > 0) {
        install_hook(base, RVA_PC_GET_MAX_HAND_SIZE, exp_max_hand, sizeof(exp_max_hand),
                     (void *)detour_get_max_hand, (void **)&orig_get_max_hand, "PlayerCombatant::GetMaxHandSize");
    }
    if (g_cfg.starting_consumable_slots > 0) {
        if (install_hook(base, RVA_INV_APPLY_OPEN_CONSUMABLE_SLOT, exp_slots, sizeof(exp_slots),
                         (void *)detour_apply_slots, (void **)&orig_apply_slots, "Inventory::ApplyOpenConsumableItemSlotCount")) {
            install_hook(base, RVA_INV_CTOR, exp_inv_ctor, sizeof(exp_inv_ctor),
                         (void *)detour_inv_ctor, (void **)&orig_inv_ctor, "Inventory::.ctor");
        }
    }
    if (g_cfg.shop_discount_percent > 0) {
        install_hook(base, RVA_RIFT_APPLY_SHOP_ALCH_GOLD, exp_gold_req, sizeof(exp_gold_req),
                     (void *)detour_apply_gold_req, (void **)&orig_apply_gold_req, "RiftLevelDifficulty::ApplyShopAndAlchemistGoldRequirement");
    }
    if (g_cfg.flat_alchemist_mutation_prices) {
        patch_bytes(base, RVA_ALCH_GET_CARD_MORPH_CNT, exp_morph, sizeof(exp_morph),
                    patch_ret0, sizeof(patch_ret0), "Alchemist::GetCardMorphSuccessCount");
        patch_bytes(base, RVA_ALCH_GET_CARD_REVERSION_CNT, exp_revert, sizeof(exp_revert),
                    patch_ret0, sizeof(patch_ret0), "Alchemist::GetCardReversionSuccessCount");
        patch_bytes(base, RVA_ALCH_GET_CARD_TRANSMUTE_CNT, exp_transmute, sizeof(exp_transmute),
                    patch_ret0, sizeof(patch_ret0), "Alchemist::GetCardTransmutationSuccessCount");
    }
    if (g_cfg.disable_tutorials) {
        patch_bytes(base, RVA_HELP_ENQUEUE_FIRST_TIME, exp_tut, sizeof(exp_tut),
                    patch_ret, sizeof(patch_ret), "BattleHelpManager::EnqueueFirstTimeHelpRoutine");
    }
    if (g_cfg.altar_moon_uses > 1) {
        install_hook(base, RVA_ALTAR_MOON_FINALIZE_UPGRADE, exp_moon_upg, sizeof(exp_moon_upg),
                     (void *)detour_moon_finalize_upgrade, (void **)&orig_moon_finalize_upg, "AltarOfMoon::FinalizeSelectionButtonsForUpgrade");
        install_hook(base, RVA_ALTAR_MOON_DEACTIVATE_ROUTINE, exp_moon_deact, sizeof(exp_moon_deact),
                     (void *)detour_moon_deactivate, (void **)&orig_moon_deactivate, "AltarOfMoon::DeactivateSelectionButtonsRoutine");
    }
    if (g_cfg.unlimited_card_removal) {
        install_hook(base, RVA_ALTAR_SUN_FINALIZE_REMOVAL, exp_sun_rem, sizeof(exp_sun_rem),
                     (void *)detour_sun_finalize_removal, (void **)&orig_sun_finalize_rem, "AltarOfSun::FinalizeSelectionButtonsForRemoval");
    }

    log_printf("[HARMA Mod v%s] Initialization complete (trampoline used: %zu / %zu bytes).\n",
               MOD_VERSION, g_tramp_used, TRAMP_PAGE_SIZE);
    return 0;
}

BOOL WINAPI DllMain(HINSTANCE hinst, DWORD reason, LPVOID reserved) {
    (void)reserved;
    if (reason == DLL_PROCESS_ATTACH) {
        g_self_module = hinst;
        DisableThreadLibraryCalls(hinst);
        HANDLE h = CreateThread(NULL, 0, mod_init_thread, NULL, 0, NULL);
        if (h) CloseHandle(h);
    } else if (reason == DLL_PROCESS_DETACH && reserved == NULL) {
        if (g_log) {
            fclose(g_log);
            g_log = NULL;
        }
    }
    return TRUE;
}
