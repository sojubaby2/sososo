// app/briefing/[date]/page.js
//
// [2026-10-29 신설] 날짜별 장전 브리핑 — 예) /briefing/2026-10-30
// lib/premarket.js가 그날 아침 만들어 저장한 것을 보여 줍니다(이 페이지는 AI를 부르지 않음).

import Link from "next/link";
import { notFound } from "next/navigation";
import Header from "../../../components/Header";
import AdSlot from "../../../components/AdSlot";
import BriefingView from "../../../components/BriefingView";
import { getRedis } from "../../../lib/redis";
import { getPremarket, getPremarketDates } from "../../../lib/premarket";
import { SHOW_PRICES } from "../../../lib/priceMode"; // [2026-12-07] 시세 끄기
import { redirect } from "next/navigation";
// [2026-12-09] 시세를 끈 동안에는 "직접 쓴 브리핑"(lib/briefs.js) — 주소 예) /briefing/2026-12-09-close
import { BriefPage } from "../../../components/ManualBrief";
import { briefBySlug, KIND_LABEL, briefDateText, briefPath } from "../../../lib/briefs";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  if (!SHOW_PRICES) {
    const m = briefBySlug(params.date);
    if (!m) return {};
    const description = `${m.lead} ${m.points.join(" · ")}`.slice(0, 160);
    return {
      title: `${briefDateText(m.date)} ${KIND_LABEL[m.kind]} — ${m.title} | 뉴스매매`,
      description,
      alternates: { canonical: briefPath(m) },
      openGraph: { title: m.title, description, type: "article", publishedTime: m.date, siteName: "뉴스매매", locale: "ko_KR" },
    };
  }
  const b = await getPremarket(getRedis(), params.date).catch(() => null);
  if (!b) return {};
  const md = `${Number(b.date.slice(5, 7))}월 ${Number(b.date.slice(8, 10))}일`;
  const description = `${md} 장전 브리핑 — ${b.headline}. ${(b.summary || []).join(" ")}`.slice(0, 160);
  return {
    title: `${md} 장전 브리핑 — ${b.headline} | 뉴스매매`,
    description,
    alternates: { canonical: `/briefing/${b.date}` },
    openGraph: { title: `${md} 장전 브리핑`, description, type: "article" },
  };
}

export default async function BriefingDayPage({ params }) {
  // [2026-12-09] 시세를 끈 동안에는 "직접 쓴 브리핑" 한 편을 보여 줌. 없는 주소(예전 날짜 주소 포함)는 브리핑 목록으로.
  if (!SHOW_PRICES) {
    const m = briefBySlug(params.date);
    if (!m) redirect("/briefing");
    return (
      <div>
        <Header />
        <BriefPage brief={m} />
      </div>
    );
  }
  const redis = getRedis();
  const b = await getPremarket(redis, params.date).catch(() => null);
  if (!b) notFound();
  const dates = await getPremarketDates(redis, 400).catch(() => []);
  const i = dates.indexOf(b.date);
  const newer = i > 0 ? dates[i - 1] : null;
  const older = i >= 0 && i < dates.length - 1 ? dates[i + 1] : null;

  return (
    <div>
      <Header />
      <main className="stock-page market-page mk2 pmk">
        <nav className="stock-crumb" aria-label="위치">
          <Link href="/">홈</Link> › <Link href="/briefing">장전 브리핑</Link> › <span>{b.date}</span>
        </nav>
        <BriefingView b={b} />
        <AdSlot />
        <nav className="mk-pager" aria-label="다른 날짜">
          {older ? <Link href={`/briefing/${older}`}>← {older}</Link> : <span />}
          <Link href="/briefing">최신 브리핑</Link>
          {newer ? <Link href={`/briefing/${newer}`}>{newer} →</Link> : <span />}
        </nav>
      </main>
    </div>
  );
}
