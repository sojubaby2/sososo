// lib/themeTrend.js
//
// [2026-12-07 신설] "요즘 뜨는 테마" — 우리 사이트에 들어온 속보 수로 만드는 테마 순위
//   재성님: "1,2,3번 먼저" 중 3번(이번 주 뜨는 테마 순위)
//
// 재료: 우리 속보뿐입니다(주가·거래소 자료를 전혀 쓰지 않음). 다른 사이트에 없는 우리만의 자료입니다.
//
// 어떻게 재나
//   "속보 비중"으로 비교합니다 — 그 기간 전체 속보 중 이 테마가 차지한 몫(%).
//   건수로만 비교하면 주말(속보가 적은 날)이 낀 쪽이 무조건 불리해져서, 몫으로 봅니다.
//   · 최근 N일의 몫 − 그 앞 N일의 몫 = 얼마나 떴나(%p)
//   · N은 쌓인 날짜에 맞춰 자동으로 늘어납니다: 처음엔 2~3일씩, 2주 치가 쌓이면 "이번 주 vs 지난주"(7일씩).
//
// 저장: 속보 목록은 최근 300건(4~5일 치)만 남기 때문에, 날짜별 테마 건수를 Redis 한 칸에 따로 모아 둡니다(35일 치).
//   새 저장 명령을 속보마다 보내지 않고, 이 순위를 만들 때(서버 조각마다 30분에 한 번) 읽고 바뀐 날만 다시 씁니다.
//   → 추가 비용은 사실상 0(하루 수십 번 읽기·쓰기).

import { getRedis } from "./redis";
import { memo } from "./memoCache";
import { getRecentFeed, kstDateOf } from "./recentFeed";
import { extractThemes } from "./todayBrief";

const KEY = "themetrend:daily:v1";
const KEEP_DAYS = 35;
const MEMO_MS = 30 * 60 * 1000;
const WRITE_GAP_MS = 60 * 60 * 1000;

const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 속보 목록 → { 날짜: { _all: 전체 건수, 테마: 건수 } }
export function countByDay(items) {
  const days = {};
  for (const it of items || []) {
    const d = kstDateOf(it?.pubDate);
    if (!d) continue;
    const row = (days[d] = days[d] || { _all: 0 });
    row._all++;
    for (const th of extractThemes(it)) row[th] = (row[th] || 0) + 1;
  }
  return days;
}

// 저장본과 방금 센 것을 합침 — 날짜·테마마다 큰 쪽(속보 목록의 맨 끝 날은 일부만 남아 있어서)
export function mergeDays(stored, counted, today) {
  const out = {};
  const from = addDays(today, -KEEP_DAYS);
  let changed = false;
  for (const [d, row] of Object.entries(stored || {})) {
    if (d >= from && d <= today) out[d] = { ...row };
    else changed = true;
  }
  for (const [d, row] of Object.entries(counted || {})) {
    if (d < from || d > today) continue;
    const cur = (out[d] = out[d] || {});
    for (const [k, v] of Object.entries(row)) {
      if ((cur[k] || 0) < v) {
        cur[k] = v;
        changed = true;
      }
    }
  }
  return { days: out, changed };
}

// 순위 계산
export function computeTrend(days, today) {
  const dates = Object.keys(days || {}).sort();
  if (!dates.length) return null;
  const first = dates[0];
  const span = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / 86400000) + 1; // 쌓인 날짜 수(오늘 포함)
  const win = Math.max(1, Math.min(7, Math.floor(span / 2)));
  const sum = (fromIso, toIso) => {
    const m = { _all: 0 };
    for (const d of dates) {
      if (d < fromIso || d > toIso) continue;
      for (const [k, v] of Object.entries(days[d])) m[k] = (m[k] || 0) + v;
    }
    return m;
  };
  const cur = sum(addDays(today, -(win - 1)), today);
  const prev = span >= 2 ? sum(addDays(today, -(2 * win - 1)), addDays(today, -win)) : { _all: 0 };
  const share = (m, k) => (m._all > 0 ? ((m[k] || 0) / m._all) * 100 : 0);
  const sparkDates = [];
  for (let i = Math.min(13, span - 1); i >= 0; i--) sparkDates.push(addDays(today, -i));
  const rows = Object.keys(cur)
    .filter((k) => k !== "_all")
    .map((theme) => {
      const c = cur[theme] || 0;
      const p = prev[theme] || 0;
      const cs = share(cur, theme);
      const ps = share(prev, theme);
      return {
        theme,
        cur: c,
        prev: p,
        curShare: Math.round(cs * 10) / 10,
        prevShare: Math.round(ps * 10) / 10,
        delta: Math.round((cs - ps) * 10) / 10,
        isNew: p === 0,
        spark: sparkDates.map((d) => days[d]?.[theme] || 0),
      };
    });
  const hasPrev = prev._all > 0;
  // 뜨는 테마: 최근 속보가 3건 이상이고 몫이 늘어난 것 — 늘어난 폭이 큰 순
  const risers = rows
    .filter((r) => r.cur >= 3 && (!hasPrev || r.delta > 0))
    .sort((a, b) => (hasPrev ? b.delta - a.delta : 0) || b.cur - a.cur)
    .slice(0, 12);
  // 식는 테마: 앞 기간엔 3건 이상이었는데 몫이 줄어든 것
  const prevOnly = Object.keys(prev).filter((k) => k !== "_all" && !(k in cur));
  const fallers = hasPrev
    ? [
        ...rows.filter((r) => r.prev >= 3 && r.delta < 0),
        ...prevOnly
          .filter((k) => prev[k] >= 3)
          .map((theme) => ({ theme, cur: 0, prev: prev[theme], curShare: 0, prevShare: Math.round(share(prev, theme) * 10) / 10, delta: -Math.round(share(prev, theme) * 10) / 10, isNew: false, spark: sparkDates.map((d) => days[d]?.[theme] || 0) })),
      ]
        .sort((a, b) => a.delta - b.delta)
        .slice(0, 6)
    : [];
  const most = [...rows].sort((a, b) => b.cur - a.cur).slice(0, 12);
  return {
    today,
    win,
    span,
    weekly: win === 7,
    hasPrev,
    label: win === 7 ? "이번 주" : win === 1 ? "오늘" : `최근 ${win}일`,
    prevLabel: win === 7 ? "지난주" : win === 1 ? "어제" : `그 전 ${win}일`,
    total: cur._all,
    prevTotal: prev._all,
    sparkDates,
    risers,
    fallers,
    most,
  };
}

async function build() {
  const today = kstToday();
  const items = await getRecentFeed();
  const counted = countByDay(items);
  const redis = getRedis();
  let stored = null;
  if (redis) {
    try {
      const raw = await redis.get(KEY);
      stored = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      stored = null;
    }
  }
  const { days, changed } = mergeDays(stored?.days, counted, today);
  const lastWrite = stored?.savedAt ? Date.parse(stored.savedAt) : 0;
  const missingDay = Object.keys(days).some((d) => !stored?.days?.[d]);
  // 바뀌었어도 한 시간에 한 번만 다시 씀(새 날짜가 생겼으면 바로)
  if (redis && changed && (missingDay || Date.now() - lastWrite > WRITE_GAP_MS)) {
    await redis.set(KEY, { savedAt: new Date().toISOString(), days }, { ex: (KEEP_DAYS + 10) * 86400 }).catch(() => {});
  }
  const trend = computeTrend(days, today);
  return trend ? { ...trend, updatedAt: new Date().toISOString() } : null;
}

export function getThemeTrend() {
  return memo("theme-trend", MEMO_MS, build).catch(() => null);
}
