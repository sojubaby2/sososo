// app/api/theme-trend/route.js
//
// [2026-12-07 신설] "요즘 뜨는 테마" 순위 창구 — lib/themeTrend.js
//   우리 속보 수로만 만든 순위입니다(주가 자료 아님). 홈 화면 칸과 테마별 종목정리 화면이 씁니다.

import { getThemeTrend } from "../../../lib/themeTrend";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getThemeTrend();
  if (!data) return Response.json({ risers: [], most: [], fallers: [] }, { headers: { "Cache-Control": "no-store" } });
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
}
