// app/themes/us/page.js
//
// [2026-12-31 신설] 미국 관련주 모음 — 미국 테마 전용 페이지들의 목차(분야별). 검색 로봇이 여기서 각 페이지로 이어집니다.
import Link from "next/link";
import Header from "../../../components/Header";
import { allUsThemePages } from "../../../lib/usThemePages";
import { usThemePath } from "../../../lib/slugify";

const themes = allUsThemePages();
const STOCKS = new Set(themes.filter((t) => !t.etf).flatMap((t) => t.stocks.map((s) => s.t))).size.toLocaleString("ko-KR");
const TITLE = `미국 관련주 모음 — 나스닥·뉴욕증시 ${themes.length}개 테마 ${STOCKS}종목 | 뉴스매매`;
const DESCRIPTION = `AI 반도체, 양자컴퓨터, 소형원전, 우주항공, 비만치료제 등 미국 주식 ${themes.length}개 테마의 관련주를 티커와 함께 정리했습니다. 종목마다 어떤 회사인지, 이어지는 한국 관련주는 무엇인지 함께 볼 수 있습니다.`;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/themes/us" },
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website" },
};

export default function UsThemesIndex() {
  const groups = new Map();
  for (const t of themes) groups.set(t.group, [...(groups.get(t.group) || []), t]);
  return (
    <div>
      <Header />
      <main className="stock-page">
        <nav className="stock-crumb" aria-label="위치">
          <Link href="/">홈</Link> › <Link href="/themes">관련주·테마주 모음</Link> › <span>미국 관련주</span>
        </nav>
        <header className="stock-head">
          <div>
            <h1>
              미국 관련주 모음<span className="sc-mkt">{themes.length}개 테마</span>
            </h1>
          </div>
        </header>
        {[...groups].map(([g, list]) => (
          <section key={g} className="panel stock-section">
            <h2 className="stock-h2">{g}</h2>
            <div className="chip-row" style={{ marginBottom: 0 }}>
              {list.map((t) => (
                <Link key={t.theme} prefetch={false} className="chip" href={usThemePath(t.theme)}>
                  <span className="dot theme" />
                  {t.theme}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
