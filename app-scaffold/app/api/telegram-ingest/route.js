// POST /api/telegram-ingest
//
// Receives one Telegram channel message at a time, pushed in real time by
// the listener script (Telethon userbot) running on the Oracle Cloud VM —
// see server/listener.py in this package. Runs it through the exact same
// filter → match → publish pipeline as app/api/poll/route.js (shared code
// lives in lib/newsPipeline.js), so the site's feed treats a Telegram-
// sourced item identically to a Naver-News-sourced one.
//
// Auth: a shared secret, same pattern as CRON_SECRET on /api/poll. Set
// TELEGRAM_INGEST_SECRET as an env var (add it to
// scripts/push-secrets.mjs's NAMES list too, and to the Cloudflare
// dashboard's "Build variables and secrets"), and put the identical value
// in server/listener.py's INGEST_SECRET.
//
// Expected JSON body:
//   { "channel": "@NEWSZZANG", "messageId": 12345, "text": "...",
//     "date": "2026-09-04T10:00:00.000Z" }

// [2026-09-11 추가] 텔레그램 메시지가 "마지막으로 언제 도착했는지"를 Redis에
// 남겨둠 — /health 화면에서 "뉴스가 안 올라오는 게 오라클 서버(수집기)가
// 죽어서인지, 아니면 메시지는 오는데 전부 필터링되고 있어서인지"를 구분하기
// 위함. 자세한 배경은 lib/runStatus.js 상단 설명 참고.
import { getRedis } from "../../../lib/redis";
import { econResultOf } from "../../../lib/econEvents";
// [2026-12-30 추가] 미국·해외 뉴스 — lib/usFeed.js(번역·관련주), lib/usMatch.js(미국 종목 찾기·[미국]/[해외] 구분)
import { buildUsItem, cleanUsTitle, countUsPublished, isUsChannel, channelName } from "../../../lib/usFeed";
import { sendToWar } from "../../../lib/warNews";
import { findUsStocks, regionOf, withRegion } from "../../../lib/usMatch";
import { recordRun, RUN_TELEGRAM, countIngest, logRejected } from "../../../lib/runStatus";
import {
  extractMatchCandidates,
  getCachedUniverse,
  isMarketMovingHeadline,
  matchStocks,
  finalizeMatches,
  telegramMessageKey,
  SEEN_TTL_SECONDS,
  publishFeedItem,
} from "../../../lib/newsPipeline";

// Same ceiling as /api/poll — one message means at most one filter call +
// one match call, so this is generous headroom, not an expected duration.
export const maxDuration = 60;

// Telegram channel messages don't come pre-split into "headline" +
// "summary" the way Naver News API results do — they're just one block of
// text (per 재성's channel, usually a press-article title/summary the
// channel operator already condensed, sometimes with a link). Treat the
// first line as a pseudo-headline and the whole message as the summary, so
// the same filter/match prompts built for [뉴스 제목]/[뉴스 요약] still get
// a sensible split to work with.
// 채널 운영자가 헤드라인 맨 앞에 이모지(✅, 🚨 등)를 붙이는 경우가 많은데,
// 그게 그대로 제목·본문에 노출되는 게 지저분해 보인다는 재성님 피드백을
// 반영 — 문장 맨 앞에 붙은 이모지(+ 그 뒤 공백)만 제거함. 문장 중간에
// 있는 이모지는 안 건드림(요청받은 범위가 "제목/본문 앞"이라서).
// ️(variation selector: 이모지를 "그림체"로 표시하라는 보이지 않는
// 표시)와 ‍(zero-width joiner: 여러 이모지를 하나로 합칠 때 씀)도
// 이모지 뒤에 안 보이게 자주 붙어있어서 같이 제거해야 완전히 지워짐.
function stripLeadingEmoji(text) {
  return (text || "").replace(/^[\p{Extended_Pictographic}\p{Emoji_Presentation}\uFE0F\u200D\s]+/u, "");
}

// [2026-09-08 추가] 재성님 요청 — "[약업]", "[재업]"처럼 채널 운영자가 자기
// 채널/출처 표시용으로 그냥 붙이는 태그는 기사 내용과 무관하니 지워야 하고,
// 반대로 "[특징주]", "[속보]"처럼 기사 성격 자체를 나타내는 진짜 태그는 그대로
// 살려야 함(재성님 확인: "특징주, 속보 이런 글씨는 그대로 가져와도 돼"). 그래서
// "지울 태그"만 화이트리스트로 관리함(블랙리스트로 하면 새로 나타나는 진짜
// 태그까지 실수로 지울 위험이 있음) — 나중에 재성님이 다른 태그도 지워달라고
// 하면 이 배열에 그 단어만 한 줄 추가하면 됨.
const NOISE_LEADING_TAGS = ["약업", "재업"];

// [2026-09-08 추가] 재성님 리포트 — "[김과장 네프콘]" 처럼 개인 브랜드·유료
// 세미나/컨퍼런스 홍보용으로 붙는 태그가, 본문 내용이 진짜 시황처럼 그럴듯해서
// (이 경우도 LNG·천연가스 얘기라 AI 필터가 재료성 있다고 판단해버림) 광고인데도
// 필터를 통과해 게재된 사례. NOISE_LEADING_TAGS(약업/재업)는 "태그만 지우고
// 본문은 진짜 뉴스로 계속 진행"하는 경우고, 이건 반대로 "이 태그가 보이면
// 광고이므로 메시지 전체를 아예 게재하지 않음" — AI 필터를 태우기 전에
// 여기서 하드 차단해서 확실하게 막음. 나중에 다른 광고 태그가 또 나오면
// 이 배열에 한 줄만 추가하면 됨.
const AD_LEADING_TAGS = ["김과장 네프콘"];

function isAdTaggedMessage(text) {
  const match = (text || "").trim().match(/^\[([^[\]]{1,20})\]/);
  return !!match && AD_LEADING_TAGS.includes(match[1].trim());
}

function stripNoiseLeadingTag(text) {
  const t = text || "";
  const match = t.match(/^\[([^[\]]{1,10})\]\s*/);
  if (match && NOISE_LEADING_TAGS.includes(match[1].trim())) {
    return t.slice(match[0].length);
  }
  return t;
}

// [2026-09-24 추가] 재성님 리포트 — 카드 제목이 "[종목이보영] 이수페타시스,
// 고부가 AI 기판으로 성장 가속"처럼, 언론사 연재 코너 이름이 제목 앞에 그대로
// 붙어서 나오는 문제.
//
// 원인은 두 가지였습니다.
//  ① 위 NOISE_LEADING_TAGS는 "지울 태그"를 하나씩 등록하는 방식이라,
//     [종목이보영]처럼 처음 보는 코너 이름은 그냥 통과합니다. 그런데 연재
//     코너 이름은 언론사마다 수십 가지라 매번 한 줄씩 추가하는 걸로는 끝이
//     나지 않습니다.
//  ② 텔레그램 메시지에 제목이 없어서 원문 기사에서 제목(og:title)을 대신
//     가져오는 경우에는, 그 제목에 태그 청소를 아예 안 하고 있었습니다.
//     [종목이보영] 같은 코너 이름이 바로 여기로 들어옵니다.
//
// 그래서 방식을 뒤집었습니다. 이제는 "남길 태그"만 정해두고(KEEP_LEADING_TAGS),
// 그 목록에 없는 대괄호 태그는 제목 앞에서 전부 지웁니다. 재성님이 예전에
// "특징주, 속보 이런 글씨는 그대로 가져와도 돼"라고 하신 것들은 그대로 남고,
// 언론사 코너 이름·기자 브랜드 같은 건 새로 나타나도 자동으로 지워집니다.
// 나중에 "이 태그도 남겨줘" 하실 게 생기면 아래 배열에 한 단어만 추가하면 됩니다.
const KEEP_LEADING_TAGS = [
  "속보",
  "단독",
  "특징주",
  "급등주",
  "급락주",
  "상한가",
  "하한가",
  "공시",
  "마감",
  "개장",
  "시황",
  "종합",
  "긴급",
  "1보",
  "2보",
  "3보",
];

// 제목 맨 앞의 대괄호 태그 하나를 잡아내는 패턴. 대괄호는 []뿐 아니라
// 【】 형태로 쓰는 언론사도 있어서 둘 다 인식합니다.
const LEADING_TAG_RE = /^\s*[[【]\s*([^[\]【】]{1,20}?)\s*[\]】]\s*/;

function stripBrandLeadingTags(title) {
  const original = (title || "").trim();
  let rest = original;
  const kept = [];
  // "[종목이보영][단독] 제목"처럼 태그가 여러 개 붙는 경우가 있어서 최대
  // 4개까지 훑어보고, 남길 태그만 순서대로 다시 앞에 붙여줍니다.
  for (let i = 0; i < 4; i++) {
    const match = rest.match(LEADING_TAG_RE);
    if (!match) break;
    const tag = match[1].replace(/\s+/g, "");
    if (KEEP_LEADING_TAGS.includes(tag)) kept.push(`[${tag}]`);
    rest = rest.slice(match[0].length).trim();
  }
  // 태그를 다 떼고 나니 제목이 통째로 사라지는 경우(태그만 있는 제목)에는
  // 원래 제목을 그대로 씁니다 — 빈 제목으로 게재되는 게 더 나쁩니다.
  if (!rest) return original;
  return (kept.length ? `${kept.join("")} ${rest}` : rest).trim();
}

// 이모지와 잡음 태그가 여러 겹으로 붙어있을 수 있어서(예: "✅[약업] 제목"),
// 더 이상 안 지워질 때까지 번갈아 최대 5번 반복 적용함.
function cleanLeadingNoise(text) {
  let t = (text || "").trim();
  for (let i = 0; i < 5; i++) {
    const next = stripNoiseLeadingTag(stripLeadingEmoji(t)).trim();
    if (next === t) break;
    t = next;
  }
  return t;
}

// [2026-09-08 추가] 재성님 요청 — 텔레그램 메시지 원문을 그대로 summary에
// 다 넣으면 카드에 문단 여러 개짜리 "글 벽"이 통째로 뜨는 문제가 있었음.
// summary는 카드 미리보기 + AI 필터/매칭 프롬프트에 쓰이는 용도지(SYSTEM_PROMPT
// 자체가 "너한테는 뉴스 제목과 요약만 주어져"라고 전제함) 기사 전문을 보여주는
// 자리가 아님 — 전문은 "원문 기사 전체 보기" 링크로 감. 그래서:
// 1) 본문에 섞여 있는 실제 기사 URL과 그 뒤에 흔히 붙는 해시태그·구독 유도
//    문구 같은 꼬리말은 통째로 잘라내고(원문 링크는 extractArticleUrl로 이미
//    따로 뽑아서 "원문 기사 전체 보기"에 쓰고 있음),
// 2) 그러고 남은 본문도 일정 길이(SUMMARY_MAX_LENGTH)를 넘으면 자름 — 문장
//    중간이 아니라 마지막 줄바꿈/문장 경계에서 자르도록 함.
// [2026-09-08 수정] 재성님 리포트 — 카드에 제목과 본문(summary)이 완전히
// 똑같이 뜨는 경우가 있었음. 원인 두 가지: ① 예전엔 summary를 "제목+본문
// 전체"(text)에서 만들었는데, 짧은 속보성 메시지는 애초에 제목 한 줄 +
// 링크가 전부라(본문 문단 자체가 없음) 그 상태로 URL만 잘라내면 결과가
// 제목과 완전히 같아짐. ② 본문이 있는 경우에도 summary 맨 앞에 제목이 또
// 한 번 포함돼 있었음. 그래서 이제 summary는 "제목 줄 다음"부터만 뽑고,
// 그 나머지가 아예 없으면(=제목+링크만 있는 메시지) summary를 빈
// 문자열로 둬서 프론트에서 그 줄 자체를 안 보여주도록 함
// (components/NewsCard.js 참고) — 제목 반복보다 안 보여주는 게 나음. 길이
// 상한도 280 -> 100자로 줄임(재성님 요청).
const SUMMARY_MAX_LENGTH = 100;

function trimSummaryBody(text) {
  let t = (text || "").replace(/https?:\/\/\S+[\s\S]*$/, "").trim();
  if (!t) return "";
  if (t.length <= SUMMARY_MAX_LENGTH) return t;
  const cut = t.slice(0, SUMMARY_MAX_LENGTH);
  // 잘라낸 지점 바로 앞의 줄바꿈이나 문장 마침("다.", ". ") 위치를 찾아서 그
  // 자리에서 자름 — 다만 그 위치가 너무 앞쪽(원래 길이의 60% 미만)이면 그냥
  // 글자 수 기준으로 자름(문장부호 없는 메시지도 많아서).
  const lastBreak = Math.max(cut.lastIndexOf("\n"), cut.lastIndexOf("다. "), cut.lastIndexOf(". "));
  const safeCut = lastBreak > SUMMARY_MAX_LENGTH * 0.6 ? cut.slice(0, lastBreak + 1) : cut;
  return safeCut.trim() + "…";
}

// [2026-09-08 추가] 재성님 리포트 — "AWAKE 실시간 주식 공시 정리채널"에서
// 넘어온(그 채널이 다른 채널로 전달한) 메시지의 제목이 "2026.09.08
// 15:03:44" 같은 타임스탬프로만 뜨는 문제. 원인: 이 채널 메시지는 일반
// 뉴스와 형식이 완전히 달라서, 첫 줄이 헤드라인이 아니라 타임스탬프뿐이고
// 실제 내용은 "기업명:", "보고서명:", "계약상대 :" 같은 "키: 값" 줄들로만
// 이뤄진 "공시 요약" 포맷임(전자공시 DART 내용을 봇이 필드별로 정리해서
// 보내주는 방식). splitMessageText의 "첫 줄 = 제목" 규칙은 일반 뉴스에는
// 맞지만 이 포맷에는 안 맞아서, 이 포맷을 감지하면 필드를 직접 조합해
// 자연스러운 한국어 제목을 새로 만들어줌.
function buildDisclosureHeadline(text) {
  if (!/기업명\s*[:：]/.test(text)) return null; // 이 포맷의 표식 — 없으면 일반 메시지

  const fields = {};
  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(/^([가-힣A-Za-z0-9\s]{2,12}?)\s*[:：]\s*(.+)$/);
    if (!m) continue;
    const key = m[1].trim();
    if (!(key in fields)) fields[key] = m[2].trim(); // 같은 키가 또 나와도 처음 값만 씀
  }

  // "대명에너지(시가총액: 2,324억) A389260" 형태에서 회사명만 뽑음(괄호 앞까지).
  const companyName = (fields["기업명"] || "").split("(")[0].trim();
  if (!companyName) return null;

  const counterparty = fields["계약상대"]; // 있으면 계약 상대방
  const amount = fields["계약금액"]; // 있으면 계약 규모
  const label = fields["보고서명"] || fields["계약내용"] || "공시"; // 공시 종류 — 없으면 마지막 대체

  let title = `${companyName},`;
  if (counterparty) title += ` ${counterparty} 대상`;
  if (amount) title += ` ${amount} 규모`;
  title += ` ${label}`;
  return title.replace(/\s+/g, " ").trim().slice(0, 200);
}

function splitMessageText(raw) {
  const text = cleanLeadingNoise(raw);
  if (!text) return { title: "", summary: "" };
  const disclosureTitle = buildDisclosureHeadline(text);
  const firstBreak = text.indexOf("\n");
  const firstLineTitle = (firstBreak === -1 ? text : text.slice(0, firstBreak)).trim().slice(0, 200);
  const title = disclosureTitle || firstLineTitle || text.slice(0, 200);
  // 제목 줄 "다음" 부분만 본문으로 취급 — 줄바꿈이 아예 없던 메시지(제목+
  // 링크만 있던 경우)라면 bodyOnly는 빈 문자열이 되고, trimSummaryBody도
  // 빈 문자열을 그대로 돌려줘서 summary가 "" 가 됨. 공시 포맷이어도 제목만
  // 새로 만들 뿐 본문(summary) 추출 방식은 그대로 — 원래도 "첫 줄(타임스탬프)
  // 다음"부터 잘 뽑혔음(NewsCard에 이미 정상적으로 보이던 부분).
  const bodyOnly = firstBreak === -1 ? "" : text.slice(firstBreak + 1);
  return { title, summary: trimSummaryBody(bodyOnly) };
}

// 채널 메시지 본문에서 실제 기사 URL을 찾아냄(보통 헤드라인 뒤에
// "https://www.hankyung.com/article/..." 처럼 붙어서 옴). 찾으면 그 URL을
// "원문 기사 전체 보기" 링크로 씀.
//
// [2026-09-07 변경] 링크가 없는 메시지는 아예 게재하지 않도록 함(재성님
// 요청) — 예전엔 링크가 없으면 텔레그램 메시지 자체로 대체 연결했는데,
// 그러면 방문자가 "원문 기사 전체 보기"를 눌러도 실제 기사가 아니라
// 텔레그램으로 가게 되니까, 아예 그런 메시지는 필터링 단계에서 걸러냄.
// URL 뒤에 붙은 문장부호(마침표·괄호·따옴표 등)는 URL의 일부가 아닐
// 확률이 높아서 잘라냄.
function extractArticleUrl(rawText) {
  const match = (rawText || "").match(/https?:\/\/[^\s<>"'\)]+/);
  if (!match) return null;
  return match[0].replace(/[),.!?"'”’]+$/g, "") || null;
}

// [2026-09-08 추가] 재성님 리포트 — "본문내용이 전혀 안 적히고 있어". 원인:
// 이 채널은 "제목 한 줄 + 링크"만 오는 메시지가 대부분이라(문단으로 된 본문
// 자체가 없음), splitMessageText가 뽑아내는 summary가 거의 항상 빈 문자열이
// 됨 — 의도한 동작(제목 반복 방지)이었지만, 그 결과 카드에 본문이 아예
// 안 보이는 경우가 너무 잦아짐. 그래서 텔레그램 메시지 자체에 본문이 없으면,
// 링크로 걸린 실제 기사 페이지에서 og:description(대부분의 국내 언론사가
// 기사 요약을 이 메타태그에 넣어둠)을 대신 가져와서 씀 — 진짜 기사 요약이라
// 제목과 겹칠 걱정도 없음.
//
// [2026-09-08 수정(2차)] 재성님 리포트 — 카드 제목이 아예
// "http://www.hani.co.kr/arti/area/honam/1276805.html" 처럼 URL 그대로
// 뜨는 경우 발견. 원인: 이 메시지는 헤드라인 텍스트 없이 링크 하나만 딱
// 왔던 경우라(첫 줄 자체가 URL), splitMessageText의 "첫 줄 = 제목" 규칙이
// 그 URL을 그대로 제목으로 삼아버림. 그래서 제목도 og:description과 같은
// 방식으로 원문 기사 페이지에서 og:title(대부분의 언론사가 기사 제목을
// 이 메타태그에 정확히 넣어둠)을 대신 가져오도록 함 — summary와 한 번의
// fetch로 같이 처리(제목·본문 둘 다 필요한 경우 URL을 두 번 요청하지
// 않게). 사이트 구조가 달라도 안전하게 실패(빈 문자열 반환)하도록 하고,
// 이 시도 자체가 전체 게재 흐름을 막지 않게 함(아래 POST 핸들러의 호출부
// 참고 — 제목을 끝내 못 찾으면 그때는 게재 자체를 건너뜀).
function decodeHtmlEntities(raw) {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pickMetaContent(html, patterns) {
  for (const re of patterns) {
    const m = html.match(re);
    if (m && m[1] && m[1].trim()) return m[1];
  }
  return "";
}

// [2026-11-05 추가] 재성님 리포트 — 속보 카드 요약이 "KCC�� �̱�…"처럼 글자가 깨져서 보임.
//   원인: 일부 언론사 페이지는 한글을 옛날 방식(EUC-KR)으로 보내는데, 예전엔 무조건 UTF-8로 읽었음.
//   → 페이지가 알려 주는 글자 방식(Content-Type 또는 <meta charset>)을 보고 그 방식으로 읽음.
//     그래도 깨진 글자(�)가 섞여 나오면 그 제목·요약은 아예 쓰지 않음(깨진 글이 카드에 뜨는 것보다 비워 두는 게 나음).
const BROKEN_CHAR_RE = /\uFFFD/g;
function looksBroken(text) {
  return (String(text || "").match(BROKEN_CHAR_RE) || []).length >= 2;
}
async function readHtml(res) {
  const buf = await res.arrayBuffer();
  const head = new TextDecoder("utf-8").decode(buf.slice(0, 4096)); // <meta charset> 찾기용(영문 부분만 보면 됨)
  const ct = res.headers.get("content-type") || "";
  const m = /charset=["']?([\w-]+)/i.exec(ct) || /<meta[^>]+charset=["']?([\w-]+)/i.exec(head);
  let cs = (m?.[1] || "utf-8").toLowerCase();
  if (["ks_c_5601-1987", "euc_kr", "ksc5601", "ks_c_5601", "cp949", "x-windows-949", "windows-949"].includes(cs)) cs = "euc-kr";
  if (cs !== "utf-8" && cs !== "utf8") {
    try {
      return new TextDecoder(cs).decode(buf);
    } catch {
      // 이 서버가 그 글자 방식을 못 읽으면 UTF-8로 읽고, 아래에서 깨진 글자 검사로 걸러 냄
    }
  }
  return new TextDecoder("utf-8").decode(buf);
}

async function fetchArticleMetaFallback(url) {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; newsmeme-bot/1.0)" },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return { title: "", summary: "" };
    const html = await readHtml(res); // [2026-11-05] 예전: res.text()(무조건 UTF-8) → 한글 깨짐

    // og:xxx을 우선 쓰고, 없으면 일반 메타태그/<title> 태그로 대체. 속성
    // 순서(property/content vs content/property)가 사이트마다 달라서 두
    // 방향 다 시도함.
    const rawTitle =
      pickMetaContent(html, [
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i,
        /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:title["']/i,
      ]) || (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");

    const rawSummary = pickMetaContent(html, [
      /<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i,
      /<meta[^>]+content=["']([^"']*)["'][^>]+property=["']og:description["']/i,
      /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i,
      /<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i,
    ]);

    const title = rawTitle ? decodeHtmlEntities(rawTitle).slice(0, 200) : "";
    const summary = rawSummary ? trimSummaryBody(decodeHtmlEntities(rawSummary)) : "";
    return {
      title: looksBroken(title) ? "" : title,
      summary: looksBroken(summary) ? "" : summary,
    };
  } catch {
    // 사이트 차단, 타임아웃, HTML 구조 이상 등 — 실패해도 게재 자체를
    // 무조건 막진 않고, 호출부에서 상황에 맞게 처리함(제목이 필요했는데
    // 못 얻었으면 게재를 건너뜀 / summary만 필요했으면 빈 채로 진행).
    return { title: "", summary: "" };
  }
}

// 텔레그램 메시지에 헤드라인 텍스트 없이 링크만 달랑 온 경우, splitMessageText가
// 그 링크 자체를 "제목"으로 뽑아버림 — 그걸 감지하기 위한 판별.
function looksLikeBareUrl(text) {
  return /^https?:\/\/\S+$/i.test((text || "").trim());
}

// [2026-09-09 추가] 재성님 리포트 — 채널 운영자가 기사 링크 위에 자기
// 코멘트("케이엔에스 상승 이유로 보입니다." 같은 식)를 한 줄 적어서 보내는
// 경우, splitMessageText의 "첫 줄 = 제목" 규칙이 이 코멘트를 그대로 카드
// 제목으로 삼아버림 — 실제 기사 제목("케이엔에스, 日 기업향 원통형 배터리
// 자동화 설비 수주")이 아니라 운영자의 사견이 뜨는 문제.
//
// 한국어 뉴스 기사 제목은 거의 항상 명사형·개조식으로 끝나고("~수주",
// "~발표", "~확대" 등) "-습니다/-입니다" 같은 정중한 문장 종결형으로는
// 거의 안 끝나는 반면, 사람이 직접 쓴 코멘트("~보입니다", "~같아요",
// "~네요")는 이런 종결형으로 끝나는 경우가 많음 — 이 차이로 감지함.
// [2026-10-30 추가] 재성님: "진짜 쌉 민폐 국가. 이나라도 응징 좀 당해야되는데" 같은
//   채널 운영자의 감정 섞인 한마디가 기사 제목 자리에 그대로 실려 게재됨("이런건 좀 심한데").
//   → 욕설·비속어·인터넷 말투(ㅋㅋ, ㄷㄷ 등)가 있거나, 말하듯 끝나는 문장이면(…는데, …야, …겠다 등)
//     "운영자 코멘트"로 보고 원문 기사 제목(og:title)으로 바꿉니다. 원문 제목도 못 가져오면 아예 게재하지 않습니다.
const PROFANITY_RE = /(씨발|시발|씨바|시바|ㅅㅂ|ㅆㅂ|씹|쌉|존나|졸라|ㅈㄴ|좆|병신|ㅂㅅ|븅신|미친놈|미친년|개새|새끼|ㅅㄲ|닥쳐|꺼져|지랄|ㅈㄹ|염병|엿먹|빡치|좆같)/;
const NET_SLANG_RE = /(ㅋㅋ|ㅎㅎ|ㅠㅠ|ㅜㅜ|ㄷㄷ|ㄹㅇ|ㅇㅇ|ㅉㅉ|ㄱㄱ|ㅗ)/;
export function hasProfanity(text) {
  return PROFANITY_RE.test(String(text || ""));
}
// [2026-11-04 추가] 재성님 리포트(스크린샷) — 제목 자리에 "얘네는 또 왜"가 그대로 실림.
//   그 채널 메시지 모양: 1줄 = 운영자 한마디, 2줄 = 진짜 기사 제목(합참 "북한, 동해상으로 미상 발사체 발사"), 3줄 = 링크.
//   "왜"로 끝나는 말, "얘네·쟤네·이거"처럼 수다 말투로 시작하는 말, "…나요/…까요/…죠"로 끝나는 말은
//   예전 규칙에 안 걸렸습니다. 아래 규칙을 더하고, 아주 짧은 한 줄(띄어쓰기 빼고 8자 이하, 숫자·영문 없음)도
//   운영자 한마디로 봅니다. 혹시 진짜 짧은 기사 제목이 걸려도, 원문 기사 제목(og:title)으로 바꿔 쓰거나
//   메시지 둘째 줄의 진짜 제목을 쓰므로 기사가 사라지지는 않습니다(아래 POST 참고).
const CHAT_START_RE = /^(얘네|얘들|얘는|얘가|쟤네|쟤들|쟤는|쟤가|걔네|걔들|걔는|걔가|이거|저거|요거|이놈|저놈|요놈|이 ?양반|형님들|여러분|헐|와\s|와!|아니\s|역시\s|또\s|드디어\s|ㄷ)/;
const CHAT_END_RE = /(왜|뭐|뭐야|뭔데|뭐임|어째|나요|까요|가요|죠|지요|대박|헐|실화냐|실화|미쳤네|미쳤다|어휴|아이고|가즈아|가자|간다잉|ㄷ|ㅠ|ㅜ)[.!?~…]*$/;
function looksLikeOperatorComment(text) {
  const t = (text || "").trim();
  if (!t) return false;
  if (PROFANITY_RE.test(t) || NET_SLANG_RE.test(t)) return true;
  if (CHAT_START_RE.test(t) || CHAT_END_RE.test(t)) return true;
  // 아주 짧은 한 줄 — 기사 제목은 보통 이보다 깁니다(숫자·영문·따옴표가 있으면 제목일 수 있어 제외)
  if (t.replace(/\s/g, "").length <= 8 && !/[0-9A-Za-z%"'“”‘’\[\]]/.test(t)) return true;
  // 존댓말 설명조로 끝나는 문장(예전부터 있던 규칙)
  if (/(니다|같아요|보여요|네요|세요)[.!?~…]*$/.test(t)) return true;
  // 말하듯 끝나는 반말·혼잣말(기사 제목은 거의 이렇게 끝나지 않음)
  if (/(는데|는데요|되는데|하는데|겠다|겠네|싶다|좋겠다|해야지|해야겠다|야지|구나|군요|잖아|잖아요|거든|더라|네|냐|니\?|나\?|ㅋ|ㅎ)[.!?~…]*$/.test(t)) return true;
  // 제목 중간에 마침표로 문장이 끊기는 경우(예: "...국가. 이나라도...") — 기사 제목은 보통 한 문장
  if (/[가-힣]\.\s+[가-힣]/.test(t) && !/\d\.\d/.test(t)) return true;
  return false;
}

// [2026-11-04 추가] 메시지 본문 첫 줄이 기사 제목처럼 생겼으면 { title, rest }, 아니면 null
function headlineFromBody(body) {
  const lines = String(body || "").split("\n").map((x) => x.trim()).filter(Boolean);
  const first = lines[0] || "";
  if (first.length < 8 || first.length > 150) return null;
  if (/^https?:\/\//i.test(first) || looksLikeOperatorComment(first)) return null;
  if (/(니다|어요|아요|해요)[.!?~…]*$/.test(first)) return null; // 설명 문장이면 제목이 아님
  return { title: first, rest: lines.slice(1).join("\n") };
}

// [2026-10-26 추가 — "서버 깨워두기" 전용 입구]
// 사이트 서버(Vercel)는 한동안 요청이 없으면 잠들고, 잠든 상태에서 첫 속보가
// 오면 깨어나는 데만 1~3초를 더 씁니다. 그래서 오라클 서버의 리스너가 4분마다
// 이 주소를 한 번씩 "똑똑" 두드려서 서버가 잠들지 않게 합니다.
// 여기서는 Redis도 AI도 전혀 부르지 않고 "ok"만 돌려주므로 비용이 0입니다.
// 비밀번호도 필요 없습니다 — 아무 정보도 돌려주지 않으니까요.
export async function GET() {
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request) {
  // [2026-10-28 수정] 재성님: 수집기 로그에 "401 인증되지 않은 요청"이 계속 찍히는데 두 곳 값은 똑같다고 확인.
  //   클라우드플레어 화면에 값을 붙여 넣을 때 앞뒤 빈칸·줄바꿈·따옴표가 같이 들어가는 경우가 흔해서,
  //   비교하기 전에 양쪽 다 앞뒤 빈칸·줄바꿈·따옴표를 떼고 비교합니다(보안 수준은 그대로).
  const clean = (v) => String(v || "").trim().replace(/^["'`]+|["'`]+$/g, "").trim();
  const ingestSecret = clean(process.env.TELEGRAM_INGEST_SECRET);
  if (!ingestSecret) {
    return Response.json(
      { error: "TELEGRAM_INGEST_SECRET 환경변수가 설정되지 않았습니다." },
      { status: 500 }
    );
  }
  const provided = clean(
    request.headers.get("authorization")?.replace(/^\s*Bearer\s+/i, "") ||
      new URL(request.url).searchParams.get("secret")
  );
  if (provided !== ingestSecret) {
    // 원인 찾기용: 값 자체는 절대 내보내지 않고 "글자 수"만 알려 줌(수집기 로그에 찍힘).
    //   두 숫자가 다르면 클라우드플레어 쪽 값이 수집기(listener.py) 값과 다르다는 뜻입니다.
    return Response.json(
      { error: "인증되지 않은 요청입니다.", siteSecretLength: ingestSecret.length, sentSecretLength: provided.length },
      { status: 401 }
    );
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "요청 본문이 올바른 JSON이 아닙니다." }, { status: 400 });
  }

  const channel = String(body?.channel || "").trim();
  const messageId = body?.messageId;
  const rawText = String(body?.text || "");
  const date = body?.date;

  if (!channel || !messageId || !rawText.trim()) {
    return Response.json({ error: "channel, messageId, text는 필수입니다." }, { status: 400 });
  }

  const redis = getRedis();
  if (!redis) {
    return Response.json({ error: "Redis(Upstash) 환경변수가 아직 설정되지 않았습니다." }, { status: 500 });
  }

  // [2026-09-18 변경 — 게재가 막혔을 때 원인을 못 찾던 문제]
  // 예전에는 여기서 "수신했다"는 사실만 기록하고 끝냈습니다. 그래서 2026-09-18
  // 처럼 "텔레그램 수집은 3분 전(정상)인데 뉴스 피드는 7시간째 멈춤" 상태가
  // 되면, 메시지가 어느 단계에서 왜 버려지는지 알 방법이 전혀 없었습니다.
  // 이제는 처리가 끝나는 모든 갈래에서 이 함수를 통해 결과까지 같이 남깁니다
  // — 메시지 한 건당 Redis 쓰기는 예전과 똑같이 1회입니다(각 갈래에서 딱
  // 한 번만 호출되므로).
  const preview = rawText.replace(/\s+/g, " ").trim().slice(0, 80);
  // [2026-10-28 추가] 결과별 하루 개수도 같이 셈(lib/runStatus.js countIngest) — /health에서 "어디서 몇 건 빠졌는지" 확인용
  // [2026-10-29 추가] 제목이 있는 "제외" 기사는 최근 60건 목록에도 남김(lib/runStatus.js logRejected) — 필터 조정용
  const logIngest = (outcome) =>
    Promise.all([
      recordRun(redis, RUN_TELEGRAM, { channel, messageId, preview, ...outcome }),
      countIngest(redis, outcome.stage === "제외" ? outcome.reason : outcome.stage),
      outcome.stage === "제외" && outcome.title
        ? logRejected(redis, { reason: outcome.reason, title: outcome.title, channel, messageId })
        : null,
    ]);

  const key = telegramMessageKey(channel, messageId);
  const alreadySeen = await redis.get(key);
  if (alreadySeen) {
    await logIngest({ stage: "중복", reason: "이미 처리된 메시지" });
    return Response.json({ published: false, reason: "이미 처리된 메시지" });
  }

  if (isAdTaggedMessage(cleanLeadingNoise(rawText))) {
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    await logIngest({ stage: "제외", reason: "광고성 태그" });
    return Response.json({ published: false, reason: "광고성 태그로 제외됨" });
  }

  // ── [2026-12-30 추가] 미국·해외 뉴스를 한국어로 올리는 길 ──
  //   재성님: "해외뉴스도 띄우고싶거든 번역된 한국말로 … 제목 앞에 [해외] 또는 [미국] 표시"
  //   ① 미국 뉴스 전용 채널 글은 전부 여기로 ② 한국 채널의 미국 뉴스 중 한국 관련주가 없어 버려지던 것도 여기로
  const tryUsNews = async ({ title: t, body = "", link, region = "", strict }) => {
    let built;
    try {
      built = await buildUsItem(redis, { title: t, body, link, region, strict });
    } catch (err) {
      await logIngest({ stage: "오류", step: "해외뉴스(AI 호출)", error: String(err.message || err).slice(0, 300) });
      return Response.json({ error: "해외뉴스 처리 실패: " + String(err.message || err) }, { status: 500 });
    }
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    if (!built.ok || hasProfanity(built.item.title)) {
      // [2027-01-02] 종목이 없어 버려질 전쟁·유가 뉴스는 전쟁 뉴스 쪽으로 넘겨 다시 봄(lib/warNews.js)
      const toWar = !built.ok && /종목/.test(built.reason) && (await sendToWar(redis, { title: t, link, date }));
      const reason = built.ok ? "제목에 비속어" : toWar ? "전쟁·유가 뉴스로 넘김" : built.reason;
      await logIngest({ stage: "제외", reason, title: t.slice(0, 80) });
      return Response.json({ published: false, reason });
    }
    const it = built.item;
    const result = await publishFeedItem(
      redis,
      {
        id: key,
        keyword: "속보",
        title: withRegion(it.title, it.region),
        summary: it.summary,
        link,
        pubDate: date || new Date().toISOString(),
        matches: it.matches,
        source: "telegram",
        channel,
        region: it.region,
        usMatches: it.usMatches,
        ...(it.title !== t ? { titleOrig: t } : {}),
      },
      []
    );
    if (result.published) {
      await countUsPublished(redis);
      await logIngest({ stage: "게재", title: it.title.slice(0, 80), matchCount: it.matches.length, region: it.region });
    } else {
      await logIngest({ stage: "제외", reason: "같은 이야기 중복", title: it.title.slice(0, 80) });
    }
    return Response.json(result);
  };
  if (isUsChannel(channel)) {
    const url = extractArticleUrl(rawText);
    const t = cleanUsTitle(rawText);
    // 기사 링크가 없는 채널(월터 블룸버그)은 그 텔레그램 글을 원문으로 연결
    return tryUsNews({ title: t, body: rawText.replace(/https?:\/\/\S+/g, "").slice(0, 600), link: url || `https://t.me/${channelName(channel)}/${messageId}`, strict: true });
  }

  const { title: rawTitle, summary: telegramSummary } = splitMessageText(rawText);
  if (!rawTitle) {
    await logIngest({ stage: "제외", reason: "빈 메시지" });
    return Response.json({ published: false, reason: "빈 메시지" });
  }

  const articleUrl = extractArticleUrl(rawText);

  // [2026-12-10 추가] 미국 주요 지표 "결과" 속보 — 재성님: "미국 CPI 결과 발표 같은 건 한 줄로 속보칸에(일반 뉴스처럼), 관련주는 없어도 됨"
  //   관련 종목이 없어도, 링크가 없어도 올립니다. 판단은 글자만 보고 하므로 AI 비용이 들지 않습니다(lib/econEvents.js econResultOf).
  //   같은 지표는 하룻밤에 정해진 건수(보통 1건)만 올립니다. 올리지 못했으면 아래 원래 흐름을 그대로 탑니다.
  const tryEconFlash = async (headline) => {
    const t = stripBrandLeadingTags(String(headline || "")).trim();
    const hit = econResultOf(t);
    if (!hit || hasProfanity(t) || looksLikeBareUrl(t)) return null;
    let n = 0;
    try {
      n = await redis.incr(`econflash:${hit.slot}`);
      if (n === 1) await redis.expire(`econflash:${hit.slot}`, 60 * 60 * 30);
    } catch {
      return null;
    }
    if (n > hit.max) return null;
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    const result = await publishFeedItem(
      redis,
      { id: key, keyword: "속보", title: t, summary: "", link: articleUrl || "https://newsmeme.co.kr/calendar", pubDate: date || new Date().toISOString(), matches: [], source: "telegram", channel, econ: hit.label, region: "미국" }, // [2026-12-30] "해외" 단추에도 나오게
      []
    );
    await logIngest({ stage: "게재", title: t.slice(0, 80), matchCount: 0, econ: hit.kind });
    return Response.json(result);
  };
  if (!looksLikeOperatorComment(rawTitle)) {
    const flashed = await tryEconFlash(rawTitle);
    if (flashed) return flashed;
  }

  if (!articleUrl) {
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    await logIngest({ stage: "제외", reason: "뉴스 링크 없음" });
    return Response.json({ published: false, reason: "뉴스 링크 없음" });
  }

  // 텔레그램 메시지 자체에 헤드라인/본문이 없으면(제목 없이 링크만 왔거나,
  // 제목+링크만 왔거나, 제목 자리에 운영자 코멘트만 있거나) 실제 기사
  // 페이지에서 제목·요약을 대신 가져옴 — 위 fetchArticleMetaFallback 주석
  // 참고. fetch는 필요할 때만(제목 또는 요약 중 하나라도 부족할 때) 한 번만 함.
  // [2026-10-26 추가 — 속보 지연 줄이기, 비용 그대로]
  // 예전에는 "원문 기사 제목 가져오기(최대 8초)"가 끝난 다음에야 "종목 목록
  // 불러오기(Redis)"를 시작했습니다. 두 일은 서로 기다릴 필요가 없어서, 이제
  // 여기서 종목 목록을 먼저 출발시켜 두고 기사 제목을 가져오는 동안 같이
  // 진행되게 했습니다. 어차피 바로 아래에서 꼭 쓰는 값이라 Redis 읽기 횟수는
  // 예전과 똑같이 1번입니다(돈이 더 들지 않음). 실패해도 null로 받아서 아래
  // 기존 오류 처리("시세 목록 가져오기" 오류 기록)가 그대로 동작합니다.
  const universePromise = getCachedUniverse(redis).catch(() => null);

  const isBareUrl = looksLikeBareUrl(rawTitle);
  const isOperatorComment = !isBareUrl && looksLikeOperatorComment(rawTitle);
  const needsTitleFallback = isBareUrl || isOperatorComment;
  let title = rawTitle;
  let summary = telegramSummary;
  if (needsTitleFallback || !summary) {
    const meta = await fetchArticleMetaFallback(articleUrl);
    if (needsTitleFallback) {
      if (meta.title) {
        title = meta.title;
      } else if (isBareUrl) {
        // 원문 기사에서도 제목을 못 뽑으면, URL을 그대로 제목으로 노출시키느니
        // 게재를 건너뜀(재성님 리포트 — 카드 제목이 통째로 URL로 뜨는 문제).
        await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
        await logIngest({ stage: "제외", reason: "제목 못 찾음(링크만)" });
        return Response.json({ published: false, reason: "제목을 찾을 수 없음(링크만 있는 메시지)" });
      }
      // [2026-11-04 추가] 원문 제목을 못 가져왔어도, 메시지 둘째 줄이 기사 제목처럼 생겼으면 그걸 제목으로
      //   (예: "얘네는 또 왜" ↵ 합참 "북한, 동해상으로 미상 발사체 발사" ↵ 링크)
      else if (headlineFromBody(telegramSummary)) {
        const alt = headlineFromBody(telegramSummary);
        title = alt.title;
        summary = alt.rest;
      }
      // [2026-10-30 변경] 예전엔 운영자 코멘트라도 제목으로 썼는데, 감정 섞인 말·욕설이 그대로
      //   실린 일이 있어(재성님 리포트) 이제는 원문 제목을 못 가져오면 게재하지 않습니다.
      else {
        await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
        await logIngest({ stage: "제외", reason: "제목 못 찾음(운영자 코멘트)", title: String(rawTitle).slice(0, 80) });
        return Response.json({ published: false, reason: "원문 제목을 찾을 수 없음(운영자 코멘트만 있는 메시지)" });
      }
    }
    if (!summary) summary = meta.summary || "";
  }

  // [2026-09-24 추가] 제목 앞에 붙은 언론사 연재 코너 이름·기자 브랜드 태그를
  // 여기서 한 번에 지웁니다(stripBrandLeadingTags 주석 참고). 텔레그램에서 온
  // 제목이든 원문 기사에서 가져온 제목이든 이 줄을 반드시 거치게 해서,
  // "[종목이보영] ..." 같은 게 카드에 그대로 노출되지 않게 합니다. 이 자리에
  // 둔 이유는, 뒤따르는 종목 매칭·AI 필터도 깨끗해진 제목을 쓰게 하기 위함입니다.
  title = stripBrandLeadingTags(title);

  // [2026-10-30 추가] 마지막 안전장치 — 원문 제목에서 가져왔는데도 욕설이 남아 있으면 게재하지 않음
  if (hasProfanity(title)) {
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    await logIngest({ stage: "제외", reason: "제목에 비속어", title: String(title).slice(0, 80) });
    return Response.json({ published: false, reason: "제목에 비속어가 있어 게재하지 않음" });
  }

  // [2026-09-18 추가 — AI 비용 절감] AI를 부르기 전에, 이 기사에 붙일 만한
  // 종목 후보가 하나라도 있는지 공짜로 먼저 확인합니다. 후보가 아예 없으면
  // 어차피 관련주를 못 붙여서 게재되지 않을 메시지이므로, AI를 한 번도 부르지
  // 않고 여기서 끝냅니다(잡담·공지·해외 일반뉴스 등이 여기서 걸러집니다).
  // (위에서 미리 출발시켜 둔 종목 목록을 여기서 받기만 합니다 — 대부분은
  //  이미 도착해 있어서 기다리는 시간이 0에 가깝습니다.)
  // [2026-12-10 추가] 원문 기사에서 가져온 제목으로도 한 번 더 확인(메시지 첫 줄이 운영자 한마디였던 경우)
  if (title !== rawTitle) {
    const flashed = await tryEconFlash(title);
    if (flashed) return flashed;
  }

  const universe = await universePromise;
  if (!universe) {
    await logIngest({ stage: "오류", step: "시세 목록(KRX) 가져오기", error: "getCachedUniverse가 null을 반환" });
    return Response.json(
      { error: "시세 데이터를 가져오지 못했습니다 (KRX 시세 목록을 만들지 못함)." },
      { status: 500 }
    );
  }

  const candidates = extractMatchCandidates(title, summary, universe.companyList);
  // [2026-12-30] 한국 관련주가 없는 미국·해외 뉴스는 버리지 않고 미국 관련주를 붙여 올림(미국 종목이 제목에 있을 때만)
  const foreignRegion = regionOf(title, { krNames: candidates.titleSubject ? [candidates.titleSubject.name] : [] });
  const canGoUs = Boolean(foreignRegion) && findUsStocks(title, 1).length > 0;
  if (candidates.stockCount === 0 && canGoUs) {
    return tryUsNews({ title, body: summary, link: articleUrl, region: foreignRegion, strict: false });
  }
  if (candidates.stockCount === 0) {
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    const toWar = await sendToWar(redis, { title, link: articleUrl, date }); // [2027-01-02]
    await logIngest({
      stage: "제외",
      reason: toWar ? "전쟁·유가 뉴스로 넘김" : "후보 종목 없음(AI 호출 안 함)",
      title: String(title).slice(0, 80),
    });
    return Response.json({ published: false, reason: "관련 종목 후보 없음" });
  }

  let passesFilter = false;
  try {
    passesFilter = await isMarketMovingHeadline(title, summary);
  } catch (err) {
    await logIngest({ stage: "오류", step: "재료성 판단(AI 호출)", error: String(err.message || err).slice(0, 300) });
    return Response.json({ error: "필터링 실패: " + String(err.message || err) }, { status: 500 });
  }

  if (!passesFilter) {
    await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });
    await logIngest({ stage: "제외", reason: "재료성 부족", title: String(title).slice(0, 80) });
    return Response.json({ published: false, reason: "재료성 부족으로 필터링됨" });
  }

  let rawMatches = [];
  try {
    rawMatches = await matchStocks(title, summary, universe.companyList);
  } catch (err) {
    await logIngest({ stage: "오류", step: "종목 매칭(AI 호출)", error: String(err.message || err).slice(0, 300) });
    return Response.json({ error: String(err.message || err) }, { status: 500 });
  }

  const matches = finalizeMatches(rawMatches, universe.priceMap);
  if (matches.length === 0 && canGoUs) {
    return tryUsNews({ title, body: summary, link: articleUrl, region: foreignRegion, strict: false });
  }
  await redis.set(key, "1", { ex: SEEN_TTL_SECONDS });

  if (matches.length === 0) {
    const toWar = await sendToWar(redis, { title, link: articleUrl, date }); // [2027-01-02]
    await logIngest({ stage: "제외", reason: toWar ? "전쟁·유가 뉴스로 넘김" : "관련 종목/테마 없음", title: String(title).slice(0, 80) });
    return Response.json({ published: false, reason: "관련 종목/테마 없음" });
  }

  // [2026-12-17 추가] 외국어 제목이면 한국어로 옮긴 제목으로 올립니다 — 재성님: "이런 거는 한글로 번역해서 올라가게 해"
  //   번역은 위 종목 매칭 때 같이 받아 온 것(추가 AI 호출 없음). 못 받았으면 원래 제목 그대로 올립니다.
  //   원래 제목은 titleOrig 에 남겨 두고, 원문 보기 링크는 그대로 원문 기사로 갑니다.
  const titleKo = rawMatches.titleKo && !hasProfanity(rawMatches.titleKo) ? rawMatches.titleKo : "";
  const titleOrig = titleKo ? title : "";
  if (titleKo) title = titleKo;
  if (titleKo && rawMatches.summaryKo && !hasProfanity(rawMatches.summaryKo)) summary = rawMatches.summaryKo;

  // [2026-12-30] 미국·해외 뉴스면 제목 앞에 표시 + 제목에 나온 미국 종목 붙이기(글자 비교라 AI 비용 없음)
  const region = regionOf(title, { krNames: matches.map((m) => m.name) });
  const usMatches = findUsStocks(title, 4);
  title = withRegion(title, region);

  const result = await publishFeedItem(
    redis,
    {
      id: key,
      // [2026-09-07 변경] "텔레그램·<채널명>"이었던 걸 "속보"로 통일함 —
      // 채널이 사용자명을 못 가져온 경우 "텔레그램·-1001208429502"처럼
      // 숫자 ID가 그대로 노출되는 문제가 있었고, 애초에 방문자 입장에서
      // "텔레그램"이라는 내부 수집 경로가 굳이 드러날 필요도 없었음.
      keyword: "속보",
      title,
      summary,
      link: articleUrl,
      pubDate: date || new Date().toISOString(),
      matches,
      source: "telegram",
      channel,
      ...(titleOrig ? { titleOrig } : {}),
      ...(region ? { region } : {}),
      ...(usMatches.length ? { usMatches } : {}),
    },
    []
  );

  // [2026-10-28 수정] 예전엔 "같은 이야기 중복"으로 안 올라간 경우도 "게재"로 기록돼서 원인을 못 찾았음
  if (result.published) {
    await logIngest({ stage: "게재", title: String(title).slice(0, 80), matchCount: matches.length });
  } else {
    await logIngest({ stage: "제외", reason: "같은 이야기 중복", title: String(title).slice(0, 80) });
  }
  return Response.json(result);
}
