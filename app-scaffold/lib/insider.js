// lib/insider.js
//
// [2026-12-07 신설] "내부자 매매" — 임원·주요주주가 자기 회사 주식을 늘리거나 줄인 내역
//   재성님: "허전해졌으니까 채울만한거 아이디어 내봐" → "1,2,3번 먼저" 중 1번(회사 사람들이 산 종목)
//
// 자료: 전부 금융감독원 DART 공식 API(무료, 공시 일정과 같은 열쇠 DART_API_KEY) — 주가(시세) 자료가 아닙니다.
//   ① 누가 언제 냈나: 지분공시 목록 중 "임원ㆍ주요주주특정증권등소유상황보고서"(최근 7일)
//   ② 몇 주 늘고 줄었나: 회사별 "임원ㆍ주요주주 소유보고"(elestock) — 보고자·직위·늘거나 준 주식 수·지분율
//
// ★ 알아 둘 점(화면에도 적어 둠)
//   · "늘었다"에는 장에서 산 것뿐 아니라 스톡옵션 행사·증여·상여·유상증자 참여도 섞여 있습니다. DART의 이 자료는
//     "왜 늘었는지"를 따로 주지 않아서, 정확한 사유는 공시 원문 링크로 확인하게 했습니다.
//   · 금액(얼마어치)은 넣지 않았습니다 — 금액을 내려면 주가가 필요한데, 시세는 쓰지 않기로 했기 때문입니다.
//   · 처음 보고하는 사람(새로 임원이 된 사람이 원래 갖고 있던 주식을 신고)은 "새로 신고"로 따로 표시하고 순위에서 뺍니다.
//
// 호출 수: 목록 몇 번 + 새로 나온 공시가 있는 회사만 한 번씩. 한 번에 회사 40곳까지만(2026-12-08에 160 → 40) 하고 나머지는 다음 시간에 이어서.
//   이미 읽은 공시는 다시 읽지 않습니다(저장본에 표시). 하루 수백 번 수준 — 한도(2만 건)에 한참 못 미칩니다.
//
// 저장: 실적 캘린더(lib/earnings.js)와 같은 방식.
//   방문자는 저장해 둔 자료를 "항상 바로" 받고, 새로 받는 일은 매시 15분 예약 실행(custom-worker.js)이 뒤에서 합니다.
//   Cloudflare에서는 DART 접속이 자주 막혀서 Vercel 쪽 같은 주소에 먼저 맡깁니다.

import { getRedis } from "./redis";
import { memo } from "./memoCache";
import { dartGet, fetchList, mapLimit, kstTodayIso } from "./disclosures";
import { dartHealthy, takeBudget, pause } from "./dartGuard"; // [2026-12-08] DART 아껴 부르기

const LAST_GOOD_KEY = "insider:last-good:v1";
const LIST_DAYS = 7; // 목록을 받을 기간
const KEEP_DAYS = 14; // 화면·저장본에 남길 기간
const MAX_CORPS_PER_RUN = 40; // [2026-12-08] 160 → 40 (DART 과다 접속 차단을 겪은 뒤 크게 줄임)
const BUDGET_MS = 28000;
const MAX_TRIES = 4; // 세부 숫자가 아직 안 올라온 공시를 몇 번까지 다시 찾아볼지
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

// elestock 한 줄 → 우리가 쓰는 모양
export function rowFrom(e, it) {
  const diff = num(e.sp_stock_lmp_irds_cnt);
  const total = num(e.sp_stock_lmp_cnt);
  if (diff === null || total === null) return null;
  const role = String(e.isu_exctv_ofcps || "").trim();
  const major = String(e.isu_main_shrholdr || "").trim();
  return {
    rceptNo: String(e.rcept_no),
    date: isoOf(e.rcept_dt) || it.date,
    name: it.name,
    code: it.code,
    market: it.market,
    who: String(e.repror || "").trim(),
    role: role && role !== "-" ? role : "",
    reg: /등기/.test(String(e.isu_exctv_rgist_at || "")) && !/비등기/.test(String(e.isu_exctv_rgist_at || "")),
    major: major && major !== "-" ? major : "",
    diff,
    total,
    rate: num(e.sp_stock_lmp_rate),
    diffRate: num(e.sp_stock_lmp_irds_rate),
    // 처음 보고(전부가 "늘어난 주식")면 실제로 산 게 아니라 원래 갖고 있던 주식을 신고한 것
    first: diff > 0 && diff === total,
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
  if (!(await takeBudget("insider", MAX_CORPS_PER_RUN + 30))) return skip("이번 시간 몫을 다 씀");
  const today = kstTodayIso();
  const list = await fetchList("D", addDays(today, -LIST_DAYS), today, { pblntf_detail_ty: "D002" }, 30);
  if (!list.length) return skip("신고 목록을 못 받음");
  lastSkip = "";

  const keepFrom = addDays(today, -KEEP_DAYS);
  const rows = (last?.rows || []).filter((r) => r.date >= keepFrom);
  const done = { ...(last?.done || {}) }; // 접수번호 → 1(읽음) 또는 시도 횟수(음수)
  for (const k of Object.keys(done)) if (k.slice(0, 8) < keepFrom.replace(/-/g, "")) delete done[k];

  // 아직 안 읽은 공시가 있는 회사만(최신 공시가 있는 회사부터)
  const pendingByCorp = new Map();
  for (const it of list) {
    if (done[it.rceptNo] === 1) continue;
    if (!pendingByCorp.has(it.corpCode)) pendingByCorp.set(it.corpCode, []);
    pendingByCorp.get(it.corpCode).push(it);
  }
  const corps = [...pendingByCorp.entries()].slice(0, MAX_CORPS_PER_RUN);
  const t0 = Date.now();
  const have = new Set(rows.map((r) => `${r.rceptNo}:${r.who}`));
  let fails = 0;
  await mapLimit(corps, 2, async ([corpCode, items]) => {
    if (Date.now() - t0 > BUDGET_MS) return;
    if (fails >= 3) return; // 연달아 못 받으면 DART가 막힌 것 — 더 두드리지 않고 이번 차례는 그만
    await pause(200);
    const j = await dartGet("elestock.json", { corp_code: corpCode }, 0);
    if (j) fails = 0;
    if (!j) {
      fails++;
      // 못 받음(시간 초과 등) → 다음에 다시. 단, 신고 내역이 아주 긴 큰 회사는 매번 시간 초과가 나므로 몇 번 해 보고 그만둠.
      for (const it of items) {
        const tries = (typeof done[it.rceptNo] === "number" && done[it.rceptNo] < 0 ? -done[it.rceptNo] : 0) + 1;
        done[it.rceptNo] = tries >= MAX_TRIES ? 1 : -tries;
      }
      return;
    }
    const all = j.status === "000" && Array.isArray(j.list) ? j.list : [];
    for (const it of items) {
      const hits = all.filter((e) => String(e.rcept_no) === it.rceptNo);
      if (hits.length) {
        for (const e of hits) {
          const row = rowFrom(e, it);
          if (!row || have.has(`${row.rceptNo}:${row.who}`)) continue;
          have.add(`${row.rceptNo}:${row.who}`);
          rows.push(row);
        }
        done[it.rceptNo] = 1;
      } else {
        // 목록에는 있는데 세부 숫자가 아직 안 올라온 경우 — 몇 번 더 찾아보고 그만둠
        const tries = (typeof done[it.rceptNo] === "number" && done[it.rceptNo] < 0 ? -done[it.rceptNo] : 0) + 1;
        done[it.rceptNo] = tries >= MAX_TRIES ? 1 : -tries;
      }
    }
  });
  rows.sort((a, b) => (a.rceptNo < b.rceptNo ? 1 : a.rceptNo > b.rceptNo ? -1 : 0));
  const left = list.filter((it) => done[it.rceptNo] !== 1).length;
  return { updatedAt: new Date().toISOString(), today, rows, done, left, listed: list.length };
}

const hasData = (d) => Boolean(d && Array.isArray(d.rows) && d.rows.length);

async function fromVercel() {
  if (process.env.VERCEL) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 50000);
  try {
    const res = await fetch("https://sososo-xi.vercel.app/api/insider?refresh=1&full=1", { signal: ctl.signal, cache: "no-store" });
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
  // 아직 덜 읽은 공시가 많으면 1분만 지나도 이어서(처음 채울 때), 다 읽었으면 20분에 한 번만
  const guard = refresh ? (last?.left > 20 ? 60 * 1000 : GUARD_MS) : Infinity;
  if (hasData(last) && (!refresh || age < guard)) return age > 6 * 3600 * 1000 ? { ...last, stale: true } : last;
  // 방문자는 새로 받느라 기다리지 않음 — 저장본이 아직 없으면 "자료 없음"으로 바로 답하고, 받는 일은 예약 실행(refresh=1) 몫
  if (!refresh) return null;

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

export function getInsiderData(opts = {}) {
  if (opts.refresh) return load(true).catch(() => null);
  return memo("insider-data", 5 * 60 * 1000, () => load(false)).catch(() => null);
}

// 화면용 정리(회사별 묶기·직위 글자)는 lib/insiderView.js — 브라우저에서도 쓰려고 따로 뒀습니다.
export { rankOfRole, roleText, groupByCompany } from "./insiderView";

// 화면으로 보낼 가벼운 모양(저장용 표시는 뺌)
export function publicView(data, max = 400) {
  if (!data) return null;
  return {
    updatedAt: data.updatedAt,
    savedAt: data.savedAt,
    today: data.today,
    stale: !!data.stale,
    rows: (data.rows || []).slice(0, max),
  };
}
