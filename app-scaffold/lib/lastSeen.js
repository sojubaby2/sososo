"use client";

// lib/lastSeen.js
//
// [2026-12-29 신설] "지난번에 여기까지 봤어요" 줄 — 다시 들어왔을 때 어디부터 새 속보인지 한눈에.
//   화면을 떠날 때 맨 위 속보의 시각을 이 기기에 적어 두고, 10분 넘게 지나 돌아오면 그 시각을 돌려줍니다.
//   (잠깐 다른 창에 다녀온 정도로는 줄이 생기지 않게 10분)

import { useEffect, useRef, useState } from "react";

const KEY = "nm-last-seen";
const MIN_GAP = 10 * 60 * 1000;

export function useLastSeen(topTs) {
  const [seen, setSeen] = useState(0);
  const topRef = useRef(topTs);
  topRef.current = topTs;
  useEffect(() => {
    const load = () => {
      try {
        const v = JSON.parse(localStorage.getItem(KEY) || "null");
        if (v?.ts && Date.now() - v.at > MIN_GAP) setSeen(v.ts);
      } catch {
        // 저장소를 못 쓰면 줄만 안 보임
      }
    };
    const save = () => {
      const ts = Date.parse(topRef.current || "");
      if (!Number.isFinite(ts)) return;
      try {
        localStorage.setItem(KEY, JSON.stringify({ ts, at: Date.now() }));
      } catch {
        // 무시
      }
    };
    const onVis = () => (document.visibilityState === "hidden" ? save() : load());
    load();
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("pagehide", save);
    return () => {
      save();
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("pagehide", save);
    };
  }, []);
  return seen;
}

// 목록에서 줄을 그을 자리(그 번호의 속보 바로 위). 새 속보가 없거나 전부 새 속보면 -1
export function seenIndex(items, seen) {
  if (!seen) return -1;
  const i = items.findIndex((n) => Date.parse(n.ts || "") <= seen);
  return i > 0 ? i : -1;
}
