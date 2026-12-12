"use client";
// components/BriefNew.js
//
// [2026-12-10 신설] 브리핑 "새 글" 표시 조각 — 재성님: "브리핑에 새 글 올라오면 표시 좀 나게 해"
//   · BriefSeenMark : 가장 최근 브리핑을 열어 본 순간 "읽음"으로 적어 둠(화면에는 아무것도 안 그림)
//   · BriefNewTag   : 오늘 올라온 글 옆의 빨간 NEW 딱지(목록·글 머리)
//   · NavNewDot     : 메뉴 "브리핑" 옆 빨간 점(아직 안 읽은 새 글이 있을 때만)
// 읽음 여부는 방문자 기기 안에만 저장합니다(lib/briefSeen.js).
import { useEffect, useState } from "react";
import { markBriefSeen, useBriefUnseen } from "../lib/briefSeen";

const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

export function BriefSeenMark({ slug }) {
  useEffect(() => {
    markBriefSeen(slug);
  }, [slug]);
  return null;
}

export function BriefNewTag({ date }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(date === kstToday());
  }, [date]);
  return on ? <span className="bf-new">NEW</span> : null;
}

export function NavNewDot({ slug }) {
  const unseen = useBriefUnseen(slug);
  return unseen ? <span className="nav-newdot" role="img" aria-label="새 브리핑" title="새 브리핑이 올라왔어요" /> : null;
}
