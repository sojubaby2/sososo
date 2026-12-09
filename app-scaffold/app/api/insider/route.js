// app/api/insider/route.js
//
// [2026-12-07 신설] 내부자 매매(임원·주요주주 주식 변동) 자료 창구 — lib/insider.js
//   /api/insider            → 저장해 둔 자료를 바로(방문자·홈 화면 칸이 씀)
//   /api/insider?refresh=1  → DART에서 새로 받기(매시 15분 예약 실행이 부름 — custom-worker.js)
//   /api/insider?probe=1    → 점검용: 삼성전자 한 곳의 원자료 앞 3줄(자료 모양 확인)
//   전부 금융감독원 DART 공개 자료입니다(주가 자료 아님).

import { getInsiderData, publicView, lastSkipReason } from "../../../lib/insider";
import { dartGet } from "../../../lib/disclosures";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  const sp = new URL(request.url).searchParams;
  if (sp.get("probe")) {
    const j = await dartGet("elestock.json", { corp_code: "00126380" }, 0);
    return Response.json(
      { where: process.env.VERCEL ? "vercel" : "cloudflare", status: j?.status || null, message: j?.message || null, count: j?.list?.length || 0, sample: (j?.list || []).slice(0, 3) },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const refresh = sp.get("refresh") === "1";
  const data = await getInsiderData({ refresh });
  if (!data) {
    return Response.json({ rows: [], error: "아직 받아 둔 자료가 없습니다." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  // full=1: 저장용 표시(done)까지 통째로 — Cloudflare가 Vercel에서 넘겨받을 때만 씀
  if (sp.get("full") === "1") return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  if (refresh) return Response.json({ ok: true, rows: data.rows.length, left: data.left ?? null, savedAt: data.savedAt, updatedAt: data.updatedAt, via: data.via || null, skipped: lastSkipReason() || null }, { headers: { "Cache-Control": "no-store" } });
  return Response.json(publicView(data, 300), { headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
}
