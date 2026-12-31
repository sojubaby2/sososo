"use client";

// components/NewsShare.js
//
// [2026-12-29 신설] 속보 한 건 공유 단추(PC·휴대폰 공용). 휴대폰은 기본 공유 창(카카오톡 등), PC는 글 + 링크 복사.
//   링크는 첫 번째 관련주의 종목 페이지 — 받은 사람이 눌렀을 때 그 종목 속보가 바로 보이게. 관련주가 없으면 홈.

import { useState } from "react";
import { Share2, Check } from "lucide-react";

const SITE = "https://newsmeme.co.kr";

export default function NewsShare({ text, stocks = [], us = [], region = null, className = "nb-share", size = 13 }) {
  const [done, setDone] = useState(false);
  async function share() {
    const names = stocks.slice(0, 3).map((s) => s.name).join(", ");
    const usNames = us.slice(0, 3).map((s) => `${s.n}(${s.t})`).join(", "); // [2026-12-30] 미국 관련주
    const body = `${region ? `[${region}] ` : ""}${text}${names ? `\n관련주: ${names}` : ""}${usNames ? `\n미국 관련주: ${usNames}` : ""}`;
    const url = stocks[0]?.code ? `${SITE}/stock/${stocks[0].code}` : `${SITE}/`;
    // PC의 공유 창은 카카오톡이 없어서 불편 → 손가락으로 쓰는 기기에서만 공유 창, PC는 복사
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title: "뉴스매매 속보", text: body, url });
      } catch {
        // 공유 창을 닫음
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(`${body}\n${url}`);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      window.prompt("아래 글을 복사하세요", `${body} ${url}`);
    }
  }
  return (
    <button type="button" className={className} onClick={share} aria-label="이 속보 공유하기">
      {done ? <Check size={size} aria-hidden="true" /> : <Share2 size={size} aria-hidden="true" />}
      {done ? "복사됐어요" : "공유"}
    </button>
  );
}
