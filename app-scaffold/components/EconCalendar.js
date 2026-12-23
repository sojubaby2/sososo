"use client";

// components/EconCalendar.js
//
// [2026-12-07 신설] 경제 캘린더 화면(app/calendar)의 움직이는 부분
//   ① 다음 주요 발표까지 남은 시간(1초마다 줄어듦) — lib/econEvents.js에 적어 둔 발표 목록으로 계산
//   ② 꼭 챙길 발표 목록(앞으로 90일)
//   ③ 트레이딩뷰 경제 캘린더 위젯 — 전 세계 지표의 예상·실제·이전 값
//      트레이딩뷰가 자기 화면을 끼워 넣어 보여 주는 것이라, 우리 서버는 숫자를 받지도 저장하지도 않습니다.
//      조건: 위젯 아래 트레이딩뷰 표시·링크를 지우지 않기.

import { useEffect, useMemo, useRef, useState } from "react";
import { Flame, CalendarClock } from "lucide-react";
import { upcomingEconEvents, kstParts } from "../lib/econEvents";

const FLAG = { US: "미국", KR: "한국" }; // [2026-12-22] 국기 그림은 윈도우에서 "us"·"kr" 글자로 깨져 보여 뺌
const pad = (n) => String(n).padStart(2, "0");

function useTick(ms = 1000) {
  const [now, setNow] = useState(null); // 서버가 만든 첫 화면과 어긋나지 않게, 브라우저에서 켜진 뒤에만 시각을 씀
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function dayWord(ts, now) {
  const a = kstParts(ts).iso;
  const b = kstParts(now).iso;
  const n = Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
  return n === 0 ? "오늘" : n === 1 ? "내일" : n === 2 ? "모레" : `${n}일 뒤`;
}

export function NextEventCard() {
  const now = useTick(1000);
  const next = useMemo(() => (now ? upcomingEconEvents(now, 120)[0] : null), [now && Math.floor(now / 60000)]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return <section className="panel ec-next ec-skel" aria-hidden="true" />;
  if (!next) return null;
  const left = Math.max(0, next.ts - now);
  const days = Math.floor(left / 86400000);
  const h = Math.floor((left % 86400000) / 3600000);
  const m = Math.floor((left % 3600000) / 60000);
  const s = Math.floor((left % 60000) / 1000);
  const p = kstParts(next.ts);
  return (
    <section className="panel ec-next" aria-label="다음 주요 발표">
      <div className="ec-next-main">
        <p className="ec-next-top">
          <span className="ec-chip-next">NEXT</span>
          <span className="ec-flag">{FLAG[next.country] || next.country}</span>
          <b>
            {dayWord(next.ts, now)} {p.hm}
          </b>
          <span className="mono ec-next-date">{p.md}</span>
          {next.level >= 3 && (
            <span className="ec-hot">
              <Flame size={13} aria-hidden="true" /> 최고
            </span>
          )}
        </p>
        <h2 className="ec-next-title">{next.title}</h2>
        {next.note && <p className="ec-next-note">{next.note}</p>}
      </div>
      <div className="ec-count" role="timer" aria-label="발표까지 남은 시간">
        <span className="ec-count-label">발표까지</span>
        <div className="ec-count-row">
          {days > 0 && (
            <>
              <span className="ec-digit">
                <b className="mono">{days}</b>
                <small>일</small>
              </span>
              <i>:</i>
            </>
          )}
          <span className="ec-digit">
            <b className="mono">{pad(h)}</b>
            <small>시간</small>
          </span>
          <i>:</i>
          <span className="ec-digit">
            <b className="mono">{pad(m)}</b>
            <small>분</small>
          </span>
          <i>:</i>
          <span className="ec-digit">
            <b className="mono">{pad(s)}</b>
            <small>초</small>
          </span>
        </div>
      </div>
    </section>
  );
}

export function KeyEventList({ days = 90 }) {
  const now = useTick(60000);
  const rows = useMemo(() => (now ? upcomingEconEvents(now, days) : []), [now, days]);
  if (!now) return <div className="ec-skel" style={{ minHeight: 200 }} aria-hidden="true" />;
  if (!rows.length) return <p className="stock-text muted">앞으로 {days}일 안에 적어 둔 주요 발표가 없습니다.</p>;
  let lastDay = "";
  return (
    <ul className="ec-list">
      {rows.map((e) => {
        const p = kstParts(e.ts);
        const head = p.iso !== lastDay;
        lastDay = p.iso;
        return (
          <li key={e.key} className={head ? "ec-row ec-row-head" : "ec-row"}>
            <span className="ec-row-day">
              {head && (
                <>
                  <b className="mono">{p.md}</b>
                  <small>{dayWord(e.ts, now)}</small>
                </>
              )}
            </span>
            <span className="ec-row-time mono">{p.hm}</span>
            <span className="ec-row-body">
              <span className="ec-flag">{FLAG[e.country] || e.country}</span>
              <b>{e.title}</b>
              {e.note && <small>{e.note}</small>}
            </span>
            <span className={`ec-level lv${e.level}`}>{e.level >= 3 ? "최고" : "중요"}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function TvEconCalendar() {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || box.dataset.done) return undefined;
    box.dataset.done = "1";
    const dark = document.documentElement.getAttribute("data-theme") !== "light";
    const s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-events.js";
    s.async = true;
    s.innerHTML = JSON.stringify({
      colorTheme: dark ? "dark" : "light",
      isTransparent: true,
      width: "100%",
      height: 720,
      locale: "kr",
      importanceFilter: "0,1", // 보통 이상
      countryFilter: "kr,us,cn,jp,eu",
    });
    box.appendChild(s);
    return undefined;
  }, []);
  return (
    <div className="tradingview-widget-container ec-tv" ref={ref}>
      <div className="tradingview-widget-container__widget" />
      <div className="tradingview-widget-copyright ec-tv-copy">
        <a href="https://kr.tradingview.com/economic-calendar/" rel="noopener nofollow" target="_blank">
          경제 지표 일정 · 트레이딩뷰 제공
        </a>
      </div>
    </div>
  );
}

export function CalendarTitleIcon() {
  return <CalendarClock size={20} aria-hidden="true" />;
}
