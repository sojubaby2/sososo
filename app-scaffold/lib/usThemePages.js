// lib/usThemePages.js
//
// [2026-12-31 신설] 미국 테마 전용 페이지(/themes/us/…)의 목록과 주소. 서버에서만 씁니다(자료가 커서).
import raw from "./usThemeData.json";
import { slugify } from "./slugify";

const BY_SLUG = new Map();
for (const t of raw) {
  const slug = slugify(t.theme);
  if (slug && !BY_SLUG.has(slug)) BY_SLUG.set(slug, { ...t, stocks: t.stocks.map(([sym, name]) => ({ t: sym, n: name })) });
}
export const usThemeFromSlug = (slug) => BY_SLUG.get(String(slug || "").normalize("NFC")) || null;
export const allUsThemeSlugs = () => [...BY_SLUG.keys()];
export const allUsThemePages = () => [...BY_SLUG.values()];
