"use client";

// components/LivePct.js
//
// [2026-11-04 신설] 종목 옆 등락률 한 칸 — 홈 속보 칩·관련 종목·관심종목이 같이 씀
//   재성님: "메인화면 종목 옆 등락률이 너무 딱딱하고, 안 뜰 때도 많고, F5를 눌러야 뜬다.
//            부드럽고 자연스럽게 못 바꾸나?"
//   바꾼 점:
//     · 숫자를 받는 중이면 빈칸 대신 은은하게 반짝이는 자리(뼈대)를 먼저 보여 줌 → 칸이 갑자기 튀어나오지 않음
//     · 숫자가 처음 들어올 때 살짝 떠오르며 나타남
//     · 1분마다 새 숫자가 들어와 값이 바뀌면 그 칸이 잠깐 빨강(오름)/파랑(내림)으로 반짝였다가 사라짐(증권 앱처럼)
//   value: 등락률(숫자) / pending: 아직 받는 중 / empty: 숫자가 없을 때 보일 글자(없으면 아무것도 안 보임)

import { useEffect, useRef, useState } from "react";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { SHOW_PRICES } from "../lib/priceMode"; // [2026-12-07] 시세 끄기

const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// [2026-12-07] 시세를 끈 동안(lib/priceMode.js SHOW_PRICES = false)에는 등락률 대신 "속보 N"을 보여 줍니다.
//   news: 그 종목에 오늘 걸린 속보 수(넘겨 주지 않은 자리는 아무것도 안 그림 — "—"도 안 나옴).
export default function LivePct({ value, pending = false, digits = 1, empty = null, icon = false, className = "", news = null }) {
  if (!SHOW_PRICES) {
    return isNum(news) && news > 0 ? (
      <span className={`lp lp-news ${className}`} title={`오늘 이 종목에 걸린 속보 ${news}건`}>
        속보 {news}
      </span>
    ) : null;
  }
  return <LivePctNumber value={value} pending={pending} digits={digits} empty={empty} icon={icon} className={className} />;
}

function LivePctNumber({ value, pending, digits, empty, icon, className }) {
  const has = isNum(value);
  const prev = useRef(value);
  const [flash, setFlash] = useState("");

  useEffect(() => {
    const p = prev.current;
    prev.current = value;
    if (!isNum(p) || !isNum(value) || p.toFixed(digits) === value.toFixed(digits)) return undefined;
    setFlash(value > p ? "lp-flash-up" : "lp-flash-down");
    const t = setTimeout(() => setFlash(""), 1300);
    return () => clearTimeout(t);
  }, [value, digits]);

  if (!has) {
    if (pending) return <span key="w" className={`lp lp-wait ${className}`} role="status" aria-label="시세 받는 중" />;
    return empty === null ? null : <span className={`mono lp flat ${className}`}>{empty}</span>;
  }

  const tone = value > 0 ? "up" : value < 0 ? "down" : "flat";
  const Icon = value > 0 ? TrendingUp : value < 0 ? TrendingDown : Minus;
  return (
    <span key="v" className={`mono lp lp-in ${tone} ${flash} ${className}`}>
      {icon && <Icon size={11} strokeWidth={2.5} aria-hidden="true" />}
      {value > 0 ? "+" : ""}
      {value.toFixed(digits)}%
    </span>
  );
}
