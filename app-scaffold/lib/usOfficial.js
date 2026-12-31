// lib/usOfficial.js
//
// [2026-12-31 신설] 미국 공식 발표를 뉴스로 — 연준(Fed)·증권거래위원회(SEC)·식품의약국(FDA)
//   재성님: 텔레그램 채널(월터 블룸버그)은 FAKE 표시가 붙어 있어서, 대신 "연준·SEC·FDA 공식 발표 연결" → "ㅇㅇ 연결해"
//
// 받는 곳(전부 정부가 공개로 배포하는 목록 파일 — 무료)
//   · 연준 보도자료            federalreserve.gov/feeds/press_all.xml
//   · SEC 보도자료             sec.gov/news/pressreleases.rss
//   · 미국 상장사 공시(8-K)    sec.gov/Archives/edgar/xbrlrss.all.xml (10분마다 갱신, 최근 200건) → 붙어 있는 보도자료(EX-99.1)를 읽음
//   · FDA 보도자료             fda.gov/…/press-releases/rss.xml
//   SEC는 자동 프로그램이 누구인지와 연락처를 밝히라고 요구해서, 문의 화면에 공개된 메일 주소를 이름표(User-Agent)에 넣습니다.
//   SEC의 /cgi-bin 검색 주소는 자동 접근이 금지돼 있어 쓰지 않습니다.
//
// 비용: 글자만 보고 먼저 거른 뒤, 남은 것만 AI를 한 번 부릅니다(lib/usFeed.js buildUsItem — 하루 120번 한도를 텔레그램과 같이 씀).
//   여기서 쓰는 몫은 하루 OFFICIAL_AI_PER_DAY 번, 한 번 돌 때 PER_RUN 건, 한 시간 PER_HOUR 건까지입니다.
// 언제: 10분마다(custom-worker.js). 미국 동부 평일 06~22시에만 실제로 일하고 나머지는 바로 끝냅니다.

import raw from "./usThemeData.json";
import { buildUsItem, countUsPublished, hourLimit, readUsPublished } from "./usFeed";
import { findUsStocks, usStock, withRegion } from "./usMatch";
import { publishFeedItem } from "./newsPipeline";
import { recordRun, RUN_OFFICIAL } from "./runStatus";
import { decodeEntities } from "./decodeEntities";

const UA = "NewsMeme (newsmeme.co.kr) sojubaby2@naver.com";
const OFFICIAL_AI_PER_DAY = 50;
const PER_RUN = 4;
const READS_PER_RUN = 12; // 한 번 돌 때 원문을 여는 횟수
const PER_HOUR = 3;
const FRESH_MS = 6 * 3600e3; // 처음 켰을 때 묵은 발표가 한꺼번에 올라오지 않게
const SEEN_TTL = 60 * 60 * 24 * 4;
const CIK_KEY = "usofficial:cik:v1";
const CIK_TTL = 60 * 60 * 24 * 7;

const FED = "https://www.federalreserve.gov/feeds/press_all.xml";
const SEC_PRESS = "https://www.sec.gov/news/pressreleases.rss";
const SEC_8K = "https://www.sec.gov/Archives/edgar/xbrlrss.all.xml";
const FDA = "https://www.fda.gov/about-fda/contact-fda/stay-informed/rss-feeds/press-releases/rss.xml";
const TICKERS = "https://www.sec.gov/files/company_tickers.json";

// 여러 테마에 나오는 종목일수록 먼저(대형주·관심 종목이 앞에 오게)
const WEIGHT = new Map();
for (const t of raw) if (!t.etf) for (const [sym] of t.stocks) WEIGHT.set(sym, (WEIGHT.get(sym) || 0) + 1);

async function get(url, type = "text", ms = 12000) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*" }, cache: "no-store", signal: AbortSignal.timeout(ms) });
  if (!res.ok) throw new Error(`${new URL(url).hostname} ${res.status}`);
  return type === "json" ? res.json() : res.text();
}
const tag = (x, name) => {
  const m = x.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`));
  return m ? decodeEntities(m[1].replace(/^\s*<!\[CDATA\[|\]\]>\s*$/g, "")).trim() : "";
};
const itemsOf = (xml) => xml.match(/<item[\s>][\s\S]*?<\/item>/g) || [];
export function plain(html) {
  return decodeEntities(
    String(html || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|head|nav|header|footer)[\s>][\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/[\s\u00a0\u200b]+/g, " ")
    .trim();
}
const https = (u) => String(u || "").replace(/^http:/, "https:");

// ── 보도자료 목록(연준·SEC·FDA) ──
// 처벌·인사·행사·개별 은행 승인처럼 주가와 거리가 먼 것은 AI를 부르기 전에 버립니다.
const FED_SKIP = /enforcement|orders on banking|application|former employee|termination of|advisory council|appoint|podcast|conference|webinar/i;
const SEC_KEEP = /\b(?:rules?|regulation|propos|adopt|rescind|approv|crypto|digital asset|tokeniz|stablecoin|etfs?|exchange-traded|ipo|short (?:sale|position)|trading halt|suspen|24-hour|semiannual|quarterly report)/i;
const SEC_SKIP = /charges|settle|names|appoint|candidates|summit|roundtable|budget|committee|statistics|whistleblower|investor alert|conference/i;
const FDA_KEEP = /approv|clears?\b|authoriz|grants|recall|warns|bans?\b|reject|shortage|priority voucher/i;
const FDA_SKIP = /guidance|webinar|roundup|appoint|meeting|proposes|program|tissue/i;

function pressItems(xml, kind) {
  return itemsOf(xml).map((x) => ({ kind, title: tag(x, "title"), cat: tag(x, "category"), link: https(tag(x, "link")), at: Date.parse(tag(x, "pubDate")) }));
}
const wantPress = {
  fed: (i) => !FED_SKIP.test(`${i.cat} ${i.title}`),
  sec: (i) => SEC_KEEP.test(i.title) && !SEC_SKIP.test(i.title),
  fda: (i) => FDA_KEEP.test(i.title) && !FDA_SKIP.test(i.title),
};

// ── 상장사 공시(8-K) ──
// 배당·인사·행사 안내·채권 발행 같은 일상 공시는 버림(보도자료 앞부분 글자로 판단)
const DULL_8K = /\bdividend|to (?:present|participate|host|webcast|report|announce)\b|conference call to|investor (?:day|conference)|annual meeting|appoints?\b|appointed|appointment|named? (?:as )?(?:chief|president|to)|board of directors|retire|senior notes|notes (?:offering|due)|pricing of|redemption|tender offer results|transition of/i;
// 숫자표·발표 슬라이드·호주 거래소 서식처럼 보도자료가 아닌 것은 무조건 버림
const NOT_PRESS = /unaudited pro forma|index to (?:consolidated )?financial statements|forward-looking statements? .{0,40}disclaimer|disclaimers? no representation|appendix 3c|earnings call contacts/i;
// 이런 말이 있으면 위에 걸려도 살림
const BIG_8K = /quarter|full[- ]year|fiscal|results|acquir|merger|agreement|contract|award|approv|phase [123]|data|guidance|outlook|partnership|collaboration|bankruptcy|chapter 11|cyber/i;

export function parse8k(xml, cikMap) {
  const out = [];
  for (const x of itemsOf(xml)) {
    if (tag(x, "edgar:formType") !== "8-K") continue;
    const sym = cikMap[String(Number(tag(x, "edgar:cikNumber")))];
    if (!sym) continue;
    const files = [...x.matchAll(/<edgar:xbrlFile\b[^>]*>/g)].map((m) => ({ type: (m[0].match(/edgar:type="([^"]*)"/) || [])[1] || "", url: (m[0].match(/edgar:url="([^"]*)"/) || [])[1] || "" }));
    const ex = files.find((f) => /^EX-99(?:\.0?1)?$/i.test(f.type) && /\.html?$/i.test(f.url)) || files.find((f) => /^EX-99/i.test(f.type) && /\.html?$/i.test(f.url));
    if (!ex) continue;
    out.push({ kind: "8k", sym, title: `${tag(x, "edgar:companyName")} 8-K`, id: tag(x, "edgar:accessionNumber"), link: https(decodeEntities(ex.url)), at: Date.parse(tag(x, "pubDate")) });
  }
  return out.sort((a, b) => (WEIGHT.get(b.sym) || 0) - (WEIGHT.get(a.sym) || 0) || a.at - b.at);
}

// 회사 번호(CIK) → 우리 자료의 티커. SEC 공식 표를 일주일에 한 번만 받아 저장해 둡니다.
export function cikMapFrom(table) {
  const map = {};
  for (const r of Object.values(table || {})) {
    const u = usStock(String(r.ticker || ""));
    const k = String(Number(r.cik_str));
    if (u && WEIGHT.has(u.t) && !map[k]) map[k] = u.t;
  }
  return map;
}
async function getCikMap(redis) {
  const saved = await redis.get(CIK_KEY);
  const m = typeof saved === "string" ? JSON.parse(saved) : saved;
  if (m && Object.keys(m).length > 100) return m;
  const made = cikMapFrom(await get(TICKERS, "json", 20000));
  if (Object.keys(made).length < 100) throw new Error("회사 번호표가 비어 있음");
  await redis.set(CIK_KEY, JSON.stringify(made), { ex: CIK_TTL });
  return made;
}

// 본문 읽기: AI에 넘길 앞부분만
function bodyOf(kind, html) {
  let t = plain(kind === "8k" ? String(html).slice(0, 80000) : html); // 재무제표가 통째로 붙은 큰 파일은 앞부분만
  if (kind === "8k") t = t.replace(/^EX-99\S*\s+\d+\s+\S+\s+EX-99\S*\s*/i, "").replace(/^.{0,120}?exhibit\s*99(?:\.\d+)?\s*/i, "").replace(/^(?:for immediate release|news release|press release)[\s:–-]*/i, "");
  if (kind === "fda") {
    const i = t.search(/for immediate release/i);
    if (i > 0) t = t.slice(i);
    // 회사 이름은 맨 끝("The FDA granted approval of ○○ to △△")에 나옴
    const g = t.match(/The FDA granted[^.]{0,220}\bto\b[^.]{0,160}\./);
    return (g ? g[0] + " " : "") + t.slice(0, 1300);
  }
  if (kind === "fed") {
    const i = t.search(/for (?:immediate )?release/i);
    if (i > 0) t = t.slice(i);
  }
  return t.slice(0, 1800);
}

const hour = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 13);
async function bump(redis, key, ttl) {
  const n = await redis.incr(key);
  if (n === 1) await redis.expire(key, ttl);
  return n;
}
export function usOpenHours(now = Date.now()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  return !/Sat|Sun/.test(p.weekday) && Number(p.hour) >= 6 && Number(p.hour) < 22;
}

export async function runUsOfficial(redis, { now = Date.now(), force = false } = {}) {
  if (!force && !usOpenHours(now)) return { skipped: "미국 평일 06~22시가 아님" };
  const sources = {};
  const load = async (name, fn) => {
    try {
      const list = await fn();
      sources[name] = `정상(${list.length}건)`;
      return list;
    } catch (err) {
      sources[name] = "실패: " + String(err?.message || err).slice(0, 120);
      return [];
    }
  };
  const [fed, sec, fda, k8] = await Promise.all([
    load("연준", async () => pressItems(await get(FED), "fed")),
    load("SEC 보도자료", async () => pressItems(await get(SEC_PRESS), "sec")),
    load("FDA", async () => pressItems(await get(FDA), "fda")),
    load("상장사 공시(8-K)", async () => parse8k(await get(SEC_8K, "text", 20000), await getCikMap(redis))),
  ]);

  const fresh = (i) => i.link && Number.isFinite(i.at) && now - i.at < FRESH_MS && i.at - now < 3600e3;
  const cands = [...[...fed, ...fda, ...sec].filter((i) => wantPress[i.kind](i)), ...k8].filter(fresh);

  const done = [];
  let published = 0;
  let aiCalls = 0;
  let reads = 0;
  for (const c of cands) {
    if (aiCalls >= PER_RUN || reads >= READS_PER_RUN) break;
    // 한도가 찼으면 "본 것"으로 표시하지 않고 다음 차례에 다시 봅니다. 연준 발표는 우리 몫 한도와 상관없이 봅니다.
    if ((await readUsPublished(redis, now)) >= hourLimit(now)) break;
    if (c.kind !== "fed" && (Number(await redis.get(`usofficial:pub:${hour(now)}`)) || 0) >= PER_HOUR) break;
    const seenKey = `usofficial:seen:${c.id || c.link.replace(/^https:\/\/www\./, "").slice(-150)}`;
    if (!(await redis.set(seenKey, "1", { nx: true, ex: SEEN_TTL }))) continue;

    const note = (result) => done.push({ from: c.kind, sym: c.sym, title: c.title.slice(0, 90), result });
    try {
      reads++;
      const body = bodyOf(c.kind, await get(c.link));
      const head = body.slice(0, 260);
      if (c.kind === "8k" && (NOT_PRESS.test(head) || (DULL_8K.test(head) && !BIG_8K.test(head)))) {
        note("일상 공시(AI 안 부름)");
        continue;
      }
      if ((await bump(redis, `usofficial:ai:${hour(now).slice(0, 10)}`, 60 * 60 * 30)) > OFFICIAL_AI_PER_DAY) {
        note("하루 몫 넘음");
        break;
      }
      aiCalls++;
      const me = c.sym ? usStock(c.sym) : null;
      const built = await buildUsItem(redis, {
        title: c.kind === "8k" ? `${me.n}(${me.t}) 공식 공시` : c.title,
        body,
        link: c.link,
        region: "미국",
        now,
        official: { kind: c.kind, stocks: me ? [{ t: me.t, n: me.n, th: me.th }] : findUsStocks(body), macro: c.kind === "fed" || c.kind === "sec" },
      });
      if (!built.ok) {
        note(built.reason);
        // 한도가 차서 못 본 것은 다음 차례에 다시
        if (/개수 넘음|횟수 넘음/.test(built.reason)) {
          await redis.del(seenKey);
          break;
        }
        continue;
      }
      const it = built.item;
      const r = await publishFeedItem(
        redis,
        { id: seenKey, keyword: "속보", title: withRegion(it.title, "미국"), summary: it.summary, link: c.link, pubDate: new Date(c.at).toISOString(), matches: it.matches, source: "official", channel: c.kind, region: "미국", usMatches: it.usMatches, titleOrig: c.title },
        []
      );
      if (r.published) {
        published++;
        await countUsPublished(redis, now);
        await bump(redis, `usofficial:pub:${hour(now)}`, 60 * 60 * 2);
      }
      note(r.published ? `게재: ${it.title}` : "같은 이야기 중복");
    } catch (err) {
      await redis.del(seenKey).catch(() => {}); // 못 읽은 것은 다음 차례에 다시
      note("오류: " + String(err?.message || err).slice(0, 120));
    }
  }
  const out = { sources, candidates: cands.length, aiCalls, published, items: done.slice(0, 12) };
  await recordRun(redis, RUN_OFFICIAL, out);
  return out;
}
