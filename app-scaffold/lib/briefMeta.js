// lib/briefMeta.js
//
// [2026-12-22 신설] 브리핑의 "이름표·날짜 글자·주소"만 모은 가벼운 파일.
//   왜: 화면 쪽 부품이 lib/briefs.js 를 직접 읽으면, 지금까지 쓴 브리핑 전부(31편, 650KB)가 방문자 휴대폰·PC로
//   통째로 내려갔습니다(홈과 테마주 모음). 브리핑이 날마다 늘어 점점 느려지는 구조였습니다.
//   ★ 규칙: "use client" 로 시작하는 파일(또는 그 파일이 부르는 부품)에서는 lib/briefs.js 를 절대 import 하지 말 것.
//     필요한 것은 이 파일에서 가져오고, 글 내용은 서버 쪽 페이지에서 골라 넘겨줍니다(홈: lib/briefLatest.js).

// 공포지수(VIX) 구간 — 시장에서 흔히 쓰는 눈금(절대 기준은 아님)
//   15 미만 안정 · 15~20 보통 · 20~30 불안 · 30 이상 공포
export function vixZone(v) {
  if (!Number.isFinite(v)) return null;
  if (v < 15) return { key: "calm", label: "안정" };
  if (v < 20) return { key: "normal", label: "보통" };
  if (v < 30) return { key: "alert", label: "불안" };
  return { key: "fear", label: "공포" };
}

// [2026-12-10] 장중(mid)·토요일(sat)·일요일(sun) 추가 — 재성님이 정한 자동 업로드 일정에 맞춤
export const KIND_LABEL = { pre: "장전 브리핑", mid: "장중 브리핑", close: "장마감 브리핑", sat: "주말 브리핑", sun: "주간 전망" };
// 같은 날 안에서의 순서(클수록 나중에 나온 글 → 목록에서 위)
export const KIND_ORDER = { pre: 1, mid: 2, close: 3, sat: 4, sun: 5 };

const WD = ["일", "월", "화", "수", "목", "금", "토"];
// "2026-12-09" → "12월 9일(수)"
export function briefDateText(iso) {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${WD[d.getUTCDay()]})`;
}

export const briefPath = (b) => `/briefing/${b.slug}`;
