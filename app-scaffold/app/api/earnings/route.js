// app/api/earnings/route.js
//
// [2026-11-15 신설] 실적 캘린더 자료(lib/earnings.js). 비밀값 없음 — DART 열쇠는 서버 안에서만 씀.

import { getEarningsData, probeAccounts } from "../../../lib/earnings";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// [2026-11-27] ?refresh=1 — 매시 15분 예약 실행(custom-worker.js)이 부르는 "새 자료 받기".
//   방문자가 누르는 화면은 이 표시 없이 불러서 저장해 둔 자료를 바로 받습니다(lib/earnings.js 설명 참고).
export async function GET(request) {
  const sp = new URL(request.url).searchParams;
  // [2026-11-30] 점검용: ?probe=1 — DART가 숫자 요청에 뭐라고 답하는지 보기(lib/earnings.js probeAccounts)
  if (sp.get("probe") === "1") {
    return Response.json(await probeAccounts(), { headers: { "Cache-Control": "no-store" } });
  }
  const refresh = sp.get("refresh") === "1";
  const data = await getEarningsData({ refresh });
  // [2026-11-30] ?refresh=1&full=1 — Cloudflare 쪽이 Vercel에 "새로 받아서 전체를 달라"고 부를 때 씀
  if (refresh && sp.get("full") === "1") {
    if (!data) return Response.json({ items: [] }, { status: 503, headers: { "Cache-Control": "no-store" } });
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  }
  if (refresh) {
    return Response.json({ ok: Boolean(data), items: data?.items?.length || 0, savedAt: data?.savedAt || null, accDebug: data?.accDebug || null, via: data?.via || null }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!data) {
    return Response.json({ items: [], error: "지금 DART에서 실적 공시를 받아오지 못했습니다." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(data, { headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
}
