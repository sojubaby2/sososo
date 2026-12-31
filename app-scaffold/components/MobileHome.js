"use client";

// components/MobileHome.js
//
// [2026-11-03 신설] 휴대폰 홈 "속보" 탭 새 디자인 (PC에서는 보이지 않음 — .m-only)
//   재성님: "모바일 화면은 뭔가 메뉴들도 눈에 잘 안 들어오고 불편한 느낌이 많아 — 다시 디자인해서 진행해봐"
//
//   예전(숏폼): 속보 한 건이 화면 하나 → 위로 밀어야 다음 속보, 다른 메뉴는 "전체" 안에 숨어 있었음.
//   이제:
//     ① 바로가기 4칸 — 장전 브리핑 · 장 마감 브리핑 · 신고가 돌파 · 공모주/공시 (오늘 상태가 같이 보임)
//     ② 지금 뜨는 테마 — 가로로 넘기는 칩. 누르면 그 테마 속보만(다시 누르면 전체)
//     ③ 속보 목록 — 스크롤만 하면 계속 이어서 보임. 카드마다 관련주(누르면 차트)·관심·공유·원문
//   예전 숏폼 화면(components/MobileShorts.js)은 지우지 않았습니다 — lib/mobileLayout.js에서 "shorts"로 바꾸면 되돌아갑니다.

// [2026-11-30 전면 개편] 재성님: "모바일 화면이 아무리봐도 불편해 뉴스도 눈에 잘 안들어오고 — 아예 혁신적으로 싹 바꿔야될거같아"
//   → 시안 3개 중 "A. 속보 전광판"으로 결정 + "최상단에 시장 전체 흐름을 볼 수 있는 걸 추가".
//   이제(위에서부터):
//     ① 시장 흐름 — 오늘 한 문장 + 코스피·코스닥·나스닥 + 지금 강한 테마·약한 테마 (누르면 시장 탭)
//     ② 거르기 단추 3개 — 전체 속보 / 내 관심종목 / 급등 뉴스
//     ③ 속보 줄 — 왼쪽에 시각, 오른쪽에 굵은 제목과 관련주(등락률). 한 화면에 5~6건.
//        제목을 누르면 요약·관련주 전부·관심 담기·공유·원문이 펼쳐집니다(평소엔 접어서 화면을 가볍게).
//   뺀 것: 바로가기 4칸·테마 칩 줄(아래 탭 "시장"·"브리핑"·"전체"에 같은 길이 있어 첫 화면에서는 뺌).
//          코드(QuickTiles·ThemeChips)는 지우지 않고 남겨 뒀습니다.

import Link from "next/link";
import { Fragment, useMemo, useState } from "react";
import { Sunrise, BarChart3, Crown, Ticket, ChevronRight, Star, Share2, ExternalLink, AlertTriangle, ChevronDown, X } from "lucide-react";
import { openStockChart } from "../lib/openStockChart";
import { useWatchlist } from "../lib/watchlist";
import { useKeywords, matchKeyword } from "../lib/keywords"; // [2026-12-29] 관심 키워드
import { seenIndex } from "../lib/lastSeen";
import UsChips, { usFirst } from "./UsStocks"; // [2026-12-30] 미국 종목 칩(한국 종목과 같은 줄)
import NewsShare from "./NewsShare";
import { useNavBadges } from "./Header";
import LivePct from "./LivePct"; // [2026-11-04] 등락률 칸을 부드럽게
import { useAthBreakouts } from "./AthBreakoutPanel";
import { FRESH_MINUTES, HOT_TAGS, agoText, isNum, minutesAgo, pct, splitTags, themeStats, todaysOf, tone, useNow, kstParts, hhmm } from "./MobileFeed";

const PAGE = 25; // 처음에 보여 줄 속보 수(더 보기로 25개씩)
const AD_AFTER = [5, 16]; // 이 번째 카드 다음에 광고(최대 2개)
const CHIP_COUNT = 10;

// ① 바로가기 4칸
function QuickTiles({ onOpenMarket }) {
  const badges = useNavBadges();
  const ath = useAthBreakouts();
  const athN = ath?.items?.length || 0;
  const brief = badges["/briefing"];
  const mk = badges["/market"];
  const ipo = badges["/ipo"];
  const tiles = [
    {
      key: "brief",
      href: "/briefing",
      Icon: Sunrise,
      title: "장전 브리핑",
      sub: brief?.text === "오늘" ? "오늘 나왔어요" : "매일 07:40",
      on: brief?.text === "오늘",
    },
    {
      key: "market",
      href: "/market",
      Icon: BarChart3,
      title: "장 마감 브리핑",
      sub: mk?.text === "오늘" ? "오늘 나왔어요" : "매일 장 마감 뒤",
      on: mk?.text === "오늘",
    },
    {
      key: "ath",
      Icon: Crown,
      title: "신고가 돌파",
      sub: athN > 0 ? `${athN}종목 돌파 중` : ath?.status === "live" ? "장중 실시간" : "상장 이후 최고가",
      on: athN > 0,
      hot: athN > 0,
      onClick: onOpenMarket,
    },
    {
      key: "ipo",
      href: "/ipo",
      Icon: Ticket,
      title: "공모주 · 공시",
      sub: ipo?.text ? (ipo.hot ? `${ipo.text} 진행 중` : `청약 ${ipo.text}`) : "청약·공시 일정",
      on: Boolean(ipo?.text),
      hot: Boolean(ipo?.hot),
    },
  ];
  return (
    <nav className="mh-quick" aria-label="바로가기">
      {tiles.map((t) => {
        const inner = (
          <>
            <span className={`mh-q-ico ${t.hot ? "hot" : ""}`}>
              <t.Icon size={20} strokeWidth={2} />
            </span>
            <span className="mh-q-txt">
              <b>{t.title}</b>
              <small className={t.on ? "on" : ""}>{t.sub}</small>
            </span>
            <ChevronRight size={16} className="mh-q-go" aria-hidden="true" />
          </>
        );
        return t.href ? (
          <Link key={t.key} href={t.href} className="mh-q">
            {inner}
          </Link>
        ) : (
          <button key={t.key} type="button" className="mh-q" onClick={t.onClick}>
            {inner}
          </button>
        );
      })}
    </nav>
  );
}

// ② 지금 뜨는 테마 칩
function ThemeChips({ items, active, onPick }) {
  const chips = useMemo(() => themeStats(todaysOf(items)).slice(0, CHIP_COUNT), [items]);
  if (!chips.length) return null;
  return (
    <div className="mh-chips-wrap">
      <div className="mh-sec-head">
        <h2>지금 뜨는 테마</h2>
        <span>누르면 그 테마 속보만</span>
      </div>
      <div className="mh-chips" role="tablist" aria-label="테마로 거르기">
        <button type="button" role="tab" aria-selected={!active} className={`mh-chip ${!active ? "on" : ""}`} onClick={() => onPick(null)}>
          전체
        </button>
        {chips.map((c) => {
          const on = active === c.theme;
          return (
            <button
              key={c.theme}
              type="button"
              role="tab"
              aria-selected={on}
              className={`mh-chip ${on ? "on" : ""}`}
              onClick={() => onPick(on ? null : c.theme)}
            >
              <span className="mh-chip-nm">{c.theme}</span>
              {isNum(c.avg) && <span className={`mono ${tone(c.avg)}`}>{pct(c.avg)}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ① 시장 흐름 — 맨 위 검은 칸
//   brief: 홈 화면이 만든 "오늘 한 문장"(lib/todayBrief.js) / worldIndices: 세계 지수(/api/world-indices)
const PULSE_KEYS = ["kr", "kq", "us-nasdaq"];
const PULSE_NAMES = { kr: "코스피", kq: "코스닥", "us-nasdaq": "나스닥" };
// [2026-11-30 변경] 재성님: "상단에 '한국을 움직인 건…' 대신 '현재 속보 발행량이 많은 테마는 로봇입니다' 식으로 실시간 반영"
//   → 맨 위 한 문장을 "지금 속보가 가장 많이 나오는 테마"로 바꿨습니다.
//     최근 1시간 속보를 세고(1시간 안에 테마 속보가 3건이 안 되면 오늘 전체로), 속보가 새로 들어올 때마다 바로 다시 셉니다.
const HOT_WINDOW_MIN = 60;
export function hottestTheme(items, now) {
  const recent = items.filter((n) => {
    const m = minutesAgo(n.ts, now);
    return m !== null && m <= HOT_WINDOW_MIN;
  });
  const pickTop = (list) => themeStats(list)[0] || null; // themeStats는 속보 수 많은 순으로 줌
  let scope = "최근 1시간";
  let pool = recent;
  let top = pickTop(recent);
  if (!top || top.count < 3) {
    scope = "오늘";
    pool = todaysOf(items);
    top = pickTop(pool);
  }
  if (!top) return null;
  return { ...top, scope, total: pool.length };
}

function MarketPulse({ brief, worldIndices, items, now, onOpenMarket, onPickTheme }) {
  const d = brief?.domestic;
  // 1분 단위로만 다시 세도록(now는 자주 바뀜) 분 단위 값에 묶어 둠
  const nowMin = Math.floor(new Date(now).getTime() / 60000);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const hot = useMemo(() => hottestTheme(items, now), [items, nowMin]);
  const idx = useMemo(() => {
    const all = Array.isArray(worldIndices?.items) ? worldIndices.items : [];
    return PULSE_KEYS.map((k) => all.find((it) => it.key === k)).filter(Boolean);
  }, [worldIndices]);
  // 오늘 속보에 2건 이상 나온 테마 가운데 평균 등락률이 가장 높은 둘·가장 낮은 하나
  const { strong, weak } = useMemo(() => {
    const rows = themeStats(todaysOf(items)).filter((r) => isNum(r.avg) && r.count >= 2);
    const byAvg = [...rows].sort((a, b) => b.avg - a.avg);
    const strong = byAvg.filter((r) => r.avg > 0).slice(0, 2);
    const last = byAvg[byAvg.length - 1];
    const weak = last && last.avg < 0 && !strong.includes(last) ? last : null;
    return { strong, weak };
  }, [items]);
  if (!hot && !d?.lead && !idx.length && !strong.length) return null;
  return (
    <section className="mh2-pulse" aria-label="시장 흐름">
      <button type="button" className="mh2-pulse-main" onClick={onOpenMarket}>
        <span className="mh2-pulse-top">
          <span className="mh2-pulse-lbl">
            <i className="mh2-live" aria-hidden="true" /> {hot ? "지금 속보 흐름" : d?.label || "시장 흐름"}
          </span>
          <span className="mh2-pulse-go">
            시장 자세히 <ChevronRight size={14} aria-hidden="true" />
          </span>
        </span>
        {hot ? (
          <>
            <span className="mh2-pulse-lead">
              지금 속보가 가장 많은 테마는 <b>{hot.theme}</b>
              {isNum(hot.avg) && <em className={tone(hot.avg)}> {pct(hot.avg)}</em>}
            </span>
            <span className="mh2-pulse-sub">
              {hot.scope} 속보 {hot.total}건 중 {hot.count}건
            </span>
          </>
        ) : (
          d?.lead && (
            <span className="mh2-pulse-lead">
              {d.lead.before}
              <b>{d.lead.highlight}</b>
              {d.lead.after}
            </span>
          )
        )}
        {idx.length > 0 && (
          <span className="mh2-pulse-idx">
            {idx.map((it) => (
              <span key={it.key} className="mh2-ix">
                <small>{PULSE_NAMES[it.key]}</small>
                <b>{isNum(it.close) ? it.close.toLocaleString("ko-KR", { maximumFractionDigits: 0 }) : "—"}</b>
                <em className={tone(it.changePct)}>{isNum(it.changePct) ? pct(it.changePct) : ""}</em>
              </span>
            ))}
          </span>
        )}
      </button>
      {(strong.length > 0 || weak) && (
        <div className="mh2-pulse-themes">
          {strong.length > 0 && <span className="mh2-pt-lbl up">강한 테마</span>}
          {strong.map((r) => (
            <button key={r.theme} type="button" className="mh2-pt" onClick={() => onPickTheme(r.theme)}>
              {r.theme} <em className="up">{pct(r.avg)}</em>
            </button>
          ))}
          {weak && <span className="mh2-pt-lbl down">약한 테마</span>}
          {weak && (
            <button type="button" className="mh2-pt" onClick={() => onPickTheme(weak.theme)}>
              {weak.theme} <em className="down">{pct(weak.avg)}</em>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

// ③ 속보 한 줄 — 왼쪽 시각 / 오른쪽 제목·관련주. 제목을 누르면 자세한 내용이 펼쳐짐
const ROW_CHIPS = 3; // 접혀 있을 때 보여 줄 관련주 수
function FeedRow({ n, now, isNew, watched, onWatch }) {
  const [open, setOpen] = useState(false);
  const m = minutesAgo(n.ts, now);
  const fresh = m !== null && m < FRESH_MINUTES;
  const { tags: rawTags, text } = splitTags(n.headline);
  const tags = rawTags.filter((t) => t !== "속보");
  const stocks = n.stocks || [];
  const s0 = stocks[0];
  const p = kstParts(n.ts);
  const hasSum = n.summary && n.summary !== n.headline;
  // [2026-12-30] 접혀 있을 때는 한국·미국 합쳐 세 개. 미국 뉴스는 미국 종목이 먼저, 한국 종목이 있으면 최소 한 자리는 남김
  const us = n.usStocks || [];
  const usN = open ? us.length : usFirst(n) ? Math.min(us.length, stocks.length ? ROW_CHIPS - 1 : ROW_CHIPS) : Math.max(0, Math.min(us.length, ROW_CHIPS - stocks.length));
  const usChips = <UsChips list={us.slice(0, usN)} className="mh2-chip" mobile />;
  const shown = open ? stocks.slice(0, 8) : stocks.slice(0, usFirst(n) ? ROW_CHIPS - usN : ROW_CHIPS);
  const more = stocks.length - shown.length + (usFirst(n) || open ? us.length - usN : 0);

  return (
    <article className={`mh2-row ${fresh ? "fresh" : ""} ${isNew ? "is-new" : ""} ${open ? "open" : ""}`}>
      <div className="mh2-when">
        <b>{p ? hhmm(p) : ""}</b>
        {fresh ? <span className="mh2-now">{m < 1 ? "방금" : `${m}분 전`}</span> : <small>{agoText(m)}</small>}
      </div>
      <div className="mh2-body">
        <button type="button" className="mh2-title" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {tags.map((t) => (
            <span key={t} className={`mh2-tag ${HOT_TAGS.has(t) ? "hot" : ""}`}>
              {t}
            </span>
          ))}
          {text}
        </button>

        {open && hasSum && <p className="mh2-sum">{n.summary}</p>}

        {(shown.length > 0 || usN > 0 || n.theme) && (
          <div className="mh2-chips" aria-label="관련주">
            {usFirst(n) && usChips}
            {shown.map((s) => (
              <button
                key={s.code}
                type="button"
                className={`mh2-chip ${tone(s.change)}`}
                onClick={() => openStockChart({ code: s.code, name: s.name, market: s.market })}
                title={`${s.name} 자세히 보기`}
              >
                {s.catalyst && <AlertTriangle size={12} aria-label="악재" />}
                <b>{s.name}</b>
                <LivePct value={s.change} pending={s.pending} empty="—" news={s.newsCount} />
              </button>
            ))}
            {!usFirst(n) && usChips}
            {more > 0 && (
              <button type="button" className="mh2-chip more" onClick={() => setOpen(true)}>
                +{more}
              </button>
            )}
            {n.theme && <span className="mh2-theme">{n.theme}</span>}
          </div>
        )}

        {open && s0?.reason && <p className="mh2-why">왜 이 종목? {s0.reason}</p>}
        {open && (
          <div className="mh2-acts">
            {s0 && (
              <button type="button" className={`mh2-act ${watched ? "on" : ""}`} onClick={() => onWatch(s0)} aria-pressed={watched}>
                <Star size={15} fill={watched ? "currentColor" : "none"} /> {watched ? "관심 담김" : `${s0.name} 관심`}
              </button>
            )}
            <span className="mh2-act-gap" />
            <NewsShare text={text} stocks={stocks} us={n.usStocks} region={n.region} className="mh2-act" size={15} />
            {n.link && (
              <a className="mh2-act" href={n.link} target="_blank" rel="noopener noreferrer" aria-label="원문 기사 보기">
                <ExternalLink size={15} /> 원문
              </a>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

const SURGE_PCT = 5; // "급등 뉴스" = 관련주 가운데 +5% 이상인 종목이 있는 속보

// 휴대폰 속보 탭 전체
//   filter / onFilter: 홈 화면(app/HomeClient.js)이 가진 테마 거르기 상태(시장 탭 테마 레이더에서 넘어올 때도 씀)
export default function MobileHome({ items, newIds, filter, onFilter, onOpenMarket, brief = null, worldIndices = null, ad = null, seen = 0 }) {
  const now = useNow();
  const watch = useWatchlist();
  const keywords = useKeywords();
  const [limit, setLimit] = useState(PAGE);
  const [mode, setMode] = useState("all"); // all | watch | surge
  const activeTheme = filter?.kind === "theme" ? filter.value : null;
  const watchedCodes = useMemo(() => new Set(watch.list.map((s) => s.code)), [watch.list]);
  const list = useMemo(() => {
    let out = items;
    if (filter) {
      out =
        filter.kind === "theme"
          ? out.filter((n) => n.themes?.includes(filter.value) || n.theme === filter.value)
          : out.filter((n) => n.stocks?.some((s) => s.name === filter.value));
    }
    if (mode === "watch") out = out.filter((n) => n.stocks?.some((s) => watchedCodes.has(s.code)) || matchKeyword(`${n.headline} ${n.summary || ""}`, keywords.list));
    if (mode === "surge") out = out.filter((n) => n.stocks?.some((s) => isNum(s.change) && s.change >= SURGE_PCT));
    return out;
  }, [items, filter, mode, watchedCodes, keywords.list]);
  const mineCount = watch.list.length + keywords.list.length;
  const seenAt = !filter && mode === "all" ? seenIndex(list, seen) : -1;

  function pick(theme) {
    onFilter(theme ? { kind: "theme", value: theme } : null);
    setLimit(PAGE);
  }
  function pickMode(next) {
    setMode(next);
    setLimit(PAGE);
  }

  const MODES = [
    { key: "all", label: "전체 속보" },
    { key: "watch", label: `내 관심${mineCount ? ` ${mineCount}` : "종목"}` },
    // [2026-12-01] "급등 뉴스" 단추는 뺌 — 재성님: "급등뉴스 탭은 그냥 없애고" (PC·휴대폰 같이)
  ];
  const emptyText = filter
    ? "이 테마의 속보가 아직 없어요."
    : mode === "watch"
    ? mineCount
      ? "관심종목·키워드와 관련된 속보가 아직 없어요."
      : "아직 담은 게 없어요. 아래 관심 탭에서 종목이나 키워드를 담아 보세요."
    : mode === "surge"
    ? `관련주가 +${SURGE_PCT}% 넘게 오른 속보가 아직 없어요.`
    : "아직 들어온 속보가 없어요. 새 속보가 오면 여기에 바로 쌓여요.";

  return (
    <div className="mh mh2 m-only">
      <MarketPulse brief={brief} worldIndices={worldIndices} items={items} now={now} onOpenMarket={onOpenMarket} onPickTheme={pick} />

      <div className="mh2-bar">
        <div className="mh2-pills" role="tablist" aria-label="속보 거르기">
          {MODES.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={mode === t.key} className={`mh2-pill ${mode === t.key ? "on" : ""}`} onClick={() => pickMode(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {filter && (
          <div className="mh2-filter">
            <span>
              <b>{filter.value}</b> 속보만 보는 중 · {list.length}건
            </span>
            <button type="button" onClick={() => pick(null)}>
              전체 보기 <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {list.length === 0 ? (
        <p className="mh-empty">{emptyText}</p>
      ) : (
        <div className="mh2-list">
          {list.slice(0, limit).map((n, i) => (
            <Fragment key={n.id}>
              {i === seenAt && (
                <p className="mh2-seen">
                  <span>새 속보 {seenAt}건 · 여기부터는 지난번에 본 속보</span>
                </p>
              )}
              <FeedRow
                n={n}
                now={now}
                isNew={newIds?.has(n.id)}
                watched={n.stocks?.[0] ? watchedCodes.has(n.stocks[0].code) : false}
                onWatch={(s) => watch.toggle({ code: s.code, name: s.name, market: s.market })}
              />
              {ad && AD_AFTER.includes(i) && <div className="mh-ad">{ad}</div>}
            </Fragment>
          ))}
          {list.length > limit && (
            <button type="button" className="mh-more" onClick={() => setLimit((v) => v + PAGE)}>
              속보 더 보기 ({list.length - limit}건 남음)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
