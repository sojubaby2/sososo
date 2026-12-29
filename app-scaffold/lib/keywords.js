"use client";

// lib/keywords.js
//
// [2026-12-29 신설] 관심 키워드 — 종목이 아니라 "낱말"로 속보를 골라 봅니다(예: 유상증자, HBM, 전고체).
//   관심종목(lib/watchlist.js)과 똑같이 이 기기의 이 브라우저에만 저장됩니다(로그인 없음, 비용 0).
//   쓰는 곳: 홈 "관심" 칸·"내 관심종목" 거르기·화면 알림(app/HomeClient.js), 휴대폰 홈(components/MobileHome.js), 검색 창(components/StockSearch.js)

import { useCallback, useEffect, useState } from "react";

const KEY = "nm-keywords";
const EVENT = "newsmeme:keywords";
export const MAX_KEYWORDS = 20;

export const normText = (s) => String(s || "").replace(/\s+/g, "").toLowerCase();

export function readKeywords() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((k) => typeof k === "string" && k.trim()).slice(0, MAX_KEYWORDS) : [];
  } catch {
    return [];
  }
}

function write(list) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // 저장이 막힌 환경 — 이번 화면에서만 유지
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: list }));
}

// 담기 — 두 글자 이상, 같은 낱말은 한 번만. 담았으면 true
export function addKeyword(word) {
  const w = String(word || "").trim().slice(0, 20);
  if (normText(w).length < 2) return false;
  const list = readKeywords();
  if (list.some((k) => normText(k) === normText(w))) return false;
  write([w, ...list].slice(0, MAX_KEYWORDS));
  return true;
}

export function removeKeyword(word) {
  write(readKeywords().filter((k) => normText(k) !== normText(word)));
}

// 글(제목·요약)에 담아 둔 낱말이 들어 있으면 그 낱말, 없으면 null
export function matchKeyword(text, list) {
  if (!list?.length) return null;
  const t = normText(text);
  return list.find((k) => t.includes(normText(k))) || null;
}

export function useKeywords() {
  const [list, setList] = useState([]); // 처음엔 서버와 똑같이 빈 목록
  useEffect(() => {
    setList(readKeywords());
    const onChange = (e) => setList(Array.isArray(e.detail) ? e.detail : readKeywords());
    const onStorage = (e) => e.key === KEY && setList(readKeywords());
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const has = useCallback((w) => list.some((k) => normText(k) === normText(w)), [list]);
  return { list, has, add: addKeyword, remove: removeKeyword };
}
