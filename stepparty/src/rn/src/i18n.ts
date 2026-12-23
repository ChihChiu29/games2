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

/** Complete Korean name fallback registry for all starters, exclusive pets, and banner pets. */
export const KO_PET_NAMES: Record<string, string> = {
  shiba: '시바견', cat: '삼색 고양이', bunny: '토끼', panda: '판다',
  duck: '아기 오리', frog: '개구리', bear: '곰돌이', penguin: '펭귄',
  cato_chalet: '눈모자 카토', cato_hoodie: '노란후드 고양이',
  corner_bear: '수줍은 백곰', corner_penguin: '오이 펭귄', corner_cutlet: '바삭 돈가스',
  corner_cat: '부끄럼 삼색냥', corner_dino: '아기 공룡', corner_shrimp: '새우튀김 꼬리',
  corner_boba: '파스텔 타피오카', corner_snail: '가짜 달팽이', corner_ghost: '깔끔한 꼬마유령',
  corner_sparrow: '통통 참새', corner_weed: '행운 새싹', corner_owl: '별빛 부엉이',
  push_classic: '통통 줄무늬냥', push_donut: '도넛 고양이', push_pizza: '피자 고양이',
  push_boba: '버블티 고양이', push_ramen: '라멘 고양이', push_gamer: '게이머 고양이',
  push_chef: '제빵사 고양이', push_strawberry: '딸기 고양이', push_mermaid: '인어 고양이',
  push_dino: '공룡 고양이', push_unicorn: '유니콘 고양이', push_dragon: '하늘용 고양이',
  santa_shiba: '산타 시바', santa_bunny: '루돌프 토끼', santa_cat: '요정 삼색냥',
  santa_panda: '눈사람 판다', santa_duck: '선물 아기오리', santa_frog: '트리 개구리',
  santa_bear: '사탕지팡이 곰', santa_penguin: '산타 펭귄', chii_mochi: '모찌 뽀짝이',
  chii_bluecat: '파란귀 고양이', chii_usagi: '버터 활력토끼', chii_momonga: '폭신 날다람쥐',
  chii_otter: '망토 해달', chii_chestnut: '밤만주', chii_shisa: '폭신 시사', chii_pajama: '민트 파자마',
};

export function petDisplayName(
  lang: AppLang | string | undefined,
  pet: { id: string; nameEn?: string; nameZh?: string; nameKo?: string; label?: string; labelEn?: string; labelKo?: string },
): string {
  if (lang === 'zh') return pet.nameZh || pet.label || pet.nameEn || pet.id;
  if (lang === 'ko') return pet.nameKo || pet.labelKo || KO_PET_NAMES[pet.id] || pet.nameEn || pet.labelEn || pet.label || pet.id;
  return pet.nameEn || pet.labelEn || pet.label || pet.id;
}

export function foodDisplayName(
  lang: AppLang | string | undefined,
  food: { nameEn: string; nameZh: string; nameKo?: string },
): string {
  if (lang === 'zh') return food.nameZh;
  if (lang === 'ko') return food.nameKo || food.nameEn;
  return food.nameEn;
}
