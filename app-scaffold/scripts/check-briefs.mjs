// scripts/check-briefs.mjs
//
// [2026-12-10 신설] 브리핑 파일(lib/briefs.js) 검사기 — 자동 업로드가 사이트를 깨뜨리지 않게 올리기 전에 돌립니다.
//   쓰는 법(저장소 맨 위 폴더에서):  node app-scaffold/scripts/check-briefs.mjs
//   통과하면 "OK"와 함께 끝나고, 문제가 있으면 무엇이 틀렸는지 적고 실패(종료 코드 1)합니다.
//   설치할 것이 없습니다(Node만 있으면 됨). 사이트를 통째로 빌드하지 않아도 양식 오류를 잡습니다.

import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const lib = join(here, "..", "lib");
const errors = [];
const bad = (slug, msg) => errors.push(`[${slug}] ${msg}`);

let mod;
try {
  mod = await import(pathToFileURL(join(lib, "briefs.js")).href);
} catch (e) {
  console.error("briefs.js 를 읽다가 오류(문법 오류일 가능성):", e.message);
  process.exit(1);
}
const { briefs, KIND_LABEL, sortedBriefs } = mod;
const themeNames = new Set(JSON.parse(readFileSync(join(lib, "themeData.json"), "utf8")).map((r) => r.theme));

const isStr = (v) => typeof v === "string" && v.trim().length > 0;
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isUrl = (v) => isStr(v) && /^https?:\/\/[^\s]+$/.test(v);
const WEEKDAY = { pre: [1, 2, 3, 4, 5], mid: [1, 2, 3, 4, 5], close: [1, 2, 3, 4, 5], sat: [6], sun: [0] };

function checkBody(slug, name, body) {
  if (!Array.isArray(body)) return bad(slug, `${name} 가 목록이 아님`);
  for (const [i, b] of body.entries()) {
    const at = `${name}[${i}]`;
    if (b.type === "h2" || b.type === "p") {
      if (!isStr(b.text)) bad(slug, `${at} text 없음`);
    } else if (b.type === "ul") {
      if (!Array.isArray(b.items) || !b.items.length || !b.items.every(isStr)) bad(slug, `${at} items 가 비었거나 글자가 아님`);
    } else if (b.type === "stats") {
      if (!Array.isArray(b.items) || !b.items.length) bad(slug, `${at} items 없음`);
      for (const x of b.items || []) {
        if (!isStr(x.label) || !isStr(x.value)) bad(slug, `${at} 타일에 label/value 없음`);
        if (x.dir && !["up", "down", "flat"].includes(x.dir)) bad(slug, `${at} dir 는 up/down/flat 중 하나`);
      }
    } else if (b.type === "bars") {
      if (!Array.isArray(b.items) || b.items.length < 2) bad(slug, `${at} 막대는 2개 이상`);
      for (const x of b.items || []) if (!isStr(x.label) || !isNum(x.value)) bad(slug, `${at} 막대 "${x.label}" 의 value 가 숫자가 아님`);
    } else if (b.type === "table") {
      if (!Array.isArray(b.rows) || !b.rows.length) bad(slug, `${at} rows 없음`);
      const w = b.head?.length || b.rows?.[0]?.length;
      for (const r of b.rows || []) if (!Array.isArray(r) || r.length !== w || !r.every(isStr)) bad(slug, `${at} 표의 칸 수가 안 맞거나 빈 칸이 있음`);
    } else if (b.type === "line") {
      // [2026-12-21] 꺾은선(시간 흐름) — 점 3~6개
      if (!Array.isArray(b.points) || b.points.length < 3 || b.points.length > 6) bad(slug, `${at} 꺾은선의 점(points)은 3~6개`);
      for (const x of b.points || []) if (!isStr(x.label) || !isNum(x.value)) bad(slug, `${at} 꺾은선 점 "${x.label}" 의 value 가 숫자가 아님`);
    } else if (b.type === "flow") {
      // [2026-12-21] 원인 → 결과 화살표 상자 — 2~4개
      if (!Array.isArray(b.items) || b.items.length < 2 || b.items.length > 4) bad(slug, `${at} 화살표 상자(items)는 2~4개`);
      for (const x of b.items || []) if (!isStr(x.head) || !isStr(x.text)) bad(slug, `${at} 화살표 상자에 head/text 없음`);
    } else if (b.type === "cards") {
      // [2026-12-21] 짧은 카드 묶음 — 1~4장
      if (!Array.isArray(b.items) || !b.items.length || b.items.length > 4) bad(slug, `${at} 카드(items)는 1~4장`);
      for (const x of b.items || []) if (!isStr(x.title)) bad(slug, `${at} 카드에 title 없음`);
    } else {
      bad(slug, `${at} 알 수 없는 type "${b.type}"`);
    }
  }
}

// [2026-12-21] "한눈에 보기" 양식 검사 — 글자 수 한도. 넘으면 글을 줄이거나 표·그림으로 옮겨야 합니다.
function checkCompact(slug, b) {
  const max = (what, v, n) => {
    if (typeof v === "string" && v.length > n) bad(slug, `${what} 이(가) ${v.length}자 — ${n}자 이하로 줄일 것`);
  };
  max("lead", b.lead, 130);
  (b.points || []).forEach((t, i) => max(`points[${i}]`, t, 70));
  max("fear.note", b.fear?.note, 80);
  max("review", b.review, 120);
  const all = [...(b.body || []), ...(b.after || [])];
  const count = (t) => all.filter((x) => x.type === t).length;
  if (count("p") > 4) bad(slug, `문단(p)이 ${count("p")}개 — 4개 이하(나머지는 표·그림·카드로)`);
  if (count("ul") > 2) bad(slug, `글머리 목록(ul)이 ${count("ul")}개 — 2개 이하`);
  if (count("h2") > 6) bad(slug, `소제목(h2)이 ${count("h2")}개 — 6개 이하`);
  for (const [i, x] of all.entries()) {
    const at = `본문[${i}] ${x.type}`;
    if (x.type === "p") max(at, x.text, 150);
    if (x.type === "h2") max(at, x.text, 40);
    if (x.type === "ul") {
      if (x.items.length > 4) bad(slug, `${at} 항목이 ${x.items.length}개 — 4개 이하`);
      x.items.forEach((t) => max(`${at} 항목`, t, 80));
    }
    max(`${at} note`, x.note, 80);
    max(`${at} title`, x.title, 45);
    if (x.type === "stats") {
      if (x.items.length > 4) bad(slug, `${at} 타일이 ${x.items.length}개 — 4개 이하`);
      for (const k of x.items) {
        max(`${at} label`, k.label, 18);
        max(`${at} change`, k.change, 24);
      }
    }
    if (x.type === "table") {
      if (x.rows.length > 6) bad(slug, `${at} 줄이 ${x.rows.length}개 — 6줄 이하`);
      for (const r of x.rows) for (const c of r) max(`${at} 칸`, c, 45);
    }
    if (x.type === "flow") for (const k of x.items) (max(`${at} head`, k.head, 16), max(`${at} text`, k.text, 50));
    if (x.type === "cards")
      for (const k of x.items) (max(`${at} tag`, k.tag, 12), max(`${at} title`, k.title, 40), max(`${at} text`, k.text, 90), max(`${at} caution`, k.caution, 70));
    if (x.type === "line") for (const k of x.points) max(`${at} label`, k.label, 10);
  }
  // [2026-12-22] 재성님(채점 표 3줄 중 2줄이 "채점하지 못했습니다"인 것을 보고): "이것도 어설프게 할 거면 빼던가 제대로 하던가"
  //   표·타일·카드·화살표 상자·요약·의견·그림 덧붙임에는 "확인 못 함 / 채점하지 못함 / 기사에 없음" 같은 빈 줄을 싣지 않습니다.
  //   확인된 것만 싣고, 못 찾은 줄은 빼고, 남는 줄이 없으면 그 표나 칸을 통째로 뺍니다(lib/briefs.js 맨 위 14번).
  const EMPTY = /확인(하지|을)?\s*못|채점(하지|을)?\s*못|찾지\s*못|기사에\s*(없|나오지|실리지)|숫자\s*없음|알 수 없/;
  // 이 규칙이 생기기 전에 올라간 글(12월 22일 장전까지)은 그대로 둡니다. 12월 22일 장중 글부터 검사합니다.
  const strict = b.date > "2026-12-22" || (b.date === "2026-12-22" && b.kind !== "pre");
  const noEmpty = (what, v) => {
    if (strict && typeof v === "string" && EMPTY.test(v)) bad(slug, `${what} 에 빈 줄("${v.slice(0, 24)}…") — 확인된 것만 싣고 이 줄은 뺄 것`);
  };
  (b.points || []).forEach((t, i) => noEmpty(`points[${i}]`, t));
  for (const [i, x] of all.entries()) {
    const at = `본문[${i}] ${x.type}`;
    noEmpty(`${at} note`, x.note);
    if (x.type === "stats") for (const k of x.items) (noEmpty(`${at} 타일`, k.value), noEmpty(`${at} 타일`, k.change));
    if (x.type === "table") for (const r of x.rows) for (const c of r) noEmpty(`${at} 칸`, c);
    if (x.type === "flow") for (const k of x.items) noEmpty(`${at} 상자`, k.text);
    if (x.type === "cards") for (const k of x.items) (noEmpty(`${at} 카드`, k.text), noEmpty(`${at} 카드`, k.title));
    if (strict && x.type === "table" && x.rows.length < 2) bad(slug, `${at} 줄이 1개뿐 — 표 대신 한 문장으로 쓰거나 뺄 것`);
  }
  for (const side of ["up", "down"]) (b.view?.reasons?.[side] || []).forEach((t) => noEmpty(`view.reasons.${side}`, t));
  noEmpty("view.lookback", b.view?.lookback?.text);
  if (!all.some((x) => ["line", "flow", "cards"].includes(x.type))) bad(slug, "꺾은선(line)·화살표 상자(flow)·카드(cards) 가운데 하나는 넣을 것");
  for (const t of b.themes || []) (max(`테마 ${t.name} us`, t.us, 90), max(`테마 ${t.name} kr`, t.kr, 90), max(`테마 ${t.name} caution`, t.caution, 90));
  const v = b.view || {};
  max("view.title", v.title, 50);
  if (v.paras && (v.paras.length > 1 || !v.paras.every(isStr))) bad(slug, "view.paras 는 0~1개(새 양식은 문단 대신 reasons 를 씀)");
  (v.paras || []).forEach((t) => max("view.paras", t, 160));
  if (!v.stance || !isStr(v.stance.label) || !["up", "down", "flat"].includes(v.stance.dir)) bad(slug, "view.stance { dir: up/down/flat, label } 없음");
  max("view.stance.label", v.stance?.label, 16);
  if (v.lookback) {
    if (!["hit", "half", "miss"].includes(v.lookback.result) || !isStr(v.lookback.text)) bad(slug, "view.lookback 은 { result: hit/half/miss, text }");
    max("view.lookback.text", v.lookback.text, 90);
  }
  for (const side of ["up", "down"]) {
    const list = v.reasons?.[side];
    if (!Array.isArray(list) || !list.length || list.length > 3 || !list.every(isStr)) bad(slug, `view.reasons.${side} 는 1~3줄`);
    (list || []).forEach((t) => max(`view.reasons.${side}`, t, 45));
  }
  if (!Array.isArray(v.watch) || !v.watch.length || v.watch.length > 3) bad(slug, "view.watch 는 1~3줄");
  (v.watch || []).forEach((t) => max("view.watch", t, 45));
}

if (!Array.isArray(briefs) || !briefs.length) {
  console.error("briefs 가 비어 있음");
  process.exit(1);
}
const seen = new Set();
for (const b of briefs) {
  const slug = b.slug || "(slug 없음)";
  if (!/^\d{4}-\d{2}-\d{2}-(pre|mid|close|sat|sun)$/.test(b.slug || "")) bad(slug, 'slug 는 "YYYY-MM-DD-종류" 모양이어야 함');
  if (seen.has(b.slug)) bad(slug, "같은 slug 가 두 번 있음");
  seen.add(b.slug);
  if (!KIND_LABEL[b.kind]) bad(slug, `kind "${b.kind}" 는 없는 종류`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || "") || Number.isNaN(Date.parse(`${b.date}T00:00:00Z`))) bad(slug, "date 가 날짜가 아님");
  else {
    if (!String(b.slug).startsWith(`${b.date}-${b.kind}`)) bad(slug, "slug 와 date·kind 가 서로 다름");
    const wd = new Date(`${b.date}T00:00:00Z`).getUTCDay();
    if (WEEKDAY[b.kind] && !WEEKDAY[b.kind].includes(wd)) bad(slug, `${KIND_LABEL[b.kind]}인데 요일이 맞지 않음`);
  }
  if (!isStr(b.title) || b.title.length > 70) bad(slug, "title 이 없거나 70자를 넘음");
  if (!isStr(b.lead)) bad(slug, "lead 없음");
  if (!Array.isArray(b.points) || b.points.length !== 3 || !b.points.every(isStr)) bad(slug, "points 는 정확히 3줄");
  checkBody(slug, "body", b.body);
  if (b.after) checkBody(slug, "after", b.after);
  if (!Array.isArray(b.sources) || b.sources.length < 3) bad(slug, "sources(출처 기사)는 3건 이상");
  for (const s of b.sources || []) if (!isStr(s.name) || !isStr(s.title) || !isUrl(s.url)) bad(slug, "sources 에 name/title/url 이 빠졌거나 주소가 아님");
  if (b.fear) {
    const v = b.fear.vix;
    if (!v || !isNum(v.value) || v.value <= 0 || v.value > 150) bad(slug, "fear.vix.value 가 이상함");
    if (v && v.prev !== undefined && !isNum(v.prev)) bad(slug, "fear.vix.prev 가 숫자가 아님");
    if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v.date || "")) bad(slug, "fear.vix.date 없음");
    if (v && (!isStr(v.source?.name) || !isUrl(v.source?.url))) bad(slug, "fear.vix.source(출처) 없음");
  }
  if (b.themes) {
    if (b.kind !== "pre") bad(slug, "themes 칸은 장전(pre) 브리핑에서만 씀");
    for (const t of b.themes) {
      if (!themeNames.has(t.name)) bad(slug, `테마 이름 "${t.name}" 이 lib/themeData.json 에 없음(글자까지 똑같아야 함)`);
      if (!isStr(t.us) || !isStr(t.kr) || !isStr(t.caution)) bad(slug, `테마 "${t.name}" 에 us/kr/caution 중 빠진 것이 있음`);
    }
  }
  // [2026-12-21] "한눈에 보기" 양식(v: 2) — 재성님: "글씨가 너무 많은 것 같아. 차트나 표로 깔끔하게 한눈에"
  //   2026-12-22 이후 글은 반드시 v: 2 로 쓰고, 아래 글자 수 한도를 지켜야 합니다(lib/briefs.js 맨 위 13번 규칙과 같은 숫자).
  if (b.date >= "2026-12-22" && b.v !== 2) bad(slug, "2026-12-22 이후 글은 v: 2(한눈에 보기 양식)로 써야 함");
  if (b.v === 2) checkCompact(slug, b);
  // 2026-12-10 이후 글은 의견·그림이 반드시 있어야 함(그 전 글은 양식이 생기기 전)
  if (b.date >= "2026-12-10") {
    const viewOk = b.v === 2 ? b.view && isStr(b.view.title) : b.view && isStr(b.view.title) && Array.isArray(b.view.paras) && b.view.paras.length && b.view.paras.every(isStr);
    if (!viewOk) bad(slug, "view(브리핑 의견)가 없거나 비어 있음");
    if (b.view?.watch && !b.view.watch.every(isStr)) bad(slug, "view.watch 에 빈 칸이 있음");
    const all = [...(b.body || []), ...(b.after || [])];
    if (!all.some((x) => x.type === "stats")) bad(slug, "숫자 타일(stats)이 없음");
    if (!all.some((x) => x.type === "bars")) bad(slug, "막대 그림(bars)이 없음");
    if (!all.some((x) => x.type === "table")) bad(slug, "표(table)가 없음");
  }
  const text = JSON.stringify(b);
  if (/펀드\s*매니저|매수\s*추천|매도\s*추천|사세요|파세요/.test(text)) bad(slug, "쓰지 않기로 한 표현(펀드매니저·매수 추천 등)이 들어 있음");
}
try {
  sortedBriefs();
} catch (e) {
  errors.push(`정렬 중 오류: ${e.message}`);
}

if (errors.length) {
  console.error(`브리핑 검사 실패 (${errors.length}건):`);
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}
console.log(`OK — 브리핑 ${briefs.length}편, 맨 앞: ${briefs[0].slug}`);
