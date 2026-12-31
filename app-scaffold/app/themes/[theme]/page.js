// app/themes/[theme]/page.js
//
// [2026-12-04 신설] 테마별 전용 페이지 — 예) /themes/로봇
//
// 재성님: "네이버에 '로봇 관련주', '로봇 테마주'를 검색했을 때 AI 브리핑에 뉴스매매가 나오게 하고 싶다"
//
// 왜 만들었나
//   지금까지 테마 화면은 주소가 /themes 하나뿐이라, 검색엔진이 보기엔 "로봇 관련주"에 딱 맞는 페이지가
//   없었습니다(테마 250개가 한 페이지에 섞여 있음). AI 브리핑은 질문에 딱 맞는 답이 글로 적힌 페이지를
//   가져다 쓰므로, 테마마다 "○○ 관련주는 무엇무엇입니다"가 글로 적힌 페이지를 따로 둡니다.
//
// 화면 구성(위에서부터)
//   1. 제목 "○○ 관련주·테마주"와 바로 답이 되는 요약 글(종목 수, 종목 이름, 최근 등락률)
//   2. 종목 표 — 종목(누르면 종목 페이지, 아래에 코드·시장), 1주일·1개월 등락률
//   3. 최근 이 테마로 들어온 속보
//   4. 자주 묻는 질문 3개(어떤 종목이 있나 / 대장주 / 최근 흐름)
//   5. 같은 분야의 다른 테마로 가는 링크
//
// 데이터와 비용(늘어나는 비용 없음)
//   · 종목 목록: lib/themeData.json(파일)
//   · 등락률: 이미 있는 /api/theme-momentum 결과를 그대로 씀(서버 메모리에 10분 보관 → 저장소를 새로 읽지 않음)
//   · 속보: 종목 페이지와 같은 피드(lib/recentFeed.js)를 5분 보관해서 같이 씀
//   숫자를 못 받아와도 종목 목록과 설명 글은 그대로 뜹니다.
//
// 기존 /themes 화면은 그대로입니다. 이 페이지는 검색으로 들어오거나 테마 이름 링크를 눌렀을 때만 보입니다.

import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import Header from "../../../components/Header";
import AdSlot from "../../../components/AdSlot";
import { themeMembers, allThemes } from "../../../lib/stockDirectory";
import { groupOfTheme } from "../../../lib/themeGroups";
import { themeFromSlug, slugOfTheme, themePath, themeKeyword } from "../../../lib/themeSlug";
import { getRecentFeed, kstDateTimeText } from "../../../lib/recentFeed";
import { decodeEntities } from "../../../lib/decodeEntities";
import { memo } from "../../../lib/memoCache";
import { SHOW_PRICES } from "../../../lib/priceMode"; // [2026-12-07] 시세 끄기
import { extractThemes } from "../../../lib/todayBrief";
import { usPeersOf } from "../../../lib/usPeers"; // [2026-12-30] 이어지는 미국 종목
import { themeNote } from "../../../lib/themeNotes"; // [2026-12-31] 테마 설명 + 종목마다 "왜 관련주인가"
import { usThemePath } from "../../../lib/slugify";
import { ThemeShare } from "../../../components/BriefShare"; // [2026-12-30] "사진 공유" 단추

// 화면을 요청 때마다 만듭니다(계산이 가벼움 — 파일에 있는 목록 + 메모리에 보관한 숫자).
export const dynamic = "force-dynamic";

const SITE_URL = "https://newsmeme.co.kr";
const TM_KEEP_MS = 10 * 60 * 1000;
const FEED_KEEP_MS = 5 * 60 * 1000;
const NEWS_MAX = 8;

function safeDecode(value) {
  const s = String(value || "");
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

// 테마 등락률(1주일·1개월). 실패하면 null — 화면은 숫자 없이 그대로 뜹니다.
async function getMomentum() {
  try {
    return await memo("theme-page:tm", TM_KEEP_MS, async () => {
      // cache: "no-store" — 받아 온 숫자를 따로 눌러 담아 두지 않게 함(오래된 숫자가 계속 나오는 일 방지). 10분 보관은 위 memo가 맡음.
      const res = await fetch(`${SITE_URL}/api/theme-momentum`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
      if (!res.ok) throw new Error("theme-momentum " + res.status);
      const d = await res.json();
      if (!d || d.error || !Array.isArray(d.themeChanges)) throw new Error("theme-momentum: 빈 응답");
      return d;
    });
  } catch {
    return null;
  }
}

async function getFeed() {
  try {
    return await memo("theme-page:feed", FEED_KEEP_MS, async () => {
      const items = await getRecentFeed();
      if (!items.length) throw new Error("feed: 빈 응답"); // 빈 결과를 5분씩 붙잡지 않게
      return items;
    });
  } catch {
    return [];
  }
}

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const pct = (v) => (isNum(v) ? `${v > 0 ? "+" : ""}${v.toFixed(1)}%` : "—");
const dirClass = (v) => (!isNum(v) ? "flat" : v > 0 ? "up" : v < 0 ? "down" : "flat");

function baseDayText(basDt) {
  const d = String(basDt || "");
  return /^\d{8}$/.test(d) ? `${Number(d.slice(4, 6))}월 ${Number(d.slice(6, 8))}일` : "";
}

// 주소 조각으로 테마를 찾음. 테마 이름을 그대로 넣은 주소(/themes/반도체(HBM))는 정식 주소로 보냄.
function resolveTheme(param) {
  const decoded = safeDecode(param).normalize("NFC");
  const theme = themeFromSlug(decoded);
  if (theme) return { theme, redirectTo: null };
  const viaName = themeFromSlug(slugOfTheme(decoded));
  if (viaName) return { theme: viaName, redirectTo: themePath(viaName) };
  return { theme: null, redirectTo: null };
}

function buildView(theme, tm) {
  const kw = themeKeyword(theme);
  const members = themeMembers(theme);
  const w = tm?.stockChanges1W || {};
  const m = tm?.stockChanges1M || {};
  const rows = members.map((s, i) => ({ ...s, order: i, w: isNum(w[s.code]) ? w[s.code] : null, m: isNum(m[s.code]) ? m[s.code] : null }));
  const hasNumbers = rows.some((r) => r.w !== null || r.m !== null);
  // 숫자가 있으면 1주일 등락률 높은 순, 없으면 자료에 적힌 순서 그대로
  const table = hasNumbers
    ? [...rows].sort((a, b) => (b.w ?? -Infinity) - (a.w ?? -Infinity) || a.order - b.order)
    : rows;

  const tc = (tm?.themeChanges || []).find((t) => t.theme === theme) || null;
  const rankOf = (field) => {
    if (!tc || !isNum(tc[field])) return null;
    const list = (tm.themeChanges || []).filter((t) => isNum(t[field])).sort((a, b) => b[field] - a[field]);
    const idx = list.findIndex((t) => t.theme === theme);
    return idx < 0 ? null : { rank: idx + 1, total: list.length };
  };
  const top = (key, n) => rows.filter((r) => r[key] !== null).sort((a, b) => b[key] - a[key]).slice(0, n);

  const kospi = members.filter((s) => s.market === "코스피").length;
  const kosdaq = members.filter((s) => s.market === "코스닥").length;

  return {
    kw,
    members,
    table,
    hasNumbers,
    avgW: tc && isNum(tc.change1W) ? tc.change1W : null,
    avgM: tc && isNum(tc.change1M) ? tc.change1M : null,
    rankW: rankOf("change1W"),
    topW: top("w", 3),
    topM: top("m", 3),
    kospi,
    kosdaq,
    baseDay: baseDayText(tm?.recentBasDt),
  };
}

// 요약 글에 넣는 종목 이름 — 자료에 적힌 순서(앞쪽이 그 테마에서 먼저 꼽히는 종목)
function leadNames(members, n) {
  return members.slice(0, n).map((s) => s.name).join(", ");
}

const namesWithPct = (list, key) => list.map((r) => `${r.name}(${pct(r[key])})`).join(", ");

export async function generateMetadata({ params }) {
  const { theme } = resolveTheme(params.theme);
  if (!theme) return {};
  const kw = themeKeyword(theme);
  const members = themeMembers(theme);
  const n = members.length;
  const title = SHOW_PRICES
    ? `${kw} 관련주·테마주 ${n}종목 정리 — 대장주·등락률·속보 | 뉴스매매`
    : `${kw} 관련주·테마주 ${n}종목 정리 — 관련 이유와 최근 속보 | 뉴스매매`;
  const description = `${kw} 관련주는 ${leadNames(members, 5)}${n > 5 ? " 등" : ""} ${n}개 종목입니다. ${kw} 테마주의 ${
    SHOW_PRICES ? "종목별 1주일·1개월 등락률과 최근 관련 속보" : "종목마다 관련주인 이유와 최근 속보"
  }를 한 화면에 정리했습니다.`;
  return {
    title,
    description,
    keywords: [`${kw} 관련주`, `${kw} 테마주`, `${kw} 대장주`, `${kw} 주식`, `${kw} 수혜주`],
    alternates: { canonical: themePath(theme) },
    openGraph: { title: `${kw} 관련주·테마주 ${n}종목 정리`, description, type: "website" },
  };
}

export default async function ThemeDetailPage({ params }) {
  const { theme, redirectTo } = resolveTheme(params.theme);
  if (!theme) notFound();
  if (redirectTo) permanentRedirect(encodeURI(redirectTo)); // 한글 주소는 %로 바꿔서 보내야 오류가 안 남

  // [2026-12-07] 시세를 끈 동안(lib/priceMode.js)에는 등락률을 받지 않습니다 — 종목 목록과 속보만으로 페이지를 만듭니다.
  const [tm, feed] = await Promise.all([SHOW_PRICES ? getMomentum() : null, getFeed()]);
  const v = buildView(theme, tm);
  const { kw, members, table } = v;
  const n = members.length;
  const us = usPeersOf(theme);
  const note = themeNote(theme);
  const usNames = [...new Map(us.flatMap((t) => t.stocks).map((x) => [x.t, x.n])).values()];

  // [2026-12-04 고침] 속보 한 건의 테마는 항목 바깥(it.themes)이 아니라 첫 번째 종목에 붙어 저장됩니다.
  //   홈 화면과 같은 함수(extractThemes)로 읽어야 속보가 잡힙니다 — 처음엔 it.themes를 봐서 이 칸이 항상 비어 있었음.
  const news = feed.filter((it) => extractThemes(it).includes(theme)).slice(0, NEWS_MAX);

  const group = groupOfTheme(theme);
  // [2026-12-09] 같이 보면 좋은 테마: 이 테마 종목과 2개 이상 겹치는 다른 테마(겹치는 수 많은 순, 최대 8개)
  const myCodes = new Set(members.map((m) => m.code));
  const related = allThemes()
    .filter((t) => t !== theme)
    .map((t) => {
      const hit = themeMembers(t).filter((m) => myCodes.has(m.code));
      return { theme: t, n: hit.length, names: hit.map((m) => m.name) };
    })
    .filter((r) => r.n >= 2)
    .sort((a, b) => b.n - a.n || a.theme.localeCompare(b.theme, "ko"))
    .slice(0, 8);
  const siblings = allThemes()
    .filter((t) => t !== theme && groupOfTheme(t) === group)
    .sort((a, b) => Number(b.includes(kw)) - Number(a.includes(kw)))
    .slice(0, 24);

  // ── 글로 된 답(화면에도 보이고, 검색엔진용 구조화 자료에도 같은 글을 넣음) ──
  const allNames = members.map((s) => s.name).join(", ");
  const marketText = [v.kospi ? `코스피 ${v.kospi}개` : "", v.kosdaq ? `코스닥 ${v.kosdaq}개` : ""].filter(Boolean).join(", ");
  const answerList = `${kw} 관련주는 ${allNames} 등 ${n}개 종목입니다${marketText ? `(${marketText})` : ""}.`;
  const answerLeader =
    `대장주는 정해진 기준이 있는 말이 아니라, 테마가 움직일 때 가장 먼저 가장 크게 오르는 종목을 가리킵니다.` +
    (v.topM.length
      ? ` ${v.baseDay ? `${v.baseDay} 종가 기준 ` : ""}최근 1개월 동안 ${kw} 테마에서 가장 많이 오른 종목은 ${namesWithPct(v.topM, "m")}입니다.`
      : ` ${kw} 테마에는 ${leadNames(members, 3)} 등이 속해 있고, 어느 종목이 대장주인지는 그때그때 주가 움직임으로 확인해야 합니다.`) +
    ` 대장주는 재료와 시기에 따라 바뀝니다.`;
  const answerTrend =
    v.avgW !== null || v.avgM !== null
      ? `${v.baseDay ? `${v.baseDay} 종가 기준으로 ` : ""}${kw} 테마주는 ` +
        [v.avgW !== null ? `최근 1주일 평균 ${pct(v.avgW)}` : "", v.avgM !== null ? `최근 1개월 평균 ${pct(v.avgM)}` : ""].filter(Boolean).join(", ") +
        ` 움직였습니다.` +
        (v.rankW ? ` 1주일 등락률은 전체 ${v.rankW.total}개 테마 중 ${v.rankW.rank}위입니다.` : "") +
        (v.topW.length ? ` 1주일 동안 가장 많이 오른 종목은 ${namesWithPct(v.topW, "w")}입니다.` : "")
      : `지금은 등락률 자료를 불러오지 못했습니다. 잠시 뒤 다시 열면 1주일·1개월 등락률이 함께 보입니다.`;
  // [2026-12-07] 시세를 끈 동안에는 "얼마나 움직였나" 대신 "최근 어떤 속보가 있었나"를 답합니다.
  const answerNews = news.length
    ? `최근 ${kw} 테마로 들어온 속보는 ${news.length}건입니다. 가장 최근 속보는 "${decodeEntities(news[0].title)}"입니다. 종목별 현재가와 등락률은 증권사 앱이나 네이버 증권에서 확인할 수 있습니다.`
    : `최근 ${kw} 테마로 들어온 속보는 없습니다. 새 속보가 들어오면 이 페이지와 홈의 실시간 속보에 함께 표시됩니다.`;

  const why = members.filter((s) => note.r[s.code]).slice(0, 4).map((s) => `${s.name}(${note.r[s.code]})`).join(", ");
  const faq = [
    ...(note.d ? [{ q: `${kw} 테마는 무엇인가요?`, a: note.d + (note.k ? ` 주로 ${note.k} 소식에 움직입니다.` : "") }] : []),
    { q: `${kw} 관련주에는 어떤 종목이 있나요?`, a: answerList },
    ...(why ? [{ q: `왜 ${kw} 관련주로 묶이나요?`, a: `회사마다 이어지는 이유가 다릅니다. 예를 들어 ${why} 등입니다.` }] : []),
    { q: `${kw} 대장주는 어떤 종목인가요?`, a: answerLeader },
    SHOW_PRICES
      ? { q: `${kw} 테마주는 최근 얼마나 움직였나요?`, a: answerTrend }
      : { q: `${kw} 테마에 최근 어떤 뉴스가 있었나요?`, a: answerNews },
    ...(usNames.length
      ? [{ q: `${kw} 관련 미국 주식은 무엇이 있나요?`, a: `${kw} 테마와 사업이 이어지는 미국 종목으로는 ${usNames.slice(0, 12).join(", ")}${usNames.length > 12 ? " 등" : ""}이 있습니다. 미국에서 이 종목들에 뉴스가 나오면 다음 날 한국 ${kw} 관련주에도 관심이 옮겨 오는 경우가 있습니다.` }]
      : []),
  ];

  const pageUrl = `${SITE_URL}${themePath(theme)}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "뉴스매매", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "관련주·테마주 모음", item: `${SITE_URL}/themes` },
        { "@type": "ListItem", position: 3, name: `${kw} 관련주`, item: pageUrl },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `${kw} 관련주·테마주`,
      numberOfItems: n,
      itemListElement: members.map((s, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: s.name,
        url: `${SITE_URL}/stock/${s.code}`,
      })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];

  const numCell = { textAlign: "right", whiteSpace: "nowrap", fontWeight: 600 };
  const numHead = { textAlign: "right" };

  return (
    <div>
      <Header />
      <main className="stock-page">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

        <nav className="stock-crumb" aria-label="위치">
          <Link href="/">홈</Link> › <Link href="/themes">관련주·테마주 모음</Link> › <span>{theme}</span>
        </nav>

        <header className="stock-head">
          <div>
            <h1>
              {kw} 관련주·테마주
              <span className="sc-mkt">{n}종목</span>
            </h1>
          </div>
          <ThemeShare data={{ title: `${kw} 관련주`, kr: members.map((x) => ({ name: x.name, code: x.code, market: x.market })), us }} />
        </header>

        <section className="panel stock-section">
          <p className="stock-text">
            <strong>{kw} 관련주</strong>는 {leadNames(members, 6)}
            {n > 6 ? " 등" : ""} <strong>{n}개 종목</strong>입니다{marketText ? ` (${marketText})` : ""}.
          </p>
          {note.d && <p className="stock-text">{note.d}</p>}
          {note.k && (
            <p className="stock-text" style={{ marginBottom: 0 }}>
              <strong>이런 뉴스에 움직여요</strong> · {note.k}
            </p>
          )}
          {(v.avgW !== null || v.avgM !== null) && (
            <p className="stock-text">
              {v.baseDay ? `${v.baseDay} 종가 기준 ` : ""}
              {kw} 테마주는{" "}
              {v.avgW !== null && (
                <>
                  최근 1주일 평균 <b className={dirClass(v.avgW)}>{pct(v.avgW)}</b>
                </>
              )}
              {v.avgW !== null && v.avgM !== null && ", "}
              {v.avgM !== null && (
                <>
                  최근 1개월 평균 <b className={dirClass(v.avgM)}>{pct(v.avgM)}</b>
                </>
              )}{" "}
              움직였습니다.
              {v.rankW && ` 1주일 등락률은 전체 ${v.rankW.total}개 테마 중 ${v.rankW.rank}위입니다.`}
            </p>
          )}
          {v.topW.length > 0 && (
            <p className="stock-text muted" style={{ marginBottom: 0 }}>
              1주일 동안 가장 많이 오른 종목: {namesWithPct(v.topW, "w")}
            </p>
          )}
        </section>

        <section className="panel stock-section">
          <h2 className="stock-h2">
            {kw} 관련주 전체 목록과 이유
          </h2>
          <div style={{ overflowX: "auto" }}>
            <table className="stock-table theme-why">
              <thead>
                <tr>
                  <th>종목</th>
                  <th>관련주인 이유</th>
                  {SHOW_PRICES && <th style={numHead}>1주일</th>}
                  {SHOW_PRICES && <th style={numHead}>1개월</th>}
                </tr>
              </thead>
              <tbody>
                {table.map((s) => (
                  <tr key={s.code}>
                    {/* 휴대폰에서 1개월 칸이 화면 밖으로 밀리지 않게, 코드·시장은 종목 이름 아래 작은 글씨로 넣음(칸 3개) */}
                    <td>
                      <Link prefetch={false} href={`/stock/${s.code}`} style={{ color: "var(--ink)", fontWeight: 600, textDecoration: "none" }}>
                        {s.name}
                      </Link>
                      <div style={{ color: "var(--ink-soft)", fontSize: 12, marginTop: 2 }}>
                        <span className="mono">{s.code}</span> · {s.market}
                      </div>
                    </td>
                    <td>{note.r[s.code] || "—"}</td>
                    {SHOW_PRICES && <td className={`mono ${dirClass(s.w)}`} style={numCell}>{pct(s.w)}</td>}
                    {SHOW_PRICES && <td className={`mono ${dirClass(s.m)}`} style={numCell}>{pct(s.m)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="stock-text muted" style={{ fontSize: 13, margin: "10px 0 0" }}>
            {v.hasNumbers
              ? `등락률은 ${v.baseDay ? `${v.baseDay} 종가까지의 ` : ""}1주일·1개월 누적 수치이며, 1주일 등락률이 높은 순서로 정렬했습니다. `
              : ""}
            {SHOW_PRICES ? "종목 이름을 누르면 차트와 그 종목의 최근 속보를 볼 수 있습니다." : "종목 이름을 누르면 그 종목의 최근 속보와 공시를 볼 수 있습니다."}
          </p>
        </section>

        {/* [2026-12-30] 이어지는 미국 종목 — 재성님: "우리 저번에 관련주에 미국꺼도 정리하지 않았었나?" 시세 없이 이름·티커만 */}
        {us.length > 0 && (
          <section className="panel stock-section">
            <h2 className="stock-h2">{kw} 관련 미국 종목</h2>
            {us.map((t) => (
              <div key={t.theme} className="us-group">
                <h3>
                  <Link href={usThemePath(t.theme)} prefetch={false}>
                    {t.theme}
                  </Link>
                </h3>
                <ul>
                  {t.stocks.map((x) => (
                    <li key={x.t}>
                      {x.n} <span className="mono">{x.t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <AdSlot />

        <section className="panel stock-section">
          <h2 className="stock-h2">최근 {kw} 관련 속보</h2>
          {news.length === 0 ? (
            <p className="stock-text muted" style={{ marginBottom: 0 }}>
              최근 이 테마로 들어온 속보가 없습니다. 새 속보는 <Link href="/">홈 실시간 속보</Link>에 먼저 뜹니다.
            </p>
          ) : (
            <ul className="stock-news">
              {news.map((it) => {
                const names = (it.matches || []).map((x) => x.name).filter(Boolean).slice(0, 5);
                return (
                  <li key={it.id}>
                    <a href={it.link} target="_blank" rel="noopener noreferrer" className="stock-news-title">
                      {decodeEntities(it.title)}
                    </a>
                    <div className="stock-news-meta">
                      <span className="mono">{kstDateTimeText(it.pubDate)}</span>
                      {names.length > 0 && <span>관련 종목: {names.join(", ")}</span>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel stock-section">
          <h2 className="stock-h2">자주 묻는 질문</h2>
          {faq.map((f, i) => (
            <div key={f.q} style={{ marginBottom: i === faq.length - 1 ? 0 : 16 }}>
              <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: "0 0 6px" }}>{f.q}</h3>
              <p className="stock-text" style={{ marginBottom: 0 }}>{f.a}</p>
            </div>
          ))}
        </section>

        {/* [2026-12-09 추가] 같이 보면 좋은 테마 — 재성님: "6G랑 광통신도 연결되지 않나?"
            같은 종목이 2개 이상 겹치는 테마를 겹치는 수가 많은 순으로 자동으로 뽑습니다(분야가 달라도 나옴).
            예) 6G → 통신장비, 광통신, 스타링크(저궤도 위성) */}
        {related.length > 0 && (
          <section className="panel stock-section">
            <h2 className="stock-h2">{kw} 테마와 같이 보면 좋은 테마</h2>
            <p className="stock-text muted" style={{ marginTop: -4, marginBottom: 10, fontSize: 13 }}>
              같은 종목이 여러 개 겹치는 테마입니다. 한쪽에 뉴스가 나오면 함께 움직이는 경우가 많습니다.
            </p>
            <div className="chip-row" style={{ marginBottom: 0 }}>
              {related.map((r) => (
                <Link key={r.theme} prefetch={false} className="chip" href={themePath(r.theme)} title={`겹치는 종목: ${r.names.join(", ")}`}>
                  <span className="dot theme" />
                  {r.theme}
                  <span className="mono" style={{ marginLeft: 6, opacity: 0.6, fontSize: 12 }}>겹침 {r.n}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {siblings.length > 0 && (
          <section className="panel stock-section">
            <h2 className="stock-h2">{group} 분야의 다른 테마</h2>
            <div className="chip-row" style={{ marginBottom: 0 }}>
              {siblings.map((t) => (
                <Link key={t} prefetch={false} className="chip" href={themePath(t)}>
                  <span className="dot theme" />
                  {t}
                </Link>
              ))}
            </div>
          </section>
        )}

        <p className="stock-disclaimer">
          어떤 종목이 테마에 들어 있다는 것은 그 재료와 사업적으로 연결될 여지가 있다는 뜻이며, 실적에 반영된다는 보장이 아닙니다.
          이 페이지는 테마 구성{SHOW_PRICES ? "과 과거 등락률" : "과 관련 속보"}을 정리한 참고 자료이고 특정 종목의 매수·매도를 권하지 않습니다.{" "}
          <Link href={`/themes?theme=${encodeURIComponent(theme)}`}>전체 테마 화면에서 보기</Link>
        </p>
      </main>
    </div>
  );
}
