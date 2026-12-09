// app/briefing/page.js
//
// [2026-10-29 신설] 장전 브리핑 — 가장 최근 브리핑을 크게 + 지난 브리핑 목록.
// 매일 아침 07:40(월~토) lib/premarket.js가 만들어 저장한 것을 보여 줍니다(이 페이지는 AI를 부르지 않음).

import Link from "next/link";
import Header from "../../components/Header";
import AdSlot from "../../components/AdSlot";
import BriefingView from "../../components/BriefingView";
import { getRedis } from "../../lib/redis";
import { getPremarket, getPremarketDates } from "../../lib/premarket";
import { koreanDate } from "../../lib/marketDay";
import { SHOW_PRICES } from "../../lib/priceMode"; // [2026-12-07] 시세 끄기
// [2026-12-09] 시세를 끈 동안에는 "직접 쓴 브리핑"(lib/briefs.js)을 보여 줌 — 재성님: "ㅇㅇ 브리핑이라고 만들고"
import { BriefIndex } from "../../components/ManualBrief";
import { sortedBriefs, KIND_LABEL, briefDateText } from "../../lib/briefs";

export const dynamic = "force-dynamic";

const PRICE_META = {
  title: "장전 브리핑 — 매일 아침 미국장·밤사이 뉴스·오늘 주목 테마 | 뉴스매매",
  description:
    "매 거래일 아침 7시 40분, 밤사이 나스닥·미국 주요 종목·환율과 전 거래일 장 마감 이후 속보를 종합해 오늘 한국장 분위기, 주목 테마와 종목, 조심할 점을 정리합니다.",
  alternates: { canonical: "/briefing" },
};

export function generateMetadata() {
  if (SHOW_PRICES) return PRICE_META;
  const latest = sortedBriefs()[0];
  return {
    title: latest
      ? `${briefDateText(latest.date)} ${KIND_LABEL[latest.kind]} — ${latest.title} | 뉴스매매`
      : "브리핑 — 오늘 증시 장전·장마감 정리 | 뉴스매매",
    description: latest
      ? `${latest.lead} ${latest.points.join(" · ")}`.slice(0, 160)
      : "오늘 코스피·코스닥이 왜 올랐고 왜 내렸는지, 내일은 무엇을 봐야 하는지 기사를 모아 정리합니다.",
    alternates: { canonical: "/briefing" },
    openGraph: { title: latest ? latest.title : "뉴스매매 브리핑", description: latest?.lead || "", type: "website", siteName: "뉴스매매", locale: "ko_KR" },
  };
}

export default async function BriefingIndexPage() {
  // [2026-12-09] 시세를 끈 동안(lib/priceMode.js)에는 예전 자동 브리핑 대신 "직접 쓴 브리핑"(lib/briefs.js)을 보여 줍니다.
  //   (12/7~12/8에는 홈으로 보냈습니다.) SHOW_PRICES를 true로 되돌리면 아래 예전 화면이 그대로 다시 열립니다.
  if (!SHOW_PRICES) {
    return (
      <div>
        <Header />
        <BriefIndex />
      </div>
    );
  }
  const redis = getRedis();
  let dates = [];
  try {
    dates = await getPremarketDates(redis, 60);
  } catch {
    dates = [];
  }
  const latest = dates[0] ? await getPremarket(redis, dates[0]).catch(() => null) : null;

  return (
    <div>
      <Header />
      <main className="stock-page market-page mk2 pmk">
        {/* [2026-11-15 추가] 내일 장 미리 보기(app/overnight)로 가는 띠 */}
        <Link className="pm-overnight-link" href="/overnight">
          <span>밤사이 미국 증시와 삼성전자·SK하이닉스 해외 시세, 지금 어떻게 움직이고 있을까요?</span>
          <b>내일 장 미리 보기 →</b>
        </Link>
        {latest ? (
          <BriefingView b={latest} latest />
        ) : (
          <section className="mk2-hero">
            <div className="mk2-kicker">
              <span>장전 브리핑</span>
            </div>
            <h1 className="mk2-headline">매일 아침 7시 40분, 오늘 장을 미리 봅니다</h1>
            <p className="mk2-sub">첫 브리핑이 곧 올라옵니다. 밤사이 미국장, 전 거래일 장 마감 이후 속보, 오늘 주목할 테마·종목을 한 장으로 정리해 드려요.</p>
          </section>
        )}

        <AdSlot />

        {dates.length > 1 && (
          <section className="panel stock-section">
            <h2 className="stock-h2">지난 브리핑</h2>
            <ul className="mk-dates">
              {dates.slice(1).map((d) => (
                <li key={d}>
                  <Link href={`/briefing/${d}`}>{koreanDate(d)}</Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
