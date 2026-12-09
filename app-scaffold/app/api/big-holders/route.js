// app/api/big-holders/route.js
//
// [2026-12-07 신설] 큰손 지분 변동(5% 이상 주주) 자료 창구 — lib/bigHolders.js
//   /api/big-holders            → 저장해 둔 자료를 바로
//   /api/big-holders?refresh=1  → DART에서 새로 받기(매시 15분 예약 실행이 부름 — custom-worker.js)
//   /api/big-holders?probe=회사고유번호(8자리) → 점검용: 그 회사 원자료 앞 3줄
//   전부 금융감독원 DART 공개 자료입니다(주가 자료 아님).

import { getBigHolderData, lastSkipReason } from "../../../lib/bigHolders";
import { dartGet } from "../../../lib/disclosures";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  const sp = new URL(request.url).searchParams;
  const probe = sp.get("probe");
  if (probe && /^\d{8}$/.test(probe)) {
    const j = await dartGet("majorstock.json", { corp_code: probe }, 0);
    return Response.json(
      { where: process.env.VERCEL ? "vercel" : "cloudflare", status: j?.status || null, message: j?.message || null, count: j?.list?.length || 0, sample: (j?.list || []).slice(-3) },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  const refresh = sp.get("refresh") === "1";
  const data = await getBigHolderData({ refresh });
  if (!data) return Response.json({ rows: [], error: "아직 받아 둔 자료가 없습니다." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  if (sp.get("full") === "1") return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  if (refresh) return Response.json({ ok: true, rows: data.rows.length, left: data.left ?? null, savedAt: data.savedAt, updatedAt: data.updatedAt, via: data.via || null, skipped: lastSkipReason() || null }, { headers: { "Cache-Control": "no-store" } });
  return Response.json({ savedAt: data.savedAt, today: data.today, stale: !!data.stale, rows: data.rows.slice(0, 300) }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=600" } });
}
