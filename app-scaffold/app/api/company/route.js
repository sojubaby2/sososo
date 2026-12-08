// app/api/company/route.js
//
// [2026-12-07 신설] 종목 한 곳의 회사 정보·최근 3년 실적을 DART에서 받아 저장하는 창구 — lib/companyInfo.js
//   /api/company?code=005930
//   종목 화면이 저장본이 없을 때 Vercel 쪽 이 주소를 부릅니다. 금융감독원 DART 공개 자료뿐입니다(주가 자료 아님).

import { getRedis } from "../../../lib/redis";
import { refreshCompanyInfo } from "../../../lib/companyInfo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  const code = String(new URL(request.url).searchParams.get("code") || "").trim().toUpperCase();
  if (!/^[0-9A-Z]{6}$/.test(code)) return Response.json({ error: "종목코드 6자리가 필요합니다." }, { status: 400 });
  const redis = getRedis();
  if (redis) {
    const raw = await redis.get(`company:v1:${code}`).catch(() => null);
    const saved = typeof raw === "string" ? JSON.parse(raw) : raw;
    // 받아 둔 것(또는 "없음"·"잠시 쉬는 중" 표시)이 있으면 DART를 부르지 않고 그대로 답함
    if (saved) return Response.json(saved, { status: saved.wait ? 503 : 200, headers: { "Cache-Control": "no-store" } });
  }
  const info = await refreshCompanyInfo(code);
  if (!info) return Response.json({ error: "지금 DART에서 받아오지 못했습니다." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return Response.json(info, { headers: { "Cache-Control": "no-store" } });
}
