"use client";

// components/NoPricePanels.js
//
// [2026-12-07 신설] 시세를 뺀 자리를 채우는 칸들 — 재성님: "시세 일단 다 빼고 그 자리 채워봐"
//   (왜 뺐는지는 lib/priceMode.js 맨 위 설명 참고)
//
// 여기 있는 칸은 가격 자료를 한 줄도 쓰지 않습니다. 재료는 세 가지뿐입니다.
//   1) 우리 속보(이미 홈 화면이 들고 있는 목록)           → 뉴스지도
//   2) 금융감독원 DART 공시(이미 있는 /api/disclosures)   → 오늘 주요 공시, 이번 주 일정
//   3) 금융감독원 DART 공모주 일정(이미 있는 /api/ipo)    → 이번 주 일정
//   + 선물·옵션 만기일은 달력 계산(매달 둘째 목요일, 3·6·9·12월은 동시 만기)
//   + 해외 시세는 트레이딩뷰 위젯(트레이딩뷰가 자기 화면을 끼워 넣어 보여 주는 것 — 우리가 숫자를 받지 않음)
//
// 비용: 새로 드는 것 없음. 공시·공모주 주소는 이미 다른 메뉴가 쓰던 것이고 서버가 저장해 둔 것을 돌려줍니다.
//
// 내보내는 것
//   NewsHeatPanel   — 뉴스지도(테마별 속보 수, 한 시간 전과 비교)
//   DisclosurePanel — 오늘 주요 공시(수주·자사주·증자·실적·최대주주 변경 등)
//   SchedulePanel   — 이번 주 투자 일정(청약·공시 일정·만기일)
//   TvTicker        — 해외 지수·환율·코인 띠(트레이딩뷰 위젯)
//   TrendPanel      — [2026-12-07] 요즘 뜨는 테마(속보에서 차지하는 비중이 늘어난 테마)
//   InsiderPanel    — [2026-12-07] 내부자 매수 종목(임원·대주주 신고)
//   MobileNoPrice   — 휴대폰 "시장" 탭에서 위 칸들을 차례로 보여 줌

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Flame, FileText, CalendarDays, TrendingUp, UserCheck } from "lucide-react";
import { upcomingEconEvents, kstParts } from "../lib/econEvents";
import { sortedBriefs, KIND_LABEL, briefDateText, briefPath } from "../lib/briefs"; // [2026-12-09] 직접 쓴 브리핑
import { useBriefUnseen } from "../lib/briefSeen"; // [2026-12-10] 안 읽은 새 브리핑 표시
import { summaryLine, summaryTone, summaryWeight } from "../lib/discSummary";
import { groupByCompany } from "../lib/insiderView";
import { themePath } from "../lib/themeSlug";
import { SpotPanel, Count } from "./FxBits"; // [2026-12-12] 영상 속 부품(마우스 따라 빛나는 카드 · 올라가는 숫자)

const HOUR = 60 * 60 * 1000;
const KST = 9 * HOUR;
const kstIso = (ms) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];
const mdText = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${WEEKDAY[d.getUTCDay()]}`;
};

function useNow(everyMs = 60000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

// ─────────────────────────────────────────────────────────────
// 1) 뉴스지도
//   최근 1시간에 테마별로 속보가 몇 건 들어왔는지, 그 앞 1시간보다 늘었는지 줄었는지.
//   최근 1시간에 속보가 너무 적으면(밤·주말) "오늘" 기준으로, 오늘도 없으면 최근 24시간 → 최근 3일로 넓혀 보여 줍니다.
//   색은 가격의 빨강·파랑이 아니라 호박색 한 가지 — 진할수록 속보가 많은 테마.
// ─────────────────────────────────────────────────────────────
const HEAT_MAX = 9;

export function heatRows(items, now) {
  const tsOf = (n) => Date.parse(n?.ts || "");
  const count = (from, to) => {
    const m = new Map();
    let total = 0;
    for (const n of items || []) {
      const t = tsOf(n);
      if (!Number.isFinite(t) || t < from || t >= to) continue;
      total++;
      for (const th of n.themes || []) m.set(th, (m.get(th) || 0) + 1);
    }
    return { m, total };
  };
  const cur = count(now - HOUR, now + 60000);
  const hourly = cur.m.size >= 3;
  if (hourly) {
    const prev = count(now - 2 * HOUR, now - HOUR);
    const rows = [...cur.m.entries()].map(([theme, c]) => ({ theme, count: c, diff: c - (prev.m.get(theme) || 0) }));
    rows.sort((a, b) => b.count - a.count || b.diff - a.diff);
    return { scope: "최근 1시간", hourly: true, total: cur.total, rows: rows.slice(0, HEAT_MAX) };
  }
  const today = kstIso(now);
  const start = Date.parse(`${today}T00:00:00+09:00`);
  const day = count(start, now + 60000);
  const rows = [...day.m.entries()].map(([theme, c]) => ({ theme, count: c, diff: null }));
  rows.sort((a, b) => b.count - a.count);
  if (rows.length) return { scope: "오늘", hourly: false, total: day.total, rows: rows.slice(0, HEAT_MAX) };
  // [2026-12-13] 재성님: "뉴스지도가 사라짐" — 자정이 지나 "오늘" 속보가 아직 0건이면 칸이 통째로 숨겨지던 문제.
  //   오늘 것이 없으면 최근 24시간, 그것도 없으면(주말·연휴) 최근 3일 기준으로 넓혀서 칸이 비지 않게 합니다.
  for (const [hours, scope] of [[24, "최근 24시간"], [72, "최근 3일"]]) {
    const wide = count(now - hours * HOUR, now + 60000);
    if (!wide.m.size) continue;
    const wideRows = [...wide.m.entries()].map(([theme, c]) => ({ theme, count: c, diff: null }));
    wideRows.sort((x, y) => y.count - x.count);
    return { scope, hourly: false, total: wide.total, rows: wideRows.slice(0, HEAT_MAX) };
  }
  return { scope: "오늘", hourly: false, total: 0, rows: [] };
}

export function NewsHeatPanel({ items, activeTheme = null, onPick }) {
  const now = useNow();
  const heat = useMemo(() => heatRows(items, now), [items, now]);
  if (!heat.rows.length) return null;
  const top = heat.rows[0].count || 1;
  const level = (c) => (c >= top * 0.75 ? 4 : c >= top * 0.5 ? 3 : c >= top * 0.25 ? 2 : 1);
  const diffText = (d) => (d === null ? "" : d > 0 ? `+${d}` : d < 0 ? `${d}` : "같음");
  return (
    <SpotPanel className="np-panel" label="뉴스지도">
      <div className="np-head">
        <h2 className="np-title">
          <Flame size={13} className="np-ico" aria-hidden="true" /> 뉴스지도
        </h2>
        <Link href="/themes" className="np-more">
          전체 테마 →
        </Link>
      </div>
      <p className="np-sub">
        {heat.scope} 테마별 속보 수{heat.hourly ? " · 뒤 숫자는 1시간 전과 비교" : ""}
      </p>
      <div className="np-heat">
        {heat.rows.map((r) => (
          <button
            key={r.theme}
            type="button"
            className={`np-tile lv${level(r.count)}`}
            aria-pressed={activeTheme === r.theme}
            onClick={() => onPick && onPick(r.theme)}
            title={`${r.theme} 속보만 보기`}
          >
            <span className="np-tile-name">{r.theme}</span>
            <span className="np-tile-num">
              <b className="mono"><Count value={r.count} /></b>
              <small>건{r.diff !== null ? ` · ${diffText(r.diff)}` : ""}</small>
            </span>
          </button>
        ))}
      </div>
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 1-2) 지금 뉴스 많은 종목 — 뉴스지도 자리에 대신 들어간 칸
//   [2026-12-14] 재성님: "뉴스지도 대신 넣을 만한 거 추천해봐" → "1번 해봐"(지금 뉴스 많은 종목)
//   테마 대신 "종목"으로: 최근 3시간 속보에 가장 많이 나온 종목 순위와 그 종목의 가장 최근 제목 한 줄.
//   누르면 속보 목록이 그 종목 것만 남고(한 번 더 누르면 풀림), 오른쪽 › 는 종목 화면으로 갑니다.
//   주가·등락률은 쓰지 않습니다(시세를 끈 상태). 이미 홈 화면이 들고 있는 속보만 세므로 추가 비용이 없습니다.
//   속보가 뜸한 시간(밤·주말)에는 오늘 → 최근 24시간 → 최근 3일로 넓혀 칸이 비지 않게 합니다.
//   뉴스지도(NewsHeatPanel)는 지우지 않고 남겨 두었습니다 — 되돌리려면 홈 화면에서 이 칸 대신 그 칸을 부르면 됩니다.
// ─────────────────────────────────────────────────────────────
const HOT_MAX = 7;

export function hotStockRows(items, now) {
  const tsOf = (n) => Date.parse(n?.ts || "");
  const count = (from) => {
    const m = new Map();
    for (const n of items || []) {
      const t = tsOf(n);
      if (!Number.isFinite(t) || t < from || t > now + 60000) continue;
      const seen = new Set();
      for (const s of n.stocks || []) {
        // "시장 추정"으로만 엮인 종목은 세지 않음(기사에 직접 나온 종목만)
        if (!s?.name || s.confidence === "rumor" || seen.has(s.name)) continue;
        seen.add(s.name);
        const row = m.get(s.name) || { name: s.name, code: s.code || "", count: 0, lastTs: 0, lastTitle: "" };
        row.count++;
        if (!row.code && s.code) row.code = s.code;
        if (t > row.lastTs) {
          row.lastTs = t;
          row.lastTitle = n.headline || n.title || "";
        }
        m.set(s.name, row);
      }
    }
    return [...m.values()].sort((a, b) => b.count - a.count || b.lastTs - a.lastTs);
  };
  const today0 = Date.parse(`${kstIso(now)}T00:00:00+09:00`);
  const steps = [
    [now - 3 * HOUR, "최근 3시간", 4],
    [today0, "오늘", 3],
    [now - 24 * HOUR, "최근 24시간", 1],
    [now - 72 * HOUR, "최근 3일", 1],
  ];
  for (const [from, scope, need] of steps) {
    const rows = count(from);
    if (rows.length >= need) return { scope, rows: rows.slice(0, HOT_MAX) };
  }
  return { scope: "오늘", rows: [] };
}

const agoText = (ts, now) => {
  const m = Math.max(0, Math.round((now - ts) / 60000));
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  if (m < 60 * 24) return `${Math.floor(m / 60)}시간 전`;
  return `${Math.floor(m / 1440)}일 전`;
};

export function HotStocksPanel({ items, activeStock = null, onPick }) {
  const now = useNow();
  const hot = useMemo(() => hotStockRows(items, now), [items, now]);
  if (!hot.rows.length) return null;
  const top = hot.rows[0].count || 1;
  return (
    <SpotPanel className="np-panel" label="지금 뉴스 많은 종목">
      <div className="np-head">
        <h2 className="np-title">
          <Flame size={13} className="np-ico" aria-hidden="true" /> 지금 뉴스 많은 종목
        </h2>
        <span className="np-more np-more-plain">{hot.scope}</span>
      </div>
      <p className="np-sub">누르면 그 종목 속보만 보여요</p>
      <ol className="np-list np-hot">
        {hot.rows.map((r, i) => (
          <li key={r.name} className={activeStock === r.name ? "on" : ""}>
            <button type="button" className="np-hot-row" aria-pressed={activeStock === r.name} onClick={() => onPick && onPick(r.name)} title={`${r.name} 속보만 보기`}>
              <span className="np-rank mono">{i + 1}</span>
              <span className="np-hot-body">
                <span className="np-hot-top">
                  <b>{r.name}</b>
                  <span className="np-hot-count mono">
                    <Count value={r.count} />건
                  </span>
                </span>
                <span className="np-hot-bar" aria-hidden="true">
                  <i style={{ width: `${Math.max(8, Math.round((r.count / top) * 100))}%` }} />
                </span>
                <span className="np-hot-title">
                  {r.lastTitle}
                  <em> · {agoText(r.lastTs, now)}</em>
                </span>
              </span>
            </button>
            {r.code && (
              <Link href={`/stock/${r.code}`} className="np-hot-go" aria-label={`${r.name} 종목 화면으로`} title={`${r.name} 종목 화면`}>
                ›
              </Link>
            )}
          </li>
        ))}
      </ol>
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 공시·공모주 자료 받기(두 칸이 같이 씀 — 한 번만 받음)
// ─────────────────────────────────────────────────────────────
let sharedPromise = null;
let sharedAt = 0;
function loadShared() {
  if (sharedPromise && Date.now() - sharedAt < 10 * 60 * 1000) return sharedPromise;
  sharedAt = Date.now();
  const get = (url) =>
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  // [2026-12-07] 뜨는 테마 순위(/api/theme-trend)·내부자 매매(/api/insider)도 같이 받음 — 둘 다 서버가 저장해 둔 것을 돌려주는 가벼운 주소
  sharedPromise = Promise.all([get("/api/disclosures"), get("/api/ipo"), get("/api/theme-trend"), get("/api/insider")]).then(([disc, ipo, trend, insider]) => ({ disc, ipo, trend, insider }));
  return sharedPromise;
}
function useShared() {
  const [data, setData] = useState(null);
  useEffect(() => {
    let alive = true;
    loadShared().then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, []);
  return data;
}

// ─────────────────────────────────────────────────────────────
// 2) 오늘 주요 공시 — 주가에 영향이 큰 종류만 골라서(금융감독원 DART)
// ─────────────────────────────────────────────────────────────
const KEY_CATS = ["deal", "buyback", "free", "paid", "owner", "earn", "ma", "bond", "cut", "warn"];
// [2026-12-07 고침] 공시 자료의 종류(cat)는 "deal" 같은 글자 하나로 옵니다.
//   처음에 { key, label } 묶음인 줄 알고 r.cat.key로 읽어서, 실제 사이트에서 이 칸이 통째로 안 보였습니다.
const CAT_LABEL = {
  deal: "수주·계약",
  buyback: "자사주",
  free: "무상증자",
  paid: "유상증자",
  owner: "최대주주", // [2026-12-07] 꼬리표 너비를 맞추려고 짧게("최대주주 변경" → "최대주주")
  earn: "실적",
  ma: "합병·분할",
  bond: "사채 발행",
  cut: "감자",
  warn: "거래 주의",
};
const catKey = (r) => (typeof r?.cat === "string" ? r.cat : r?.cat?.key || "");
const DISC_MAX = 7;

// "[기재정정]단일판매ㆍ공급계약체결(자율공시)" → "단일판매ㆍ공급계약체결"
const cleanTitle = (t) =>
  String(t || "")
    .replace(/^\s*\[[^\]]*\]\s*/, "")
    .replace(/\([^)]*공시[^)]*\)\s*$/, "")
    .trim();

export function DisclosurePanel() {
  const data = useShared();
  const rows = useMemo(() => {
    const recent = Array.isArray(data?.disc?.recent) ? data.disc.recent : [];
    const picked = recent.filter((r) => KEY_CATS.includes(catKey(r)) && r.name);
    if (!picked.length) return { day: "", list: [] };
    const day = picked[0].date; // 접수번호 순(최신 먼저)이라 맨 앞이 가장 최근 날짜
    // [2026-12-07] 한 줄 요약이 붙은 공시(수주·실적)를 먼저, 그중에서도 규모가 큰 것부터. 나머지는 최신 순 그대로.
    const todays = picked.filter((r) => r.date === day);
    const withSum = todays.filter((r) => summaryLine(r.sum)).sort((a, b) => summaryWeight(b.sum) - summaryWeight(a.sum));
    const rest = todays.filter((r) => !summaryLine(r.sum));
    return { day, list: [...withSum.slice(0, 5), ...rest].slice(0, DISC_MAX) };
  }, [data]);
  if (!data) return <section className="panel np-panel np-skel" aria-hidden="true" />;
  if (!rows.list.length) return null;
  const today = kstIso(Date.now());
  return (
    <SpotPanel className="np-panel" label="주요 공시">
      <div className="np-head">
        <h2 className="np-title">
          <FileText size={13} className="np-ico" aria-hidden="true" /> {rows.day === today ? "오늘 주요 공시" : `${mdText(rows.day)} 주요 공시`}
        </h2>
        <Link href="/disclosure" className="np-more">
          공시 일정 →
        </Link>
      </div>
      <p className="np-sub">수주 · 실적은 숫자 한 줄 요약 · 금융감독원 전자공시</p>
      <ul className="np-list np-cols">
        {rows.list.map((r) => (
          <li key={r.rceptNo}>
            <a className="np-row" href={`https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${r.rceptNo}`} target="_blank" rel="noopener noreferrer" title="금융감독원 전자공시에서 원문 보기">
              <span className={`np-tag ${catKey(r) === "warn" ? "warn" : ""}`}>{CAT_LABEL[catKey(r)] || "공시"}</span>
              <span className="np-row-body">
                <b>{r.name}</b>
                <span className="np-row-text">{cleanTitle(r.title)}</span>
                {summaryLine(r.sum) && <span className={`np-sum ${summaryTone(r.sum)}`}>{summaryLine(r.sum)}</span>}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 3) 이번 주 투자 일정 — 공모주 청약 + 공시에 적힌 일정 + 만기일(앞으로 14일)
// ─────────────────────────────────────────────────────────────
const SCHED_DAYS = 14;
const SCHED_MAX = 8;

// 매달 둘째 목요일 = 옵션 만기일. 3·6·9·12월은 선물·옵션 동시 만기일(네 마녀의 날).
function expiryDays(fromIso, toIso) {
  const out = [];
  const start = new Date(`${fromIso}T00:00:00Z`);
  for (let k = 0; k < 2; k++) {
    const y = start.getUTCFullYear() + Math.floor((start.getUTCMonth() + k) / 12);
    const m = (start.getUTCMonth() + k) % 12;
    const first = new Date(Date.UTC(y, m, 1));
    const day = 1 + ((4 - first.getUTCDay() + 7) % 7) + 7; // 둘째 목요일
    const iso = new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
    if (iso >= fromIso && iso <= toIso) out.push({ date: iso, label: (m + 1) % 3 === 0 ? "선물·옵션 동시 만기일" : "옵션 만기일", hot: (m + 1) % 3 === 0 });
  }
  return out;
}

export function SchedulePanel() {
  const data = useShared();
  const today = kstIso(Date.now());
  const rows = useMemo(() => {
    const to = addDays(today, SCHED_DAYS);
    const out = [];
    for (const it of data?.ipo?.items || []) {
      if (!it?.corpName) continue;
      if (it.subEnd && it.subEnd >= today && it.subEnd <= to) {
        const running = it.subStart && it.subStart <= today;
        out.push({ date: running ? it.subEnd : it.subStart || it.subEnd, label: `${it.corpName} 공모주 청약${running ? " 마감" : " 시작"}`, href: "/ipo" });
      }
    }
    for (const e of data?.disc?.events || []) {
      if (!e?.date || e.date < today || e.date > to || !e.label) continue;
      out.push({ date: e.date, label: e.name ? `${e.name} ${e.label}` : e.label, href: e.code ? `/stock/${e.code}` : "/disclosure" });
    }
    for (const x of expiryDays(today, to)) out.push({ ...x, href: "/calendar" });
    // [2026-12-07] 미국 금리·물가·고용, 한국은행 금리 발표(lib/econEvents.js) — 만기일은 위에서 이미 넣었으므로 뺌
    for (const e of upcomingEconEvents(Date.now(), SCHED_DAYS)) {
      if (e.key.startsWith("exp-")) continue;
      const p = kstParts(e.ts);
      out.push({ date: p.iso, label: e.title.replace(/\s*\(.*\)$/, ""), time: p.hm, hot: true, href: "/calendar" });
    }
    const seen = new Set();
    return out
      .filter((r) => r.date && !seen.has(r.date + r.label) && seen.add(r.date + r.label))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (b.hot ? 1 : 0) - (a.hot ? 1 : 0)))
      .slice(0, SCHED_MAX);
  }, [data, today]);
  if (!data) return <section className="panel np-panel np-skel" aria-hidden="true" />;
  if (!rows.length) return null;
  const dday = (iso) => {
    const n = Math.round((Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
    return n <= 0 ? "오늘" : `D-${n}`;
  };
  return (
    <SpotPanel className="np-panel" label="투자 일정">
      <div className="np-head">
        <h2 className="np-title">
          <CalendarDays size={13} className="np-ico" aria-hidden="true" /> 앞으로 2주 투자 일정
        </h2>
        <Link href="/calendar" className="np-more">
          경제 캘린더 →
        </Link>
      </div>
      <p className="np-sub">금리 · 물가 발표 · 청약 · 공시 일정 · 만기일</p>
      <ul className="np-list">
        {rows.map((r) => {
          const d = dday(r.date);
          const body = (
            <>
              <span className={`np-dday ${d === "오늘" ? "now" : ""}`}>{d}</span>
              <span className="np-row-body">
                <b>{r.label}</b>
                <span className="np-row-date mono">
                  {mdText(r.date)}
                  {r.time ? ` ${r.time}` : ""}
                </span>
              </span>
            </>
          );
          return (
            <li key={r.date + r.label}>
              {r.href ? (
                <Link className="np-row" href={r.href}>
                  {body}
                </Link>
              ) : (
                <div className="np-row">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 3-1) 최신 브리핑 한 칸 — 직접 쓴 브리핑(lib/briefs.js) 중 가장 최근 것. 사흘이 지난 브리핑은 홈에 걸지 않음.
//   [2026-12-09] 재성님: "ㅇㅇ 브리핑이라고 만들고"
// ─────────────────────────────────────────────────────────────
// [2026-12-17] 브리핑 칸에 "오늘의 숫자" 네 개를 크게 — 재성님: 디자인 시안 7번 진행
//   브리핑 본문의 첫 숫자 타일 줄(type: "stats")에서 앞의 4개를 가져옵니다. 등락률(%)이 적혀 있으면 그것을, 없으면 값을 보여 줍니다.
//   숫자는 브리핑에 이미 적힌 것(기사에서 확인한 값)만 씁니다 — 따로 시세를 받지 않습니다.
// [2026-12-18] 브리핑 칸 숫자가 "언제 기준"인지 — 브리핑 종류마다 다름
const BRIEF_ASOF = {
  pre: "간밤 미국 증시 마감 기준",
  mid: "오전장 기준(브리핑을 쓴 시점)",
  close: "오늘 장 마감 기준",
  sat: "금요일 밤 미국 증시 마감 기준",
  sun: "금요일 밤 미국 증시 마감 기준",
};

function briefFigures(brief) {
  const stats = (brief?.body || []).find((b) => b.type === "stats");
  return (stats?.items || [])
    .filter((x) => x?.label && (x.change || x.value))
    .slice(0, 4)
    .map((x) => {
      const pct = String(x.change || "").match(/[+\-−]?\d+(?:\.\d+)?%/);
      return { label: x.label, text: pct ? pct[0] : String(x.value), sub: pct ? "" : String(x.change || ""), dir: x.dir || "flat" };
    });
}

export function BriefCard() {
  const now = useNow(10 * 60000);
  const latest = sortedBriefs()[0];
  // [2026-12-10] 재성님: "브리핑에 새 글 올라오면 표시 좀 나게 해" — 아직 안 읽은 글이면 NEW + 테두리 강조
  const unseen = useBriefUnseen(latest?.slug);
  if (!latest) return null;
  const age = (Date.parse(`${kstIso(now)}T00:00:00Z`) - Date.parse(`${latest.date}T00:00:00Z`)) / 86400000;
  if (age > 3) return null;
  const figs = briefFigures(latest);
  return (
    <SpotPanel className={`np-panel np-brief ${unseen && age <= 1 ? "is-new" : ""}`} label="최신 브리핑">
      <Link href={briefPath(latest)} className="np-brief-link">
        <span className="np-brief-top">
          <span className={`bf-kind ${latest.kind}`}>{KIND_LABEL[latest.kind]}</span>
          <span className="np-brief-date">{briefDateText(latest.date)}</span>
          {unseen && age <= 1 && <span className="bf-new">NEW</span>}
        </span>
        <b className="np-brief-title">{latest.title}</b>
        {figs.length >= 2 ? (
          <span className="np-brief-figs" role="list" aria-label="브리핑의 주요 숫자">
            {figs.map((f) => (
              <span key={f.label} role="listitem" className="np-brief-fig">
                <span className="np-brief-fig-lb">{f.label}</span>
                <span className={`np-brief-fig-v mono ${f.dir}`}>{f.text}</span>
                {f.sub && <span className="np-brief-fig-sub mono">{f.sub}</span>}
              </span>
            ))}
          </span>
        ) : (
          <span className="np-brief-points">{latest.points[0]}</span>
        )}
        {/* [2026-12-18] 위쪽 시세 띠(지금 값)와 숫자가 달라 헷갈린다는 지적 → 이 숫자가 언제 기준인지 한 줄로 밝힘 */}
        {figs.length >= 2 && <span className="np-brief-asof">{BRIEF_ASOF[latest.kind] || "브리핑을 쓴 시점 기준"} · 위쪽 시세 띠는 지금 값</span>}
        <span className="np-brief-more">브리핑 읽기 →</span>
      </Link>
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 3-2) 요즘 뜨는 테마 — 우리 속보에서 차지하는 비중이 늘어난 테마(lib/themeTrend.js)
//   [2026-12-07] 재성님: "1,2,3번 먼저" 중 3번. 주가가 아니라 "속보가 얼마나 몰리는지"로 매긴 순위입니다.
// ─────────────────────────────────────────────────────────────
const TREND_MAX = 6;

// [2026-12-07] 재성님: "이 그래프는 뭔 의미야" → 막대 하나가 하루치 속보 수라는 것을 알 수 있게
//   · dates(날짜 목록)를 주면 막대마다 "12/7 월 · 13건" 글씨가 붙습니다(PC에서 마우스를 올리면 보임).
//   · 화면에는 SparkLegend(아래)로 "막대 = 날짜별 속보 수, 맨 오른쪽이 오늘" 안내를 같이 보여 줍니다.
export function Spark({ values, dates }) {
  const max = Math.max(1, ...(values || []));
  const label = (v, i) => (dates?.[i] ? `${mdText(dates[i])} · ${v}건` : `${v}건`);
  const all = (values || []).map(label).join(", ");
  return (
    <span className="np-spark" role="img" aria-label={`날짜별 속보 수: ${all}`} title={all}>
      {(values || []).map((v, i) => (
        <i key={i} style={{ height: `${Math.max(8, Math.round((v / max) * 100))}%` }} className={v ? "" : "zero"} title={label(v, i)} />
      ))}
    </span>
  );
}

// 막대 그림 읽는 법(작은 안내 줄)
export function SparkLegend({ days }) {
  return (
    <p className="np-spark-legend">
      <span className="np-spark" aria-hidden="true">
        <i style={{ height: "40%" }} />
        <i style={{ height: "70%" }} />
        <i style={{ height: "100%" }} />
      </span>
      막대 = 최근 {days}일 날짜별 속보 수 · 맨 오른쪽 진한 막대가 오늘 · 점선은 0건
    </p>
  );
}

// [2026-12-18] 낱말 뒤에 "와/과"를 맞게 붙임 — "지난주와", "어제와", "그 전 7일과"
function withWa(word) {
  const w = String(word || "");
  const last = w.charCodeAt(w.length - 1);
  const isHangul = last >= 0xac00 && last <= 0xd7a3;
  const hasBatchim = isHangul ? (last - 0xac00) % 28 !== 0 : /[013678]$/.test(w); // 숫자로 끝나면 읽는 소리 기준(일·삼·육·칠·팔·영 → 받침 있음)
  return `${w}${hasBatchim ? "과" : "와"}`;
}

export function TrendPanel() {
  const data = useShared();
  if (!data) return <section className="panel np-panel np-skel" aria-hidden="true" />;
  const t = data.trend;
  const rows = (t?.risers || []).slice(0, TREND_MAX);
  if (!rows.length) return null;
  return (
    <SpotPanel className="np-panel" label="요즘 뜨는 테마">
      <div className="np-head">
        <h2 className="np-title">
          <TrendingUp size={13} className="np-ico" aria-hidden="true" /> 요즘 뜨는 테마
        </h2>
        <Link href="/themes" className="np-more">
          순위 전체 →
        </Link>
      </div>
      <p className="np-sub">
        {/* [2026-12-18] "지난주과 비교" 오타 고침(받침이 없으면 "와") + 설명이 여러 줄로 접히지 않게 줄임 */}
        {t.label} 속보 비중{t.hasPrev ? ` · ${withWa(t.prevLabel)} 비교` : ""}
      </p>
      <ol className="np-list np-trend">
        {rows.map((r, i) => (
          <li key={r.theme}>
            <Link className="np-row" href={themePath(r.theme)} title={`${r.theme} 관련주·속보 보기`}>
              <span className="np-rank mono">{i + 1}</span>
              <span className="np-row-body">
                <b>{r.theme}</b>
                <span className="np-row-date">
                  속보 {r.cur}건 · 비중 {r.curShare}%
                  {t.hasPrev ? (r.isNew ? " · 새로 등장" : ` · ${r.prevShare}%에서`) : ""}
                </span>
              </span>
              <Spark values={r.spark} dates={t.sparkDates} />
              {t.hasPrev && <span className="np-delta mono">{r.isNew ? "NEW" : `+${r.delta}%p`}</span>}
            </Link>
          </li>
        ))}
      </ol>
      <SparkLegend days={(rows[0]?.spark || []).length} />
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 3-3) 내부자 매매 — 임원·대주주가 최근 7일 동안 주식을 늘린 회사(lib/insider.js, 금융감독원 DART)
//   [2026-12-07] 재성님: "1,2,3번 먼저" 중 1번(회사 사람들이 산 종목)
// ─────────────────────────────────────────────────────────────
const INSIDER_MAX = 6;

export function InsiderPanel() {
  const data = useShared();
  const today = kstIso(Date.now());
  const rows = useMemo(() => groupByCompany(data?.insider?.rows || [], "buy", addDays(today, -7)).slice(0, INSIDER_MAX), [data, today]);
  if (!data) return <section className="panel np-panel np-skel" aria-hidden="true" />;
  if (!rows.length) return null;
  return (
    <SpotPanel className="np-panel" label="내부자 매매">
      <div className="np-head">
        <h2 className="np-title">
          <UserCheck size={13} className="np-ico" aria-hidden="true" /> 내부자 매수 종목
        </h2>
        <Link href="/insider" className="np-more">
          전체 →
        </Link>
      </div>
      <p className="np-sub">최근 7일 · 임원 · 대주주 신고 · 금융감독원 전자공시</p>
      <ul className="np-list np-cols np-cols-sm">
        {rows.map((g) => (
          <li key={g.code}>
            <Link className="np-row" href="/insider" title="내부자 매매 전체 보기">
              <span className="np-tag">{g.count >= 2 ? `${g.count}명` : g.lead.rank === 1 ? "대주주" : g.lead.role.length <= 5 ? g.lead.role : "임원"}</span>
              <span className="np-row-body">
                <b>{g.name}</b>
                <span className="np-row-date">
                  {g.lead.role} {g.lead.who}
                  {g.count >= 2 ? ` 외 ${g.count - 1}명` : ""} · <span className="mono">+{g.shares.toLocaleString("ko-KR")}주</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </SpotPanel>
  );
}

// ─────────────────────────────────────────────────────────────
// 4) 해외 시세 띠 — 트레이딩뷰 무료 위젯
//   트레이딩뷰가 자기 화면(틀)을 우리 페이지에 끼워 넣어 직접 보여 줍니다. 우리 서버는 숫자를 받지도 저장하지도 않습니다.
//   조건: 위젯에 붙는 트레이딩뷰 표시·링크를 지우지 않기(아래 copyright 줄 — 지우면 안 됩니다).
//   한국거래소 종목·지수(코스피·코스닥)는 위젯이 지원하지 않아 넣지 않았습니다.
//   기호가 안 뜨는 것이 있으면 SYMBOLS에서 그 줄만 빼거나 바꾸면 됩니다.
// ─────────────────────────────────────────────────────────────
const TV_SYMBOLS = [
  { proName: "FOREXCOM:NSXUSD", title: "나스닥 100" },
  { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
  { proName: "FOREXCOM:DJI", title: "다우" },
  { proName: "FX_IDC:USDKRW", title: "달러/원" },
  { proName: "BITSTAMP:BTCUSD", title: "비트코인" },
  { proName: "OANDA:XAUUSD", title: "금" },
];

export function TvTicker() {
  const ref = useRef(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || box.dataset.done) return undefined;
    box.dataset.done = "1";
    const dark = document.documentElement.getAttribute("data-theme") !== "light";
    const s = document.createElement("script");
    s.src = "https://s3.tradingview.com/external-embedding/embed-widget-ticker-tape.js";
    s.async = true;
    s.innerHTML = JSON.stringify({
      symbols: TV_SYMBOLS,
      showSymbolLogo: false,
      isTransparent: true,
      displayMode: "regular",
      colorTheme: dark ? "dark" : "light",
      locale: "kr",
    });
    box.appendChild(s);
    return undefined;
  }, []);
  return (
    <section className="np-tv" aria-label="해외 지수·환율·코인 (트레이딩뷰 제공)">
      <div className="container-wide np-tv-in">
        {/* [2026-12-07] 재성님: "트레이딩뷰 마크 좀 우측 구석으로 치워봐 거슬림"
            → 시세 띠를 화면 끝까지 넓혀서 띠 안의 트레이딩뷰 마크가 맨 오른쪽 끝으로 가게 하고,
              "트레이딩뷰 제공" 글씨도 아래 줄 오른쪽 끝으로 옮김(네이버 증권 링크는 아래 줄 왼쪽).
              마크·제공 표시는 무료 사용 조건이라 지우지는 않습니다. */}
        <div className="tradingview-widget-container np-tv-box" ref={ref}>
          <div className="tradingview-widget-container__widget" />
          <div className="np-tv-foot">
            <a className="np-tv-kr" href="https://finance.naver.com/sise/" target="_blank" rel="noopener noreferrer">
              코스피 · 코스닥은 네이버 증권에서 보기 ↗
            </a>
            <div className="tradingview-widget-copyright np-tv-copy">
              <a href="https://kr.tradingview.com/" rel="noopener nofollow" target="_blank">
                {/* [2026-12-18] 이 띠는 트레이딩뷰가 자기 화면을 끼워 넣어 보여 주는 것이라 색을 우리가 바꿀 수 없음(초록=상승, 빨강=하락).
                    사이트의 다른 곳(빨강=상승, 파랑=하락)과 반대라 헷갈린다는 지적 → 색 뜻을 바로 옆에 적어 둠 */}
                지금 시세 · 이 띠만 <b className="np-tv-up">초록 상승</b> · <b className="np-tv-dn">빨강 하락</b> (트레이딩뷰 표시 방식)
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────
// 휴대폰 "시장" 탭 — 가격 카드(지수·히트맵·수급·급등락·대표주) 대신 위 칸들을 차례로
// ─────────────────────────────────────────────────────────────
export function MobileNoPrice({ items, activeTheme, onPickTheme, activeStock = null, onPickStock, ad = null }) {
  return (
    <div className="np-mobile">
      <TvTicker />
      <BriefCard />
      {/* [2026-12-14] 재성님: 뉴스지도 대신 "지금 뉴스 많은 종목" */}
      <HotStocksPanel items={items} activeStock={activeStock} onPick={onPickStock} />
      <TrendPanel />
      <DisclosurePanel />
      {ad && <div className="mi-ad">{ad}</div>}
      <SchedulePanel />
      <InsiderPanel />
    </div>
  );
}
