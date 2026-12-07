// lib/dartDoc.js
//
// [2026-12-07 신설] 금융감독원(DART) 공시 "문서 원본"을 받아서 그 안의 숫자를 꺼냅니다.
//   재성님: "1,2,3번 먼저" 중 2번 — 실적·수주 공시를 한 줄 요약으로
//
// 왜 문서를 직접 읽나
//   수주(단일판매ㆍ공급계약체결)와 잠정실적 공시는 DART에 "숫자만 주는 창구"가 없습니다.
//   그래서 공시 문서 원본(document.xml — 압축 파일)을 받아 표 안의 칸을 읽습니다.
//
// 비용: 0원(공시 일정과 같은 열쇠 DART_API_KEY, 하루 2만 건 한도).
//   한 공시는 한 번만 읽고 결과를 저장해 둡니다(lib/disclosures.js의 attachSummaries).
//
// ★ 읽지 못한 공시는 요약 없이 지금처럼 제목만 나옵니다(화면이 깨지지 않음).
//   양식이 달라 숫자를 못 찾는 공시가 있으면 /api/disclosures?doc=접수번호 로 그 문서의 칸을 볼 수 있습니다.

const DART = "https://opendart.fss.or.kr/api";
const DOC_TIMEOUT_MS = 9000;

// ── 압축(zip) 풀기 ── 바깥 도구 없이, 브라우저·서버에 원래 있는 DecompressionStream만 씁니다.
async function inflateRaw(bytes) {
  const ds = new DecompressionStream("deflate-raw");
  const stream = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// zip 안의 파일들 → [{ name, bytes }]
export async function unzip(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  // 끝에서부터 "목록 끝" 표시(PK 05 06)를 찾음
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return [];
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const out = [];
  for (let k = 0; k < count && p + 46 <= u8.length; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const compSize = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const localOff = dv.getUint32(p + 42, true);
    const name = new TextDecoder("utf-8").decode(u8.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (localOff + 30 > u8.length || dv.getUint32(localOff, true) !== 0x04034b50) continue;
    const start = localOff + 30 + dv.getUint16(localOff + 26, true) + dv.getUint16(localOff + 28, true);
    const data = u8.subarray(start, start + compSize);
    try {
      if (method === 0) out.push({ name, bytes: data });
      else if (method === 8) out.push({ name, bytes: await inflateRaw(data) });
    } catch {
      // 이 파일만 건너뜀
    }
  }
  return out;
}

function decodeText(bytes) {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 200));
  const enc = /encoding\s*=\s*["']([\w-]+)["']/i.exec(head)?.[1]?.toLowerCase();
  if (enc && enc !== "utf-8" && enc !== "utf8") {
    try {
      return new TextDecoder(enc).decode(bytes);
    } catch {
      // 아래로
    }
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder("euc-kr").decode(bytes);
    } catch {
      return new TextDecoder("utf-8").decode(bytes);
    }
  }
}

// 공시 문서 원본 글자. 못 받으면 undefined(다음에 다시 시도), 문서가 없다고 하면 null.
export async function fetchDocText(rceptNo) {
  const key = process.env.DART_API_KEY;
  if (!key) return undefined;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), DOC_TIMEOUT_MS);
  try {
    const res = await fetch(`${DART}/document.xml?${new URLSearchParams({ crtfc_key: key, rcept_no: String(rceptNo) })}`, { signal: ctl.signal, cache: "no-store" });
    if (!res.ok) return undefined;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length < 4 || buf[0] !== 0x50 || buf[1] !== 0x4b) {
      // 압축 파일이 아니면 DART의 안내문(오류)입니다. "한도 초과(020)"는 다음에 다시, 그 밖(파일 없음 등)은 포기.
      const msg = new TextDecoder("utf-8").decode(buf.subarray(0, 300));
      return /<status>\s*020\s*<\/status>/.test(msg) ? undefined : null;
    }
    const files = await unzip(buf);
    const main = files.find((f) => f.name.replace(/\.xml$/i, "") === String(rceptNo)) || files.find((f) => /\.xml$/i.test(f.name)) || files[0];
    return main ? decodeText(main.bytes) : null;
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

// ── 문서 → 표의 칸 목록 ──
const ENT = { "&nbsp;": " ", "&#160;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const clean = (s) =>
  String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;|&amp;|&lt;|&gt;|&quot;|&#39;/g, (m) => ENT[m])
    .replace(/\s+/g, " ")
    .trim();

export function docCells(xml) {
  const src = String(xml || "");
  const cells = [];
  const re = /<(TD|TH|TE|TU)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi;
  let m;
  while ((m = re.exec(src))) cells.push(clean(m[2]));
  if (cells.length >= 6) return cells;
  // 표 표시가 다른 문서: 꺾쇠(태그)를 경계로 글자 조각만 모음
  return src
    .split(/<[^>]*>/)
    .map(clean)
    .filter(Boolean);
}

const norm = (s) => String(s || "").replace(/[\s ]/g, "");

// "12,345" "△1,234" "(1,234)" "-1,234.5" → 숫자. 숫자가 아니면 null.
export function numOf(s) {
  let t = norm(s);
  if (!t || t === "-") return null;
  let neg = false;
  if (/^[△▲▽▼-]/.test(t)) {
    neg = /^[△▽▼-]/.test(t);
    t = t.slice(1);
  }
  if (/^\(.+\)$/.test(t)) {
    neg = true;
    t = t.slice(1, -1);
  }
  t = t.replace(/,/g, "").replace(/%$/, "");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? (neg ? -n : n) : null;
}

function nextWhere(cells, from, span, pred) {
  for (let j = from + 1; j <= from + span && j < cells.length; j++) if (pred(cells[j])) return cells[j];
  return null;
}
function afterLabel(cells, re, span, pred) {
  for (let i = 0; i < cells.length; i++) {
    if (!re.test(norm(cells[i]))) continue;
    const v = nextWhere(cells, i, span, pred);
    if (v !== null) return v;
  }
  return null;
}

// ── 수주(단일판매ㆍ공급계약체결) ──
export function parseDeal(cells) {
  const isAmount = (c) => {
    const n = numOf(c);
    return n !== null && n >= 1000000; // 계약금액은 원 단위(100만 원 미만은 계약금액이 아닌 다른 칸)
  };
  const isNum = (c) => numOf(c) !== null;
  const amtCell =
    afterLabel(cells, /계약금액총액/, 2, isAmount) ?? afterLabel(cells, /^(-)?계약금액(\(원\))?$/, 2, isAmount) ?? afterLabel(cells, /확정계약금액/, 2, isAmount);
  const salesCell = afterLabel(cells, /최근매출액/, 2, isAmount);
  const pctCell = afterLabel(cells, /매출액대비/, 2, isNum);
  const amt = amtCell !== null ? numOf(amtCell) : null;
  const sales = salesCell !== null ? numOf(salesCell) : null;
  let pct = pctCell !== null ? numOf(pctCell) : null;
  if ((pct === null || pct <= 0 || pct > 100000) && amt && sales) pct = (amt / sales) * 100;
  if (amt === null && pct === null) return null;
  const text = (re) => {
    const v = afterLabel(cells, re, 1, (c) => !!norm(c));
    if (!v) return "";
    const t = v.replace(/\s+/g, " ").trim();
    if (t === "-" || /^\d+\./.test(t) || t.length > 40) return "";
    return t;
  };
  const out = { k: "deal" };
  if (amt !== null) out.amt = amt;
  if (pct !== null && pct > 0 && pct < 100000) out.pct = Math.round(pct * 100) / 100;
  const to = text(/^(\d\.)?계약상대(방)?$/);
  if (to && !/유보|비공개|영업비밀/.test(to)) out.to = to;
  const what = text(/체결계약명/);
  if (what) out.what = what;
  return out;
}

// ── 실적 ──
const UNIT = { 조원: 1e12, 억원: 1e8, 백만원: 1e6, 천원: 1e3, 원: 1 };
function unitOf(cells) {
  for (const c of cells) {
    const m = /단위\s*[:：]?\s*(조원|억원|백만원|천원|원)/.exec(String(c).replace(/\s/g, ""));
    if (m) return UNIT[m[1]];
  }
  return null;
}
const NOTE = /흑자전환|적자전환|적자지속|적자확대|적자축소/;
const isValueCell = (c) => numOf(c) !== null || norm(c) === "-" || NOTE.test(norm(c));

// label 칸 뒤에 이어지는 숫자 칸들(최대 6개)
function valuesAfter(cells, labelRe, needSub) {
  for (let i = 0; i < cells.length; i++) {
    if (!labelRe.test(norm(cells[i]))) continue;
    let j = i + 1;
    if (needSub) {
      if (norm(cells[j]) !== "당해실적") continue;
      j++;
    }
    const vals = [];
    while (j < cells.length && vals.length < 7 && isValueCell(cells[j])) vals.push(cells[j++]);
    if (vals.length >= 2) return vals;
  }
  return null;
}

function yoyOf(cur, prev, pctCell) {
  const note = NOTE.exec(norm(pctCell))?.[0] || "";
  if (note) return { note };
  if (Number.isFinite(cur) && Number.isFinite(prev)) {
    if (prev < 0 && cur >= 0) return { note: "흑자전환" };
    if (prev >= 0 && cur < 0) return { note: "적자전환" };
    if (prev < 0 && cur < 0) return { note: cur < prev ? "적자확대" : "적자축소" };
  }
  const p = numOf(pctCell);
  if (p !== null && Math.abs(p) < 100000) return { yoy: p };
  if (Number.isFinite(cur) && Number.isFinite(prev) && prev > 0) return { yoy: Math.round(((cur - prev) / prev) * 1000) / 10 };
  return {};
}

// 영업(잠정)실적 — 실제 양식(2026-12-07 실제 공시로 확인)은 숫자 칸이 7개입니다.
//   매출액 | 당해실적 | ①이번 | ②직전 | ③직전 대비 증감율 | ④흑자적자전환여부 | ⑤전년 같은 기간 | ⑥전년 대비 증감율 | ⑦흑자적자전환여부
//   (옛 양식은 전환여부 칸이 없어 5개: 이번 | 직전 | 직전 대비% | 전년 | 전년 대비%)
//   월별 매출만 따로 알리는 공시(카지노·자동차 판매 등)는 이 표가 전부 "-"라서 요약이 붙지 않습니다.
export function parseEarnings(cells) {
  const unit = unitOf(cells) || 1e6; // 양식 기본 단위는 백만원
  const pick = (re) => {
    const v = valuesAfter(cells, re, true);
    if (!v) return null;
    const cur = numOf(v[0]);
    if (cur === null) return null;
    const wide = v.length >= 7;
    const prevYear = numOf(wide ? v[4] : v[3]);
    const pctCell = (wide ? v[5] : v[4]) || "";
    const turn = wide ? v[6] || "" : "";
    return { cur: cur * unit, ...yoyOf(cur, prevYear, NOTE.test(norm(turn)) ? turn : pctCell) };
  };
  const rev = pick(/^매출액$/);
  const op = pick(/^영업이익$/);
  if (!rev && !op) return null;
  const out = { k: "earn", base: "전년 같은 기간" };
  if (rev) Object.assign(out, { rev: rev.cur }, rev.yoy !== undefined ? { revYoy: rev.yoy } : {}, rev.note ? { revNote: rev.note } : {});
  if (op) Object.assign(out, { op: op.cur }, op.yoy !== undefined ? { opYoy: op.yoy } : {}, op.note ? { opNote: op.note } : {});
  return out;
}

// 매출액또는손익구조 30%(대규모법인 15%) 이상 변동: - 매출액 | 올해 | 작년 | 증감금액 | 증감비율(%)
export function parseEarningsChange(cells) {
  const unit = unitOf(cells) || 1;
  const pick = (re) => {
    const v = valuesAfter(cells, re, false);
    if (!v) return null;
    const cur = numOf(v[0]);
    const prev = numOf(v[1]);
    if (cur === null) return null;
    return { cur: cur * unit, ...yoyOf(cur, prev, v.length >= 4 ? v[3] : "") };
  };
  const rev = pick(/^-?매출액(\(|$)/);
  const op = pick(/^-?영업이익$/);
  if (!rev && !op) return null;
  const out = { k: "earn", base: "직전 해" };
  if (rev) Object.assign(out, { rev: rev.cur }, rev.yoy !== undefined ? { revYoy: rev.yoy } : {}, rev.note ? { revNote: rev.note } : {});
  if (op) Object.assign(out, { op: op.cur }, op.yoy !== undefined ? { opYoy: op.yoy } : {}, op.note ? { opNote: op.note } : {});
  return out;
}

// 어떤 공시를 요약할 수 있나(제목으로 판단) → "deal" | "earn" | "earnchg" | null
export function summaryKind(title) {
  const n = norm(title);
  if (/단일판매.?공급계약체결/.test(n)) return "deal";
  if (/영업\(잠정\)실적/.test(n)) return "earn";
  if (/매출액또는손익구조/.test(n)) return "earnchg";
  return null;
}

// 공시 한 건 → 요약. 문서를 못 받으면 undefined(다음에 다시), 읽었는데 숫자를 못 찾으면 null.
export async function summarizeFiling(rceptNo, title) {
  const kind = summaryKind(title);
  if (!kind) return null;
  const xml = await fetchDocText(rceptNo);
  if (xml === undefined) return undefined;
  if (!xml) return null;
  const cells = docCells(xml);
  try {
    if (kind === "deal") return parseDeal(cells);
    if (kind === "earn") return parseEarnings(cells);
    return parseEarningsChange(cells);
  } catch {
    return null;
  }
}
