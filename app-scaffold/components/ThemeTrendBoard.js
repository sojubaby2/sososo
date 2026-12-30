"use client";

// components/ThemeTrendBoard.js
//
// [2026-12-07 신설] 테마별 종목정리 화면 맨 위 "요즘 뜨는 테마 순위"
//   재성님: "1,2,3번 먼저" 중 3번. 우리 속보에서 차지하는 비중이 늘어난 테마 / 줄어든 테마(lib/themeTrend.js).
//   주가 자료가 아니라 "속보가 얼마나 몰리는지"로 매긴 순위입니다.
//   처음에는 2~3일씩 비교하고, 날짜가 쌓이면(2주) 저절로 "이번 주 vs 지난주"로 바뀝니다.

import Link from "next/link";
import { useEffect, useState } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";
import { themePath } from "../lib/themeSlug";
import { Spark, SparkLegend } from "./NoPricePanels";

export default function ThemeTrendBoard() {
  const [t, setT] = useState(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/theme-trend")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => alive && setT(j))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const risers = (t?.risers || []).slice(0, 10);
  if (!risers.length) return null;
  const fallers = (t?.fallers || []).slice(0, 5);
  return (
    <section className="panel tt-board" aria-label="요즘 뜨는 테마 순위">
      <div className="tt-head">
        <h2 className="tt-title">
          <TrendingUp size={16} aria-hidden="true" /> 요즘 뜨는 테마 순위
        </h2>
        <p className="tt-sub">
          {t.label} 속보 {t.total}건 중 각 테마가 차지한 비중{t.hasPrev ? ` · ${t.prevLabel}${/일$/.test(t.prevLabel) ? "과" : "와"} 비교` : ""} · 주가가 아니라 뉴스가 몰리는 정도입니다
        </p>
      </div>
      <ol className="tt-grid">
        {risers.map((r, i) => (
          <li key={r.theme}>
            <Link href={themePath(r.theme)} className="tt-card" title={`${r.theme} 관련주·속보 보기`}>
              <span className="tt-rank mono">{i + 1}</span>
              <span className="tt-body">
                <b>{r.theme}</b>
                <span className="tt-meta">
                  속보 {r.cur}건 · 비중 {r.curShare}%{t.hasPrev ? (r.isNew ? " · 새로 등장" : ` (${r.prevShare}%에서)`) : ""}
                </span>
              </span>
              <Spark values={r.spark} dates={t.sparkDates} />
              {t.hasPrev && <span className="tt-delta mono">{r.isNew ? "NEW" : `+${r.delta}%p`}</span>}
            </Link>
          </li>
        ))}
      </ol>
      {/* [2026-12-07] 막대 그림 읽는 법 */}
      <SparkLegend days={(risers[0]?.spark || []).length} />
      {fallers.length > 0 && (
        <p className="tt-fall">
          <TrendingDown size={13} aria-hidden="true" /> <b>식는 테마</b>
          {fallers.map((r) => (
            <Link key={r.theme} href={themePath(r.theme)} className="tt-fall-chip">
              {r.theme} <span className="mono">{r.delta}%p</span>
            </Link>
          ))}
        </p>
      )}
    </section>
  );
}
