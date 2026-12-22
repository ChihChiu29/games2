export type AppLang = 'en' | 'zh' | 'ko';

/**
 * Centralized 3-language helper (EN / ZH-TW / KO) per design.md §5.
 * Cleanly avoids nested ternary sprawl across tabs and dialogs.
 */
export function t3(lang: AppLang | string | undefined, en: string, zh: string, ko: string): string {
  if (lang === 'zh') return zh;
  if (lang === 'ko') return ko;
  return en;
}

/** Label shown on the GlobalHeader language toggle pill (indicates current language). */
export function langButtonLabel(lang: AppLang | string | undefined): string {
  if (lang === 'zh') return '中文';
  if (lang === 'ko') return '한국어';
  return 'EN';
}
