// GET /api/us-official?secret=<CRON_SECRET>
//
// [2026-12-31 신설] 연준·SEC·FDA 공식 발표 받아오기 — 설명은 lib/usOfficial.js
//   Cloudflare 예약 실행(custom-worker.js, 10분마다)이 부릅니다. 비밀번호가 있어야 실행됩니다(아무나 AI를 부르지 못하게).
//   손으로 시험: &force=1 이면 미국 시간 조건을 무시하고 한 번 실행
import { getRedis } from "../../../lib/redis";
import { runUsOfficial } from "../../../lib/usOfficial";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const secret = process.env.CRON_SECRET;
  if (!secret || searchParams.get("secret") !== secret) return Response.json({ error: "권한이 없습니다." }, { status: 401 });
  const redis = getRedis();
  if (!redis) return Response.json({ error: "저장소 설정이 없습니다." }, { status: 500 });
  return Response.json(await runUsOfficial(redis, { force: searchParams.get("force") === "1" }));
}
