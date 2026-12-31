// lib/themeNotes.js
//
// [2026-12-31 신설] 테마 설명과 "왜 관련주인가" 한 줄 — 재성님: "252개 그냥 한번에 해 미국주식까지 걍 다 해버려"
//   · 한국: lib/themeNotes.json   { 테마: { d: 설명, k: 어떤 뉴스에 움직이나, r: { 종목코드: 이유 } } }
//   · 미국: lib/usThemeNotes.json { 테마: { d: 설명, r: { 티커: 이유 } } }
//   거래소에 등록된 회사별 주요 제품을 근거로 썼습니다. 사업으로 연결이 확인되지 않는 종목은 그렇다고 적었습니다.
//
//   새 종목·새 테마를 lib/themeData.json 에 넣고 여기 안 적어도 화면은 그대로 뜹니다(이유 칸만 비어 있음).
//   ★ 자료가 커서(약 300KB) "use client" 화면에서는 부르지 말 것.

import kr from "./themeNotes.json";
import us from "./usThemeNotes.json";

const EMPTY = { d: "", k: "", r: {} };
export const themeNote = (theme) => kr[theme] || EMPTY;
export const usThemeNote = (theme) => us[theme] || EMPTY;
export const reasonOf = (theme, code) => kr[theme]?.r?.[code] || "";
