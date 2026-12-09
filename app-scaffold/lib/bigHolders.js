// lib/bigHolders.js
//
// [2026-12-07 신설] "큰손 지분 변동" — 지분 5% 이상 가진 주주(국민연금·자산운용사·외국계 펀드·대주주)의 지분이 늘거나 준 신고
//   재성님: "4번, 5번, 6번, 9번 만들고" 중 5번
//
// 자료: 금융감독원 DART 공식 API(무료, DART_API_KEY) — 주가 자료가 아닙니다.
//   ① 지분공시 목록 중 "주식등의대량보유상황보고서"(최근 7일)
//   ② 회사별 "대량보유 상황보고"(majorstock) — 보고자·보유 주식 수와 비율·늘거나 준 양·보고 사유
//
// 방식은 내부자 매매(lib/insider.js)와 똑같습니다: 방문자는 저장본을 바로 받고, 새로 받는 일은 매시 15분 예약 실행이 뒤에서.
//   한 번에 회사 40곳까지만(2026-12-08에 120 → 40) 하고 나머지는 다음 시간에 이어서. 이미 읽은 공시는 다시 읽지 않습니다.

import { getRedis } from "./redis";
import { memo } from "./memoCache";
import { dartGet, fetchList, mapLimit, kstTodayIso } from "./disclosures";
import { dartHealthy, takeBudget, pause } from "./dartGuard"; // [2026-12-08] DART 아껴 부르기

const LAST_GOOD_KEY = "bigholders:last-good:v1";
const LIST_DAYS = 7;
const KEEP_DAYS = 14;
const MAX_CORPS_PER_RUN = 40; // [2026-12-08] 120 → 40 (DART 과다 접속 차단을 겪은 뒤 크게 줄임)
const BUDGET_MS = 25000;
const MAX_TRIES = 4;
const GUARD_MS = 20 * 60 * 1000;

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const num = (v) => {
  const s = String(v ?? "").replace(/,/g, "").trim();
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};
const isoOf = (ymd) => {
  const s = String(ymd || "").replace(/\D/g, "");
  return s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : null;
};

export function holderRowFrom(e, it) {
  const rate = num(e.stkrt);
  const diffRate = num(e.stkrt_irds);
  if (rate === null) return null;
  return {
    rceptNo: String(e.rcept_no),
    date: isoOf(e.rcept_dt) || it.date,
    name: it.name,
    code: it.code,
    market: it.market,
    who: String(e.repror || "").trim(),
    kind: String(e.report_tp || "").trim(), // 일반 / 약식 / 변경
    shares: num(e.stkqy),
    diff: num(e.stkqy_irds),
    rate,
    diffRate,
    why: String(e.report_resn || "").replace(/\s+/g, " ").trim().slice(0, 80),
    // 처음 5%를 넘겨서 새로 신고한 경우(전부가 "늘어난 비율")
    first: diffRate !== null && diffRate > 0 && Math.abs(diffRate - rate) < 0.005,
  };
}

// [2026-12-09] 이번 차례에 왜 못 돌았는지(점검용 — ?refresh=1 답에 같이 나옴)
let lastSkip = "";
const skip = (why) => {
  lastSkip = why;
  return null;
};
export const lastSkipReason = () => lastSkip;

async function collect(last) {
  // [2026-12-08] 공시 일정 수집이 최근에 성공했을 때만(=DART가 멀쩡할 때만) 움직이고, 이번 시간 몫 안에서만 부름
  if (!(await dartHealthy())) return skip("DART 쉬는 중(공시 일정 수집이 최근 2시간 안에 성공한 적 없음)");
  if (!(await takeBudget("big", MAX_CORPS_PER_RUN + 30))) return skip("이번 시간 몫을 다 씀");
  const today = kstTodayIso();
  const list = await fetchList("D", addDays(today, -LIST_DAYS), today, { pblntf_detail_ty: "D001" }, 20);
  if (!list.length) return skip("신고 목록을 못 받음");
  lastSkip = "";
  const keepFrom = addDays(today, -KEEP_DAYS);
  const rows = (last?.rows || []).filter((r) => r.date >= keepFrom);
  const done = { ...(last?.done || {}) };
  for (const k of Object.keys(done)) if (k.slice(0, 8) < keepFrom.replace(/-/g, "")) delete done[k];
  const bump = (no) => {
    const tries = (typeof done[no] === "number" && done[no] < 0 ? -done[no] : 0) + 1;
    done[no] = tries >= MAX_TRIES ? 1 : -tries;
  };
  const pending = new Map();
  for (const it of list) {
    if (done[it.rceptNo] === 1) continue;
    if (!pending.has(it.corpCode)) pending.set(it.corpCode, []);
    pending.get(it.corpCode).push(it);
  }
  const corps = [...pending.entries()].slice(0, MAX_CORPS_PER_RUN);
  const t0 = Date.now();
  const have = new Set(rows.map((r) => `${r.rceptNo}:${r.who}`));
  let fails = 0;
  await mapLimit(corps, 2, async ([corpCode, items]) => {
    if (Date.now() - t0 > BUDGET_MS) return;
    if (fails >= 3) return; // 연달아 못 받으면 DART가 막힌 것 — 더 두드리지 않고 이번 차례는 그만
    await pause(200);
    const j = await dartGet("majorstock.json", { corp_code: corpCode }, 0);
    if (j) fails = 0;
    if (!j) {
      fails++;
      for (const it of items) bump(it.rceptNo);
      return;
    }
    const all = j.status === "000" && Array.isArray(j.list) ? j.list : [];
    for (const it of items) {
      const hits = all.filter((e) => String(e.rcept_no) === it.rceptNo);
      if (!hits.length) {
        bump(it.rceptNo);
        continue;
      }
      for (const e of hits) {
        const row = holderRowFrom(e, it);
        if (!row || have.has(`${row.rceptNo}:${row.who}`)) continue;
        have.add(`${row.rceptNo}:${row.who}`);
        rows.push(row);
      }
      done[it.rceptNo] = 1;
    }
  });
  rows.sort((a, b) => (a.rceptNo < b.rceptNo ? 1 : a.rceptNo > b.rceptNo ? -1 : 0));
  return { updatedAt: new Date().toISOString(), today, rows, done, left: list.filter((it) => done[it.rceptNo] !== 1).length, listed: list.length };
}

const hasData = (d) => Boolean(d && Array.isArray(d.rows) && d.rows.length);

async function fromVercel() {
  if (process.env.VERCEL) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 50000);
  try {
    const res = await fetch("https://sososo-xi.vercel.app/api/big-holders?refresh=1&full=1", { signal: ctl.signal, cache: "no-store" });
    if (!res.ok) return null;
    const j = await res.json();
    return hasData(j) ? { ...j, via: "vercel" } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function load(refresh) {
  const redis = getRedis();
  let last = null;
  if (redis) {
    try {
      const raw = await redis.get(LAST_GOOD_KEY);
      last = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      last = null;
    }
  }
  const age = Date.now() - (last?.savedAt ? Date.parse(last.savedAt) : NaN);
  const guard = refresh ? (last?.left > 10 ? 60 * 1000 : GUARD_MS) : Infinity;
  if (hasData(last) && (!refresh || age < guard)) return age > 6 * 3600 * 1000 ? { ...last, stale: true } : last;
  if (!refresh) return null; // 방문자는 기다리지 않음

  let fresh = await fromVercel();
  if (!hasData(fresh)) {
    try {
      const mine = await collect(last);
      if (hasData(mine)) fresh = mine;
    } catch {
      // fresh 그대로
    }
  }
  if (hasData(fresh)) {
    fresh = { ...fresh, savedAt: new Date().toISOString() };
    if (redis) await redis.set(LAST_GOOD_KEY, fresh, { ex: 20 * 86400 }).catch(() => {});
    return fresh;
  }
  return hasData(last) ? { ...last, stale: true } : null;
}

export function getBigHolderData(opts = {}) {
  if (opts.refresh) return load(true).catch(() => null);
  return memo("bigholders-data", 5 * 60 * 1000, () => load(false)).catch(() => null);
}
