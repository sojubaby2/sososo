// app/themes/us/[slug]/page.js
//
// [2026-12-31 신설] 미국 테마별 전용 페이지 — 예) /themes/us/양자컴퓨터-순수
//   재성님: "252개 그냥 한번에 해 미국주식까지 걍 다 해버려" → 테마 설명 + 종목마다 어떤 회사인지 + 이어지는 한국 관련주.
//   자료는 전부 파일(lib/usThemeData.json, lib/usThemeNotes.json)이라 비용이 늘지 않습니다. 시세는 보여 주지 않습니다.
import Link from "next/link";
import { permanentRedirect, redirect } from "next/navigation";
import Header from "../../../../components/Header";
import AdSlot from "../../../../components/AdSlot";
import { ThemeShare } from "../../../../components/BriefShare";
import { themeMembers } from "../../../../lib/stockDirectory";
import { themePath, themeKeyword } from "../../../../lib/themeSlug";
import { usThemeFromSlug, allUsThemePages } from "../../../../lib/usThemePages";
import { slugify, usThemePath } from "../../../../lib/slugify";
import { usThemeNote } from "../../../../lib/themeNotes";
import { getRecentFeed, kstDateTimeText } from "../../../../lib/recentFeed";
import { decodeEntities } from "../../../../lib/decodeEntities";
import { memo } from "../../../../lib/memoCache";

export const dynamic = "force-dynamic"; // 최근 속보가 들어가서 요청 때 만듭니다(속보는 5분 보관)
const SITE_URL = "https://newsmeme.co.kr";

function find(param) {
  let s = String(param || "");
  try {
    s = decodeURIComponent(s);
  } catch {}
  return { t: usThemeFromSlug(s) || usThemeFromSlug(slugify(s)), slug: s.normalize("NFC") };
}
async function getFeed() {
  try {
    return await memo("theme-page:feed", 5 * 60 * 1000, async () => {
      const items = await getRecentFeed();
      if (!items.length) throw new Error("feed: 빈 응답");
      return items;
    });
  } catch {
    return [];
  }
}
// "양자컴퓨터(순수)" → "양자컴퓨터(순수) 관련주", ETF·기업 묶음은 이름 그대로
const label = (t) => (t.etf || /기업\(|새내기주|ETF|밈 주식|배당주|ADR/.test(t.theme) ? t.theme : `${t.theme} 관련주`);

export async function generateMetadata({ params }) {
  const { t } = find(params.slug);
  if (!t) return {};
  const unit = t.etf ? "상품" : "종목";
  const title = `미국 ${label(t)} ${t.stocks.length}${unit} — 티커와 ${t.etf ? "설명" : "관련 이유"} | 뉴스매매`;
  const lead = t.stocks.slice(0, 4).map((s) => (s.n === s.t ? s.t : `${s.n}(${s.t})`)).join(", ");
  const description = `${t.desc}. ${lead}${t.stocks.length > 4 ? " 등" : ""} ${t.stocks.length}개 ${unit}을 티커와 함께 정리했습니다.${t.kr.length ? " 이어지는 한국 관련주도 함께 볼 수 있습니다." : ""}`;
  return {
    title,
    description,
    alternates: { canonical: usThemePath(t.theme) },
    openGraph: { title: `미국 ${label(t)} ${t.stocks.length}${unit}`, description, type: "website" },
  };
}

export default async function UsThemePage({ params }) {
  const { t, slug } = find(params.slug);
  if (!t) redirect("/themes?m=us"); // 이름이 바뀐 옛 테마 → 미국 테마 화면
  if (slug !== slugify(t.theme)) permanentRedirect(encodeURI(usThemePath(t.theme)));

  const note = usThemeNote(t.theme);
  const name = label(t);
  const unit = t.etf ? "상품" : "종목";
  const syms = new Set(t.stocks.map((s) => s.t));
  const news = t.etf ? [] : (await getFeed()).filter((it) => it.region && (it.usMatches || []).some((m) => syms.has(m.t))).slice(0, 6);
  const siblings = allUsThemePages().filter((x) => x.group === t.group && x.theme !== t.theme);
  const krs = t.kr.map((k) => ({ theme: k, members: themeMembers(k) })).filter((k) => k.members.length);

  const faq = [
    { q: `미국 ${name}에는 어떤 ${unit}이 있나요?`, a: `${t.stocks.map((s) => (s.n === s.t ? s.t : `${s.n}(${s.t})`)).join(", ")} 등 ${t.stocks.length}개입니다.` },
    ...(krs.length
      ? [{ q: `이어지는 한국 관련주는 무엇인가요?`, a: krs.map((k) => `${themeKeyword(k.theme)} 테마의 ${k.members.slice(0, 4).map((m) => m.name).join(", ")}`).join(" / ") + " 등이 있습니다. 미국에서 뉴스가 나오면 다음 날 한국 관련주에도 관심이 옮겨 오는 경우가 있습니다." }]
      : []),
  ];
  const url = `${SITE_URL}${encodeURI(usThemePath(t.theme))}`;
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "뉴스매매", item: SITE_URL },
        { "@type": "ListItem", position: 2, name: "미국 관련주 모음", item: `${SITE_URL}/themes/us` },
        { "@type": "ListItem", position: 3, name, item: url },
      ],
    },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) },
  ];

  return (
    <div>
      <Header />
      <main className="stock-page">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
        <nav className="stock-crumb" aria-label="위치">
          <Link href="/">홈</Link> › <Link href="/themes/us">미국 관련주 모음</Link> › <span>{t.theme}</span>
        </nav>
        <header className="stock-head">
          <div>
            <h1>
              미국 {name}
              <span className="sc-mkt">{t.stocks.length}{unit}</span>
            </h1>
          </div>
          <ThemeShare data={{ title: t.etf ? t.theme : `${t.theme} 미국 관련주`, us: [{ theme: t.theme, stocks: t.stocks }], krThemes: t.kr }} />
        </header>

        <section className="panel stock-section">
          <p className="stock-text" style={{ marginBottom: 0 }}>{note.d || t.desc}</p>
        </section>

        <section className="panel stock-section">
          <h2 className="stock-h2">{t.etf ? "상품 목록" : `${t.theme} 종목과 관련 이유`}</h2>
          <table className="stock-table theme-why">
            <thead>
              <tr>
                <th>{unit}</th>
                <th>{t.etf ? "어떤 상품인가" : "관련주인 이유"}</th>
              </tr>
            </thead>
            <tbody>
              {t.stocks.map((s) => (
                <tr key={s.t}>
                  <td>
                    <b>{s.n}</b>
                    <span className="mono">{s.t}</span>
                  </td>
                  <td>{note.r[s.t] || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {krs.length > 0 && (
          <section className="panel stock-section">
            <h2 className="stock-h2">이어지는 한국 관련주</h2>
            {krs.map((k) => (
              <div key={k.theme} className="us-group">
                <h3>
                  <Link href={themePath(k.theme)} prefetch={false}>{k.theme}</Link>
                </h3>
                <ul>
                  {k.members.slice(0, 8).map((m) => (
                    <li key={m.code}>
                      <Link href={`/stock/${m.code}`} prefetch={false} style={{ color: "inherit", textDecoration: "none" }}>{m.name}</Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}

        <AdSlot />

        {news.length > 0 && (
          <section className="panel stock-section">
            <h2 className="stock-h2">최근 관련 속보</h2>
            <ul className="stock-news">
              {news.map((it) => (
                <li key={it.id}>
                  <a href={it.link} target="_blank" rel="noopener noreferrer" className="stock-news-title">{decodeEntities(it.title)}</a>
                  <div className="stock-news-meta">
                    <span className="mono">{kstDateTimeText(it.pubDate)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="panel stock-section">
          <h2 className="stock-h2">자주 묻는 질문</h2>
          {faq.map((f, i) => (
            <div key={f.q} style={{ marginBottom: i === faq.length - 1 ? 0 : 16 }}>
              <h3 style={{ fontSize: 15.5, fontWeight: 700, margin: "0 0 6px" }}>{f.q}</h3>
              <p className="stock-text" style={{ marginBottom: 0 }}>{f.a}</p>
            </div>
          ))}
        </section>

        <section className="panel stock-section">
          <h2 className="stock-h2">{t.group} 분야의 다른 미국 테마</h2>
          <div className="chip-row" style={{ marginBottom: 0 }}>
            {siblings.map((x) => (
              <Link key={x.theme} prefetch={false} className="chip" href={usThemePath(x.theme)}>
                <span className="dot theme" />
                {x.theme}
              </Link>
            ))}
          </div>
        </section>

        <p className="stock-disclaimer">
          이 페이지는 테마 구성과 회사의 사업을 정리한 참고 자료이고 특정 종목의 매수·매도를 권하지 않습니다. 회사의 사업 내용은 시간이 지나며 바뀔 수 있습니다.{" "}
          <Link href="/themes/us">미국 테마 전체 보기</Link>
        </p>
      </main>
    </div>
  );
}
