// lib/slugify.js
//
// [2026-12-31 신설] 이름 → 주소 조각. 테마 자료를 안 물고 있는 가벼운 파일이라 화면 쪽("use client")에서도 써도 됩니다.
//   lib/themeSlug.js 의 규칙과 같습니다(괄호·빗금·가운뎃점·띄어쓰기 → "-").
export function slugify(name) {
  return String(name || "")
    .normalize("NFC")
    .replace(/[()\/·,\s&+]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
export const usThemePath = (theme) => `/themes/us/${slugify(theme)}`;
