"use client";

// app/sheet/SheetClient.js — 몰래보기(회사) 모드의 화면 (설명은 app/sheet/page.js 맨 위)
//
// 모양은 표 계산 프로그램, 내용은 뉴스매매 속보입니다.
//   · 속보(/api/feed)와 시세(/api/live-quotes)를 1분마다 다시 받습니다 — 홈 화면이 쓰는 것과 같은 주소
//   · 줄을 누르면 위 수식 줄에 제목 전체가 보이고, Enter를 누르면 원문이 새 탭으로 열립니다
//   · ↑ ↓ 로 줄 이동, Esc 로 빈 시트(다시 누르면 돌아옴)
//   · 종목은 "품목", 등락률은 "증감률", 테마는 "분류"로 이름을 바꿔 적었습니다(옆에서 봐도 업무 표처럼 보이게)

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { extractThemes } from "../../lib/todayBrief";
import { decodeEntities } from "../../lib/decodeEntities";
import { useWatchlist } from "../../lib/watchlist";
import "./sheet.css";

const REFRESH_MS = 60 * 1000;
const MAX_ROWS = 120; // 접수현황에 보여 줄 속보 수
const MIN_ROWS = 34; // 내용이 적어도 빈 줄로 채워서 표처럼 보이게
const COLS = "ABCDEFGHIJ";

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const pct = (v) => (isNum(v) ? `${v > 0 ? "+" : ""}${v.toFixed(2)}%` : "");
const toneOf = (v) => (isNum(v) ? (v > 0 ? "up" : v < 0 ? "down" : "") : "");

function kst(ts) {
  const ms = Date.parse(ts || "");
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms + 9 * 3600 * 1000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}
const p2 = (n) => String(n).padStart(2, "0");
function whenText(ts) {
  const p = kst(ts);
  if (!p) return "";
  const now = kst(new Date().toISOString());
  const hm = `${p2(p.h)}:${p2(p.mi)}`;
  return now && now.y === p.y && now.mo === p.mo && now.d === p.d ? hm : `${p.mo}/${p.d} ${hm}`;
}
// "[단독] 제목" → 꼬리표와 제목 나누기
function splitTags(title) {
  const tags = [];
  let rest = String(title || "").trim();
  for (;;) {
    const m = /^\[([^\]]{1,8})\]\s*/.exec(rest);
    if (!m) break;
    tags.push(m[1]);
    rest = rest.slice(m[0].length);
  }
  return { tags, text: rest };
}

// 속보 한 건을 표에서 쓰기 좋은 모양으로
function shape(item, quotes) {
  const { tags, text } = splitTags(decodeEntities(item.title));
  const stocks = (item.matches || []).map((m) => ({
    name: m.name,
    code: m.code,
    market: m.market,
    change: isNum(quotes?.[m.code]?.changePct) ? quotes[m.code].changePct : null,
    bad: Boolean(m.catalyst),
    rumor: m.confidence === "rumor",
  }));
  const themes = extractThemes(item);
  const memo = [];
  for (const t of tags) if (t !== "속보") memo.push(t);
  if (stocks.some((s) => s.bad)) memo.push("주의");
  if (stocks.length && stocks.every((s) => s.rumor)) memo.push("추정");
  return { id: item.id, ts: item.pubDate, title: text, summary: decodeEntities(item.summary || ""), link: item.link, theme: themes[0] || "", themes, stocks, memo: memo.join(" · ") };
}

// 시트 정의 — 이름(위장) / 열 / 줄 만드는 법
const TABS = [
  { key: "feed", name: "접수현황" },
  { key: "themes", name: "분류별 집계" },
  { key: "morning", name: "오전 보고" },
  { key: "close", name: "마감 보고" },
  { key: "watch", name: "관심 품목" },
];

const cell = (v, extra) => ({ v: v ?? "", ...(extra || {}) });

function buildFeed(news) {
  return {
    widths: "76px 150px minmax(360px, 1fr) 150px 78px 150px 78px 110px",
    head: ["접수시각", "분류", "내용", "품목 1", "증감률", "품목 2", "증감률", "비고"],
    main: 2,
    rows: news.slice(0, MAX_ROWS).map((n) => {
      const [s1, s2] = n.stocks;
      return {
        link: n.link,
        full: n.summary && n.summary !== n.title ? `${n.title} — ${n.summary}` : n.title,
        cells: [cell(whenText(n.ts)), cell(n.theme), cell(n.title), cell(s1?.name), cell(pct(s1?.change), { num: true, tone: toneOf(s1?.change) }), cell(s2?.name), cell(pct(s2?.change), { num: true, tone: toneOf(s2?.change) }), cell(n.memo)],
      };
    }),
  };
}

function buildThemes(news) {
  const map = new Map();
  for (const n of news) {
    for (const th of n.themes.slice(0, 2)) {
      const row = map.get(th) || { theme: th, count: 0, stocks: new Map(), last: null };
      row.count += 1;
      for (const s of n.stocks) if (isNum(s.change) && !row.stocks.has(s.code)) row.stocks.set(s.code, s);
      if (!row.last) row.last = n; // 속보는 최신순으로 들어옴
      map.set(th, row);
    }
  }
  const list = [...map.values()].map((r) => {
    const ss = [...r.stocks.values()];
    const avg = ss.length ? ss.reduce((a, s) => a + s.change, 0) / ss.length : null;
    const top = [...ss].sort((a, b) => b.change - a.change).slice(0, 3);
    return { ...r, avg, top };
  });
  list.sort((a, b) => b.count - a.count || (b.avg ?? -99) - (a.avg ?? -99));
  return {
    widths: "190px 70px 90px minmax(300px, 1.1fr) 90px minmax(280px, 1fr)",
    head: ["분류", "건수", "평균 증감률", "주요 품목", "최근 접수", "최근 내용"],
    main: 5,
    rows: list.map((r) => ({
      link: r.last?.link,
      full: `${r.theme} — ${r.last?.title || ""}`,
      cells: [cell(r.theme), cell(r.count, { num: true }), cell(pct(r.avg), { num: true, tone: toneOf(r.avg) }), cell(r.top.map((s) => `${s.name} ${pct(s.change)}`).join("  /  ")), cell(whenText(r.last?.ts)), cell(r.last?.title)],
    })),
  };
}

function buildWatch(news, watchList, quotes) {
  return {
    widths: "190px 90px 90px minmax(420px, 1fr) 110px",
    head: ["품목", "증감률", "최근 접수", "최근 내용", "비고"],
    main: 3,
    empty: "등록한 관심 품목이 없습니다. (원래 화면에서 종목 옆 별표를 눌러 담으면 여기에 나옵니다)",
    rows: watchList.map((w) => {
      const n = news.find((x) => x.stocks.some((s) => s.code === w.code));
      const ch = isNum(quotes?.[w.code]?.changePct) ? quotes[w.code].changePct : null;
      return { link: n?.link, full: n ? `${w.name} — ${n.title}` : w.name, cells: [cell(w.name), cell(pct(ch), { num: true, tone: toneOf(ch) }), cell(whenText(n?.ts)), cell(n?.title || ""), cell(n?.memo || "")] };
    }),
  };
}

function buildMorning(m) {
  const rows = [];
  if (m) {
    rows.push({ full: m.headline, cells: [cell("제목"), cell(m.headline, { bold: true }), cell(m.date)] });
    m.summary.forEach((t, i) => rows.push({ full: t, cells: [cell(`요약 ${i + 1}`), cell(t), cell("")] }));
    m.themes.forEach((t) => rows.push({ full: `${t.theme} — ${t.reason}`, cells: [cell("주목 분류"), cell(`${t.theme} — ${t.reason}`), cell(t.direction)] }));
    m.us.forEach((u) => rows.push({ full: u.name, cells: [cell("해외"), cell(u.name), cell(pct(u.chg), { num: true, tone: toneOf(u.chg) })] }));
  }
  return { widths: "120px minmax(520px, 1fr) 130px", head: ["구분", "내용", "비고"], main: 1, empty: "오전 보고가 아직 없습니다.", rows };
}

function buildClose(c) {
  const rows = [];
  if (c) {
    rows.push({ full: c.headline, cells: [cell("제목"), cell(c.headline, { bold: true }), cell(c.date)] });
    c.points.forEach((p) => rows.push({ full: p.t, cells: [cell(p.k), cell(p.t), cell("")] }));
    c.themesUp.forEach((t) => rows.push({ full: t.theme, cells: [cell("강세 분류"), cell(t.theme), cell(pct(t.avg), { num: true, tone: toneOf(t.avg) })] }));
    c.themesDown.forEach((t) => rows.push({ full: t.theme, cells: [cell("약세 분류"), cell(t.theme), cell(pct(t.avg), { num: true, tone: toneOf(t.avg) })] }));
    c.gainers.forEach((s) => rows.push({ full: s.name, cells: [cell("상위 품목"), cell(s.name), cell(pct(s.chg), { num: true, tone: toneOf(s.chg) })] }));
  }
  return { widths: "120px minmax(520px, 1fr) 130px", head: ["구분", "내용", "비고"], main: 1, empty: "마감 보고가 아직 없습니다.", rows };
}

export default function SheetClient({ reports, month }) {
  const [items, setItems] = useState([]);
  const [quotes, setQuotes] = useState({});
  const [tab, setTab] = useState("feed");
  const [sel, setSel] = useState(0); // 고른 줄(머리글 아래 첫 줄 = 0)
  const [blank, setBlank] = useState(false); // Esc: 빈 시트
  const [stamp, setStamp] = useState("");
  const watch = useWatchlist();
  const gridRef = useRef(null);

  // 속보 — 1분마다
  useEffect(() => {
    let dead = false;
    async function load() {
      try {
        const res = await fetch("/api/feed", { cache: "no-store" });
        const j = await res.json();
        if (dead) return;
        setItems(Array.isArray(j?.items) ? j.items : []);
        const p = kst(new Date().toISOString());
        setStamp(`${p2(p.h)}:${p2(p.mi)}`);
      } catch {
        // 못 받으면 있던 내용 그대로
      }
    }
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, []);

  // 시세 — 화면에 나오는 품목(앞쪽 60개)만, 1분마다
  const symbolKey = useMemo(() => {
    const seen = new Set();
    const out = [];
    const add = (code, market) => {
      if (!code || seen.has(code) || out.length >= 60) return;
      seen.add(code);
      out.push(`${code}.${market === "코스닥" ? "KQ" : "KS"}`);
    };
    for (const w of watch.list) add(w.code, w.market);
    for (const it of items.slice(0, MAX_ROWS)) for (const m of (it.matches || []).slice(0, 2)) add(m.code, m.market);
    return out.join(",");
  }, [items, watch.list]);
  useEffect(() => {
    if (!symbolKey) return undefined;
    let dead = false;
    async function load() {
      try {
        const res = await fetch(`/api/live-quotes?s=${encodeURIComponent(symbolKey)}`, { cache: "no-store" });
        const j = await res.json();
        if (!dead && j?.quotes) setQuotes((prev) => ({ ...prev, ...j.quotes }));
      } catch {
        // 그대로 둠
      }
    }
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, REFRESH_MS);
    return () => {
      dead = true;
      clearInterval(t);
    };
  }, [symbolKey]);

  const news = useMemo(() => items.map((it) => shape(it, quotes)), [items, quotes]);
  const sheet = useMemo(() => {
    if (tab === "themes") return buildThemes(news);
    if (tab === "watch") return buildWatch(news, watch.list, quotes);
    if (tab === "morning") return buildMorning(reports?.morning);
    if (tab === "close") return buildClose(reports?.close);
    return buildFeed(news);
  }, [tab, news, watch.list, quotes, reports]);

  const rows = blank ? [] : sheet.rows;
  const cur = rows[Math.min(sel, Math.max(rows.length - 1, 0))] || null;
  const selIdx = cur ? Math.min(sel, rows.length - 1) : 0;
  const filler = Math.max(MIN_ROWS - rows.length - 1, 6);
  const colCount = sheet.head.length;

  // 글쇠: Esc 빈 시트 / ↑↓ 줄 이동 / Enter 원문
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") {
        setBlank((v) => !v);
        return;
      }
      if (blank) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSel((v) => Math.min(v + 1, Math.max(rows.length - 1, 0)));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSel((v) => Math.max(v - 1, 0));
      } else if (e.key === "Enter" && cur?.link) {
        window.open(cur.link, "_blank", "noopener,noreferrer");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [blank, rows.length, cur]);

  // 고른 줄이 화면 밖이면 따라가기
  useEffect(() => {
    const el = gridRef.current?.querySelector(".xs-row.sel");
    el?.scrollIntoView({ block: "nearest" });
  }, [selIdx, tab]);

  // 아래 상태 줄의 평균·개수(증감률 칸 기준)
  const stats = useMemo(() => {
    const nums = [];
    for (const r of rows) for (const c of r.cells) if (c.tone !== undefined && typeof c.v === "string" && c.v.endsWith("%")) nums.push(parseFloat(c.v));
    const ok = nums.filter((n) => Number.isFinite(n));
    return { count: rows.length, avg: ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null };
  }, [rows]);

  const gridStyle = { gridTemplateColumns: `40px ${sheet.widths}` };
  const mainCol = COLS[sheet.main] || "A";

  return (
    <div className="xs">
      <div className="xs-title">
        <div className="xs-title-left">
          <span className="xs-logo" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>자동 저장 켬</span>
        </div>
        <div className="xs-title-name">주간업무_접수현황_{month}월.xlsx</div>
        <div className="xs-title-right">
          <span aria-hidden="true">—</span>
          <span aria-hidden="true">□</span>
          <Link href="/" className="xs-close" aria-label="닫고 원래 화면으로" title="닫기">
            ✕
          </Link>
        </div>
      </div>

      <div className="xs-menu" aria-hidden="true">
        <span>파일</span>
        <span className="on">홈</span>
        <span>삽입</span>
        <span>수식</span>
        <span>데이터</span>
        <span>검토</span>
        <span>보기</span>
      </div>

      <div className="xs-tools" aria-hidden="true">
        <span className="xs-box w150">맑은 고딕</span>
        <span className="xs-box w48">10</span>
        <span className="xs-btns">
          <b>가</b>
          <i>가</i>
          <u>가</u>
        </span>
        <span className="xs-sep" />
        <span className="xs-box w96">일반</span>
        <span className="xs-words">
          <span>%</span>
          <span>,</span>
          <span>.00</span>
        </span>
        <span className="xs-sep" />
        <span className="xs-words">
          <span>조건부 서식</span>
          <span>표 서식</span>
          <span>정렬 및 필터</span>
          <span>찾기</span>
        </span>
      </div>

      <div className="xs-fx">
        <div className="xs-name">{cur ? `${mainCol}${selIdx + 2}` : "A1"}</div>
        <div className="xs-fx-mark" aria-hidden="true">
          fx
        </div>
        <div className="xs-fx-text">{cur?.full || ""}</div>
      </div>

      <div className="xs-grid" ref={gridRef}>
        <div className="xs-inner">
          <div className="xs-row xs-cols" style={gridStyle}>
            <div className="xs-num" />
            {sheet.head.map((_, i) => (
              <div key={i} className={`xs-colhead ${i === sheet.main && cur ? "on" : ""}`}>
                {COLS[i]}
              </div>
            ))}
          </div>
          <div className="xs-row xs-head" style={gridStyle}>
            <div className="xs-num">1</div>
            {sheet.head.map((h, i) => (
              <div key={i} className="xs-cell">
                {blank ? "" : h}
              </div>
            ))}
          </div>
          {rows.map((r, ri) => (
            <div
              key={ri}
              className={`xs-row ${ri === selIdx ? "sel" : ""}`}
              style={gridStyle}
              onClick={() => setSel(ri)}
              onDoubleClick={() => r.link && window.open(r.link, "_blank", "noopener,noreferrer")}
            >
              <div className="xs-num">{ri + 2}</div>
              {r.cells.map((c, ci) => (
                <div key={ci} className={`xs-cell ${c.num ? "num" : ""} ${c.tone || ""} ${c.bold ? "bold" : ""} ${ri === selIdx && ci === sheet.main ? "cursor" : ""}`}>
                  {c.v}
                </div>
              ))}
            </div>
          ))}
          {!blank && rows.length === 0 && sheet.empty && (
            <div className="xs-row" style={gridStyle}>
              <div className="xs-num">2</div>
              <div className="xs-cell xs-empty" style={{ gridColumn: `2 / span ${colCount}` }}>
                {sheet.empty}
              </div>
            </div>
          )}
          {Array.from({ length: filler }, (_, i) => (
            <div key={`f${i}`} className="xs-row" style={gridStyle}>
              <div className="xs-num">{rows.length + 2 + i + (!blank && rows.length === 0 && sheet.empty ? 1 : 0)}</div>
              {sheet.head.map((_, ci) => (
                <div key={ci} className="xs-cell" />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="xs-tabs" role="tablist" aria-label="시트">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={`xs-tab ${tab === t.key ? "on" : ""}`}
            onClick={() => {
              setTab(t.key);
              setSel(0);
              setBlank(false);
            }}
          >
            {t.name}
          </button>
        ))}
        <span className="xs-plus" aria-hidden="true">
          +
        </span>
      </div>
      <div className="xs-status">
        <div>준비{stamp ? ` · 마지막 새로 고침 ${stamp}` : ""}</div>
        <div className="xs-status-right">
          {stats.avg !== null && <span>평균: {stats.avg.toFixed(2)}%</span>}
          <span>개수: {stats.count}</span>
          <span>Esc: 빈 시트</span>
          <span>100%</span>
        </div>
      </div>
    </div>
  );
}
