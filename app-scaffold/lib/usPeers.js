// lib/usPeers.js
//
// [2026-12-30 신설] 한국 테마 → 이어지는 미국 종목(시세 없이 이름·티커만). 테마 페이지(app/themes/[theme])가 서버에서 씁니다.
//   자료: lib/usThemeData.json 의 kr(이어지는 한국 테마). ETF 묶음은 회사가 아니라서 뺍니다.
//   ★ 자료 파일이 커서 "use client" 화면에서는 부르지 말 것 — 화면 쪽은 /api/us-themes(lib/usThemesClient.js)를 씁니다.

import raw from "./usThemeData.json";

export function usPeersOf(krTheme) {
  return raw
    .filter((t) => !t.etf && t.kr.includes(krTheme))
    .map((t) => ({ theme: t.theme, desc: t.desc, stocks: t.stocks.map(([sym, name]) => ({ t: sym, n: name })) }));
}
