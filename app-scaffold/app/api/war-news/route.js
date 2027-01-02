// GET /api/war-news?secret=<CRON_SECRET>
//
// [2027-01-02 신설] 전쟁·공습·국제유가 뉴스 받아오기 — 설명은 lib/warNews.js
//   Cloudflare 예약 실행(custom-worker.js, 10분마다)이 부릅니다. 비밀번호가 있어야 실행됩니다(아무나 AI를 부르지 못하게).
import { getRedis } from "../../../lib/redis";
import { runWarNews } from "../../../lib/warNews";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const secret = process.env.CRON_SECRET;
  if (!secret || searchParams.get("secret") !== secret) return Response.json({ error: "권한이 없습니다." }, { status: 401 });
  const redis = getRedis();
  if (!redis) return Response.json({ error: "저장소 설정이 없습니다." }, { status: 500 });
  return Response.json(await runWarNews(redis));
}
