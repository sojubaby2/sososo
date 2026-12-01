// app/sheet/page.js — "몰래보기(회사) 모드"
//
// [2026-12-01 새로 만듦] 재성님: "몰래보기(회사) 모드로 PC 화면 컨셉 하나 더 — 엑셀 켜놓은 것처럼"
//   → 표 계산 프로그램 창처럼 보이는 화면. 속보가 표의 한 줄 한 줄로 들어옵니다.
//     · 켜는 법: PC 위쪽 머리띠의 표 모양 단추(components/Header.js) 또는 주소 /sheet
//     · 시트 탭: 접수현황(속보) · 분류별 집계(테마) · 오전 보고(장전 브리핑) · 마감 보고(장 마감 브리핑) · 관심 품목(관심종목)
//     · Esc: 빈 시트로 바꾸기(다시 누르면 돌아옴) / 창 오른쪽 위 ✕: 원래 사이트로
//   특정 회사 프로그램의 로고·이름은 쓰지 않고, 흔한 표 계산 화면 모양으로만 그렸습니다.
//   검색에는 안 잡히게(noindex) 해 두었습니다 — 탭 제목이 "주간업무…"라서 검색 결과에 나오면 이상하므로.
//
// 이 파일(서버)은 탭 두 개(오전 보고·마감 보고)에 쓸 글만 미리 읽어 옵니다. 속보는 화면(SheetClient)이 직접 받습니다.

import SheetClient from "./SheetClient";
import { getRedis } from "../../lib/redis";
import { getPremarket, getPremarketDates } from "../../lib/premarket";
import { getMarketDates, getMarketDay } from "../../lib/marketDay";
import { getMarketFlow } from "../../lib/investorFlow";
import { marketHeadline, marketPoints } from "../../lib/marketReport";
import { memo } from "../../lib/memoCache";

export const dynamic = "force-dynamic";

// 브라우저 탭에 보이는 작은 그림 — 초록 바탕에 흰 칸 네 개(직접 그린 것)
const SHEET_ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#1E6B45"/><g fill="#fff"><rect x="7" y="8" width="8" height="7"/><rect x="17" y="8" width="8" height="7"/><rect x="7" y="17" width="8" height="7"/><rect x="17" y="17" width="8" height="7"/></g></svg>'
  );

function kstMonth() {
  return new Date(Date.now() + 9 * 3600 * 1000).getUTCMonth() + 1;
}

export function generateMetadata() {
  return {
    title: { absolute: `주간업무_접수현황_${kstMonth()}월.xlsx` },
    description: "주간 업무 접수 현황",
    robots: { index: false, follow: false },
    icons: { icon: SHEET_ICON, shortcut: SHEET_ICON, apple: SHEET_ICON },
    alternates: { canonical: "/sheet" },
  };
}

const text = (v) => (typeof v === "string" ? v : v && typeof v === "object" ? String(v.t || v.text || v.reason || "") : "");

// 오전 보고(장전 브리핑)·마감 보고(장 마감 브리핑)에 쓸 글 — 5분 동안 기억
const loadReports = () =>
  memo("sheet-reports", 5 * 60 * 1000, async () => {
    const out = { morning: null, close: null };
    try {
      const redis = getRedis();
      const dates = await getPremarketDates(redis, 3);
      const p = dates[0] ? await getPremarket(redis, dates[0]) : null;
      if (p) {
        out.morning = {
          date: p.date,
          headline: text(p.headline),
          summary: (p.summary || []).map(text).filter(Boolean),
          themes: (p.themes || []).map((t) => ({ theme: text(t.theme), direction: text(t.direction), reason: text(t.reason) })).filter((t) => t.theme),
          us: (p.us || []).map((u) => ({ name: text(u.name), chg: typeof u.chg === "number" ? u.chg : null })).filter((u) => u.name),
        };
      }
    } catch {
      // 장전 브리핑을 못 읽으면 그 탭만 비워 둠
    }
    try {
      const dates = await getMarketDates();
      const iso = [...dates.slice(1)].reverse()[0];
      const day = iso ? await getMarketDay(iso) : null;
      if (day) {
        const flow = await getMarketFlow(day.date, { latest: true }).catch(() => null);
        out.close = {
          date: day.date,
          headline: marketHeadline(day, flow),
          points: marketPoints(day, flow).map((x) => ({ k: text(x.k), t: text(x.t) })),
          themesUp: (day.themesUp || []).slice(0, 6).map((t) => ({ theme: t.theme, avg: t.avg })),
          themesDown: (day.themesDown || []).slice(0, 4).map((t) => ({ theme: t.theme, avg: t.avg })),
          gainers: (day.gainers || []).slice(0, 8).map((s) => ({ name: s.name, chg: s.chg })),
        };
      }
    } catch {
      // 장 마감 자료를 못 읽으면 그 탭만 비워 둠
    }
    return out;
  });

export default async function SheetPage() {
  const reports = await loadReports().catch(() => ({ morning: null, close: null }));
  return <SheetClient reports={reports} month={kstMonth()} />;
}
