// lib/companyInfo.js
//
// [2026-12-07 신설] 종목 화면(app/stock/[code])의 "회사 정보"와 "최근 3년 실적"
//   재성님: "4번, 5번, 6번, 9번 만들고" 중 4번(차트가 빠진 종목 화면 채우기)
//
// 자료: 금융감독원 DART 공식 API(무료, DART_API_KEY) — 주가 자료가 아닙니다.
//   ① 기업개황(company.json): 대표자·설립일·본사 주소·홈페이지·결산월
//   ② 단일회사 주요계정(fnlttSinglAcnt.json): 사업보고서의 매출·영업이익·순이익 — 한 번 부르면 최근 3개 연도가 같이 옴
//   ③ 회사 고유번호 목록(corpCode.xml): 종목코드 → DART 회사 번호(위 두 가지를 부를 때 필요)
//
// 어떻게 도나(비용·속도)
//   · 종목 화면은 Redis에서 "company:v1:종목코드" 한 칸만 읽습니다(아주 작음). 있으면 끝.
//   · 없으면 Vercel 쪽 /api/company?code= 에 맡깁니다(Cloudflare에서는 DART 접속이 자주 막힘).
//     Vercel이 DART에서 받아 Redis에 30일 보관 → 같은 종목은 한 달에 한 번만 DART를 부릅니다.
//   · DART에 없는 종목(ETF 등)은 "없음"을 3일 기억해서 매번 다시 묻지 않습니다.
//   · 못 받으면 그 칸만 안 보입니다(화면은 그대로).

import { getRedis } from "./redis";
import { memo } from "./memoCache";
import { dartGet } from "./disclosures";
import { unzip } from "./dartDoc";
import { dartHealthy, takeBudget } from "./dartGuard"; // [2026-12-08] DART 아껴 부르기

const DART = "https://opendart.fss.or.kr/api";
const MAP_KEY = "dart:corpmap:v1";
const infoKey = (code) => `company:v1:${code}`;
const KEEP_SEC = 30 * 86400;
const NONE_SEC = 3 * 86400;
const WAIT_SEC = 6 * 3600; // [2026-12-08] 못 받았을 때 이 시간 동안은 같은 종목을 다시 묻지 않음

const num = (v) => {
  const s = String(v ?? "").replace(/,/g, "").trim();
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

// ── 종목코드 → DART 회사 번호 ── (Vercel에서만 새로 만듦: 20MB쯤 되는 목록을 풀어야 해서 Cloudflare에는 무거움)
async function buildCorpMap() {
  const key = process.env.DART_API_KEY;
  if (!key) return null;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const res = await fetch(`${DART}/corpCode.xml?crtfc_key=${key}`, { signal: ctl.signal, cache: "no-store" });
    if (!res.ok) return null;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf[0] !== 0x50 || buf[1] !== 0x4b) return null;
    const files = await unzip(buf);
    if (!files.length) return null;
    const xml = new TextDecoder("utf-8").decode(files[0].bytes);
    const map = {};
    const re = /<corp_code>(\d{8})<\/corp_code>[\s\S]*?<stock_code>\s*([0-9A-Z]{6})\s*<\/stock_code>/g;
    let m;
    while ((m = re.exec(xml))) map[m[2]] = m[1];
    return Object.keys(map).length > 1000 ? map : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function getCorpMap() {
  return memo("dart-corpmap", 12 * 3600 * 1000, async () => {
    const redis = getRedis();
    if (redis) {
      const raw = await redis.get(MAP_KEY).catch(() => null);
      const saved = typeof raw === "string" ? JSON.parse(raw) : raw;
      if (saved && Object.keys(saved).length > 1000) return saved;
    }
    const map = await buildCorpMap();
    if (!map) throw new Error("회사 번호 목록을 못 받음");
    if (redis) await redis.set(MAP_KEY, map, { ex: 30 * 86400 }).catch(() => {});
    return map;
  });
}

function accountKey(nm) {
  const n = String(nm || "").replace(/\s/g, "");
  if (/^(매출액|수익\(매출액\)|영업수익|매출)$/.test(n)) return "rev";
  if (/^영업이익(\(손실\))?$/.test(n)) return "op";
  if (/^당기순이익(\(손실\))?$/.test(n)) return "ni";
  return null;
}

// 주요계정 응답 → [{ year, rev, op, ni }] (오래된 해부터 3개)
export function parseFinancials(list, year) {
  const pick = (fs) => {
    const acc = {};
    for (const r of list || []) {
      if (r.fs_div !== fs) continue;
      const k = accountKey(r.account_nm);
      if (!k || acc[k]) continue;
      acc[k] = [num(r.bfefrmtrm_amount), num(r.frmtrm_amount), num(r.thstrm_amount)];
    }
    return acc;
  };
  let acc = pick("CFS"); // 연결 먼저
  let cfs = true;
  if (!acc.rev && !acc.op) {
    acc = pick("OFS");
    cfs = false;
  }
  if (!acc.rev && !acc.op) return null;
  const years = [year - 2, year - 1, year].map((y, i) => ({ year: y, rev: acc.rev?.[i] ?? null, op: acc.op?.[i] ?? null, ni: acc.ni?.[i] ?? null }));
  return { cfs, years: years.filter((y) => y.rev !== null || y.op !== null) };
}

const kstYear = () => new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear();

// DART에서 새로 받기(Vercel에서 실행). 결과: { none:true } | { overview, fin, savedAt }
export async function fetchCompanyInfo(code) {
  const map = await getCorpMap();
  const corp = map?.[code];
  if (!corp) return { none: true };
  const y = kstYear();
  const [ov, fin1] = await Promise.all([
    dartGet("company.json", { corp_code: corp }, 0),
    dartGet("fnlttSinglAcnt.json", { corp_code: corp, bsns_year: String(y - 1), reprt_code: "11011" }, 0),
  ]);
  if (!ov && !fin1) return null; // 못 받음 → 저장하지 않음
  let fin = fin1?.status === "000" ? parseFinancials(fin1.list, y - 1) : null;
  // 올해 1~3월에는 지난해 사업보고서가 아직 없으므로 한 해 앞 것으로
  if (!fin) {
    const fin2 = await dartGet("fnlttSinglAcnt.json", { corp_code: corp, bsns_year: String(y - 2), reprt_code: "11011" }, 0);
    fin = fin2?.status === "000" ? parseFinancials(fin2.list, y - 2) : null;
  }
  const o = ov?.status === "000" ? ov : null;
  const overview = o
    ? {
        name: String(o.corp_name || "").trim(),
        eng: String(o.corp_name_eng || "").trim(),
        ceo: String(o.ceo_nm || "").trim(),
        est: /^\d{8}$/.test(String(o.est_dt || "")) ? `${o.est_dt.slice(0, 4)}-${o.est_dt.slice(4, 6)}-${o.est_dt.slice(6, 8)}` : "",
        addr: String(o.adres || "").trim(),
        home: String(o.hm_url || "").trim(),
        fiscal: String(o.acc_mt || "").trim(),
      }
    : null;
  if (!overview && !fin) return { none: true };
  return { overview, fin, savedAt: new Date().toISOString() };
}

// Vercel 쪽 창구(app/api/company)가 부름: 받아서 저장까지
// [2026-12-08] 못 받았을 때도 "잠시 쉬는 중"을 적어 둡니다. 예전에는 아무것도 안 적어서,
//   종목 화면이 다시 그려질 때마다(검색 로봇이 수천 개 종목 화면을 돌 때마다) DART를 다시 두드렸습니다.
export async function refreshCompanyInfo(code) {
  const redis = getRedis();
  const waitMark = async () => {
    if (redis) await redis.set(infoKey(code), { wait: true }, { ex: WAIT_SEC }).catch(() => {});
    return null;
  };
  if (!(await dartHealthy())) return waitMark(); // DART가 막혀 있으면 부르지 않음
  if (!(await takeBudget("company", 3))) return waitMark(); // 이번 시간 몫을 다 썼으면 다음에
  const info = await fetchCompanyInfo(code).catch(() => null);
  if (!info) return waitMark();
  if (redis) await redis.set(infoKey(code), info, { ex: info.none ? NONE_SEC : KEEP_SEC }).catch(() => {});
  return info;
}

// 종목 화면이 부름: 저장본 → (없으면) Vercel에 맡김. 실패하면 null.
export async function getCompanyInfo(code) {
  const redis = getRedis();
  if (redis) {
    const raw = await redis.get(infoKey(code)).catch(() => null);
    const saved = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (saved) return saved.none || saved.wait ? null : saved;
  }
  if (process.env.VERCEL) {
    const info = await refreshCompanyInfo(code);
    return info && !info.none ? info : null;
  }
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 9000);
  try {
    const res = await fetch(`https://sososo-xi.vercel.app/api/company?code=${code}`, { signal: ctl.signal, cache: "no-store" });
    if (!res.ok) return null;
    const j = await res.json();
    return j && !j.none && (j.overview || j.fin) ? j : null;
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
