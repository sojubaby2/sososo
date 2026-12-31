"use client";

// components/UsStocks.js
//
// [2026-12-30 신설] 속보에 붙는 미국 종목 칩. 한국 종목 칩과 같은 줄·같은 모양이라 따로 떨어져 보이지 않습니다.
//   재성님: "복잡한 버튼 추가하고 그런건 별로고 … 부자연스러운거 없이, 자연스럽게 화면에 녹아들 수 있도록"
//   · 종목코드 자리에 티커(NVDA)가 보입니다. 누르면 관련주 화면의 그 미국 테마가 열립니다.
//   · 미국 뉴스는 미국 종목이 앞, 국내 뉴스는 한국 종목이 앞(뉴스의 주인공이 먼저 보이게) — usFirst()
//   list: [{ t: 티커, n: 이름, th: 미국 테마 }] — lib/usMatch.js 가 붙임

import { usThemePath } from "../lib/slugify";

export const usFirst = (n) => Boolean(n?.region);
export const usHref = (s) => usThemePath(s.th); // [2026-12-31] 미국 테마 전용 페이지로

export default function UsChips({ list, className = "chip", mobile = false }) {
  if (!list?.length) return null;
  return list.map((s) => (
    <a key={s.t} href={usHref(s)} className={`${className} us-chip`} title={`${s.n} · ${s.th} 관련주 보기`}>
      {mobile ? <b>{s.n}</b> : <span style={{ fontWeight: 500 }}>{s.n}</span>}
      <span className="code">{s.t}</span>
    </a>
  ));
}
