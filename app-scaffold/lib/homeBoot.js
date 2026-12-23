"use client";
// lib/homeBoot.js
//
// [2026-12-22 신설] 서버가 홈 화면을 만든 시각과 최신 브리핑 한 칸을 화면 부품들에 나눠 줍니다.
//   왜 시각이 필요한가: 홈은 미리 만들어 둔 화면(최대 60초, 한산하면 더 오래된 것)을 먼저 보여 줍니다.
//   그런데 "55분 전"을 방문자 브라우저가 자기 시계로 다시 계산해 "56분 전"이 되면, 처음 받은 글자와 달라서
//   화면 전체를 버리고 처음부터 다시 그렸습니다(깜빡임·느려짐). 첫 화면은 서버와 같은 시각으로 그리고,
//   뜬 직후 진짜 지금 시각으로 바꿉니다.
import { createContext, useContext, useEffect, useState } from "react";

export const HomeBoot = createContext({ now: 0, brief: null });

export function useNow(everyMs = 30000) {
  const boot = useContext(HomeBoot);
  const [now, setNow] = useState(() => boot.now || Date.now());
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}
