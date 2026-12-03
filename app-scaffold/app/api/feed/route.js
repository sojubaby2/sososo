// GET /api/feed
// GET /api/feed?limit=30
//
// Serves whatever /api/poll has saved to Redis so far. The homepage calls
// this to render the real, automatically-collected news feed.
//
// Cached at the edge for 8s (just under our 10s client poll interval) so
// N concurrent visitors polling this share ONE Redis read instead of N —
// Redis command usage otherwise scales with (visitor count × poll
// frequency), which is the actual cost risk of polling more often.
//
// [2026-09-09 추가] ?limit= 파라미터 추가 — 재성님이 Upstash 사용량(특히
// 대역폭)이 예상보다 훨씬 빠르게 느는 걸 확인해서 원인을 찾아보니, 홈페이지가
// 10초마다 이 라우트를 호출할 때마다 매번 250개 전체를 통째로 다시 받아가고
// 있었음 — 실제로 새로 온 글은 보통 0~2개뿐인데 매번 250개를 다 주고받는
// 건 낭비. 이제 폴링(재조회) 때는 app/page.js가 ?limit=30 정도로 작게
// 요청하고, 최초 로딩 때만 기본값(250개)을 씀. 위의 8초 엣지 캐시가 실제로
// 잘 동작하고 있었다 해도 이건 추가로 안전한 절감이고, 혹시 캐시가 기대만큼
// 안 먹고 있었다면(강한 확신은 없음 — 정확한 원인은 계속 지켜봐야 함) 이
// 변경 하나로 폴링당 전송량이 대략 8분의 1로 줄어듦.

import { getRedis } from "../../../lib/redis";

// Without this, Next.js may try to statically prerender this route at
// BUILD time (it takes no `request` param), which would mean calling Redis
// during the Cloudflare build — fragile and pointless for a route that's
// supposed to reflect live, constantly-changing feed data anyway.
export const dynamic = "force-dynamic";

// 서버 안에서 기억해 두는 속보 목록(가져오는 개수별) — 아래 GET 설명 참고
const feedCache = new Map();
const FEED_KEEP_MS = 60 * 1000;

export async function GET(request) {
  const redis = getRedis();
  if (!redis) {
    return Response.json(
      { error: "Redis(Upstash) 환경변수가 아직 설정되지 않았습니다." },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(request.url);
  const limitParam = Number(searchParams.get("limit"));
  const limit =
    Number.isFinite(limitParam) && limitParam > 0 ? Math.min(Math.floor(limitParam), 250) : 250;

  // [2026-12-03 추가] 저장소(Upstash)에서 속보를 통째로 다시 읽는 횟수 줄이기 — 속보가 뜨는 속도는 그대로.
  //   재성님: 11월 업스태시 청구 14.04달러 중 "자료 전송"이 8.47달러로 가장 큼 / "속보가 뜨는 게 늦어지면 안 돼"
  //   아래 "s-maxage=8"(8초 공용 저장)은 예전 Vercel에서는 알아서 됐지만, 10월 말 Cloudflare로 옮긴 뒤로는
  //   듣지 않습니다. 그래서 방문자가 속보를 확인할 때마다(30초마다, 사람마다) 속보 목록을 저장소에서 통째로 읽어 왔습니다.
  //   → 매번 "맨 위 속보 1건"만 읽어서(아주 작음) 방금 기억해 둔 것과 같은지 봅니다.
  //       같으면: 새 속보가 없다는 뜻 → 기억해 둔 목록을 그대로 돌려줌(통째로 다시 읽지 않음)
  //       다르면: 새 속보가 들어온 것 → 그 자리에서 바로 통째로 다시 읽음(늦어지지 않음)
  //     맨 위가 그대로여도 60초가 지나면 한 번은 다시 읽습니다(중간 속보가 지워지거나 고쳐진 경우 대비).
  const parse = (r) => {
    try {
      return typeof r === "string" ? JSON.parse(r) : r; // SDK may already parse JSON values
    } catch {
      return null;
    }
  };
  const head = parse(await redis.lindex("feed", 0));
  const headId = head?.id ?? null;
  const hit = feedCache.get(limit);
  let items;
  if (hit && headId !== null && hit.headId === headId && Date.now() - hit.t < FEED_KEEP_MS) {
    items = hit.items;
  } else {
    const raw = await redis.lrange("feed", 0, limit - 1);
    items = raw.map(parse).filter(Boolean);
    feedCache.set(limit, { headId: items[0]?.id ?? null, items, t: Date.now() });
  }

  return Response.json(
    { items },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=8" } }
  );
}
