"use client";
// lib/briefSeen.js
//
// [2026-12-10 신설] "새 브리핑이 올라왔는지" 표시 — 재성님: "브리핑에 새 글 올라오면 표시 좀 나게 해"
//   브리핑이 하루 세 번 자동으로 올라오는데, 메뉴에는 아무 표시가 없어 올라온 줄 모르고 지나쳤습니다.
//   방문자가 마지막으로 읽은 브리핑을 "그 사람 기기 안에만" 적어 두고(localStorage — 서버로 보내지 않음),
//   그보다 새 글이 있으면 메뉴의 "브리핑" 옆에 빨간 점, 홈 화면 브리핑 칸에 NEW를 붙입니다.
//   새 글을 열어 보면 그 자리에서 표시가 사라집니다.
import { useEffect, useState } from "react";

const KEY = "nm:brief-seen";
const EVT = "nm-brief-seen";

function readSeen() {
  try {
    return window.localStorage.getItem(KEY) || "";
  } catch {
    return ""; // 저장이 막힌 브라우저(사생활 보호 모드 등) — 표시만 계속 보일 뿐 다른 문제는 없음
  }
}

// 이 브리핑을 읽었다고 적어 둠
export function markBriefSeen(slug) {
  if (!slug) return;
  try {
    window.localStorage.setItem(KEY, slug);
    window.dispatchEvent(new Event(EVT));
  } catch {
    // 적어 두지 못해도 그냥 넘어감
  }
}

// 아직 안 읽은 새 브리핑인지(slug = 가장 최근 브리핑의 주소 이름). 화면이 처음 그려질 때는 항상 false(깜빡임 방지).
export function useBriefUnseen(slug) {
  const [unseen, setUnseen] = useState(false);
  useEffect(() => {
    if (!slug) {
      setUnseen(false);
      return undefined;
    }
    const check = () => setUnseen(readSeen() !== slug);
    check();
    window.addEventListener(EVT, check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener(EVT, check);
      window.removeEventListener("storage", check);
    };
  }, [slug]);
  return unseen;
}
