// lib/themeSlug.js
//
// [2026-12-04 신설] 테마 이름 ↔ 테마 전용 페이지 주소
//
// 재성님: "네이버 AI 브리핑에 '로봇 관련주', '로봇 테마주' 검색 때 뉴스매매가 나오게 하고 싶다"
//   → 테마마다 자기 주소를 가진 페이지(app/themes/[theme]/page.js)를 만들었고,
//     그 주소를 만드는 규칙을 이 파일 한 곳에 모았습니다.
//
// 규칙: 테마 이름에서 괄호·빗금·가운뎃점·띄어쓰기를 "-"로 바꿉니다.
//   로봇                       → /themes/로봇
//   반도체(장비/본딩·TC본더)   → /themes/반도체-장비-본딩-TC본더
//   빗금(/)은 주소에서 "폴더 구분"으로 읽히기 때문에 그대로 두면 페이지를 못 찾습니다.
//
// 새 테마를 lib/themeData.json에 추가하면 주소·사이트맵·링크가 전부 자동으로 따라옵니다.

import raw from "./themeData.json";

export function slugOfTheme(theme) {
  return String(theme || "")
    .normalize("NFC")
    .replace(/[()\/·,\s&+]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const SLUG_TO_THEME = new Map();
const THEME_TO_SLUG = new Map();
for (const row of raw) {
  if (THEME_TO_SLUG.has(row.theme)) continue;
  const slug = slugOfTheme(row.theme);
  if (!slug || SLUG_TO_THEME.has(slug)) continue; // 혹시 주소가 겹치면 먼저 나온 테마가 차지
  SLUG_TO_THEME.set(slug, row.theme);
  THEME_TO_SLUG.set(row.theme, slug);
}

// 주소 조각 → 테마 이름 (없으면 null)
export function themeFromSlug(slug) {
  return SLUG_TO_THEME.get(String(slug || "").normalize("NFC")) || null;
}

// 테마 이름 → 전용 페이지 주소. 주소가 없는 테마(없는 이름)는 테마 목록 화면으로 보냄.
export function themePath(theme) {
  const slug = THEME_TO_SLUG.get(theme);
  return slug ? `/themes/${slug}` : "/themes";
}

// 사이트맵용 — 전용 페이지가 있는 모든 테마의 주소 조각
export function allThemeSlugs() {
  return [...SLUG_TO_THEME.keys()];
}

// 검색어로 쓰는 이름: "방산주"·"대북주"는 뒤에 "관련주"를 붙이면 "방산주 관련주"가 되어 어색하므로 "주"를 뗍니다.
export function themeKeyword(theme) {
  const t = String(theme || "");
  return /[가-힣]주$/.test(t) && t.length >= 3 ? t.slice(0, -1) : t;
}
