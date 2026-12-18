"use client";
// components/StockNewsList.js
//
// [2026-12-18 신설] 종목 화면의 "이 종목이 걸린 최근 속보" 목록 — 들어온 순간 최신 속보로 맞춥니다.
//
// 왜 필요한가(재성님이 전해 준 점검): "LS ELECTRIC 페이지 최근 속보에 방금 09:48 기사가 안 보였고 08:08 기사가 맨 위였어요."
//   종목 화면은 비용을 아끼려고 "미리 만들어 둔 화면"을 보여 줍니다(10분 저장 + 속보 5분 저장).
//   그런데 한동안 아무도 안 들어온 종목은, 다음 방문자가 "마지막으로 만들어 둔 옛 화면"을 먼저 보게 됩니다
//   (그 방문을 계기로 뒤에서 새로 만들지만, 그 사람 눈에는 옛 목록). 그래서 1~2시간 전 속보가 맨 위로 보였습니다.
//
// 고친 방법: 화면이 뜬 직후 방문자 브라우저가 속보 목록을 한 번 받아(이 종목 것만 골라) 목록을 바꿔 끼웁니다.
//   · 받는 주소는 테마 화면·종목 검색이 이미 쓰는 것과 똑같은 /api/feed?limit=250 — 방문자가 몇 명이든
//     8초에 한 번만 저장소(Redis)를 읽도록 묶여 있어, 읽기 비용이 늘지 않습니다.
//   · 못 받아오면 처음에 있던 목록을 그대로 둡니다. 검색엔진은 예전처럼 서버가 넣어 준 목록을 읽습니다.
import { useEffect, useState } from "react";
import Link from "next/link";
import { newsForStock, kstDateTimeText } from "../lib/recentFeed";
import { decodeEntities } from "../lib/decodeEntities";

export default function StockNewsList({ code, initial = [] }) {
  const [news, setNews] = useState(initial);

  useEffect(() => {
    let alive = true;
    fetch("/api/feed?limit=250")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !Array.isArray(d?.items)) return;
        const fresh = newsForStock(d.items, code, 20);
        if (!fresh.length) return; // 최근 목록에 이 종목이 없으면 처음 목록을 그대로 둠
        // 새로 받은 목록 + 처음 목록에만 있던 예전 것(받은 목록보다 오래된 것)을 이어 붙임
        const seen = new Set(fresh.map((n) => n.id));
        const merged = [...fresh, ...initial.filter((n) => !seen.has(n.id))].slice(0, 20);
        setNews(merged);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  if (news.length === 0) {
    return (
      <p className="stock-text muted">
        최근 며칠 사이 이 종목이 걸린 속보가 없습니다. 새 속보가 들어오면 <Link href="/">홈 실시간 속보</Link>에 먼저 뜹니다.
      </p>
    );
  }
  return (
    <ul className="stock-news">
      {news.map((n) => (
        <li key={n.id}>
          <a href={n.link} target="_blank" rel="noopener noreferrer" className="stock-news-title">
            {decodeEntities(n.title)}
          </a>
          <div className="stock-news-meta">
            <span className="mono">{kstDateTimeText(n.pubDate)}</span>
            {n.keyword && <span>{n.keyword}</span>}
            {n.catalyst && <span className="stock-bad">악재: {n.catalyst}</span>}
          </div>
          {n.reason && <p className="stock-news-reason">매칭 이유: {n.reason}</p>}
        </li>
      ))}
    </ul>
  );
}
