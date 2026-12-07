// GET /api/patterns
//
// 패턴 정의(patternDefs)와 히스토리 진행률(historyDays/historyTarget)은
// 매 요청마다 새로 계산해서 내려주고 — 이유는 아래 [2026-09-07 변경]
// 참고 — 정말 무거운 scanAllStocksForPatterns 결과(patterns)만 Redis
// 캐시에서 읽어옴.
//
// [2026-09-07 대규모 변경 — 패턴검색 페이지 로딩 지연 수정] 예전엔 이
// 라우트가 캐시가 없을 때(30분마다 한 번씩) 직접 전체 종목 스캔을
// 돌렸는데, 이게 무거워서 하필 그 타이밍에 들어온 사용자가 몇 초~십몇
// 초씩 기다려야 했음(재성님 리포트로 확인). 이제 그 무거운 스캔은
// lib/patternsScan.js의 runPatternsScanAndCache()로 옮겨서 이미 30분마다
// 자동으로 도는 app/api/poll/route.js가 백그라운드에서 미리 계산해두고,
// 이 라우트는 Redis 캐시를 읽기만 함 — 그래서 사용자가 페이지를 열 때는
// 계산이 얼마나 오래 걸리든 상관없이 항상 즉시 응답함. 캐시가 아직 한
// 번도 안 채워진 경우(배포 직후 등)만 빈 결과 + warming 플래그를 내려주고,
// 다음 poll 사이클(최대 30분 이내)에 자동으로 채워짐.
//
// ?refresh=1: 관리자가 수동으로 즉시 재계산하고 싶을 때만 쓰는 수동
// 새로고침 — 이때만 이 라우트가 직접 무거운 스캔을 돌림(그래서
// maxDuration을 60초로 유지함). 일반 사용자 화면에서는 절대 안 쓰임.
//
// [2026-09-07 변경] patternDefs/historyDays를 예전엔 위 30분 캐시 안에
// scan 결과랑 같이 통째로 저장했었는데, 그러면 캐시가 살아있는 동안엔
// (1) lib/patternDetection.js에 새 패턴을 추가해도 최대 30분간 목록에
// 안 보이고, (2) 자동 백필로 히스토리가 계속 쌓이고 있어도 진행률
// (historyDays)이 캐시가 만료될 때까지 그 시점 숫자에 멈춰 보이는 문제가
// 있었음 (52주 신고가 패턴을 추가했는데 화면에 안 뜨는 문제로 발견됨).
// 그래서 이 둘은 캐시 히트/미스와 상관없이 매 요청마다 새로 계산해서
// 내려주고, 정말 무거운 scanAllStocksForPatterns 결과만 캐시함.

import { SHOW_PRICES } from "../../../lib/priceMode";
import { priceOff } from "../../../lib/priceOff";
import { getRedis } from "../../../lib/redis";
import { getStoredDayCount, HISTORY_LOOKBACK_DAYS } from "../../../lib/priceHistory";
import { PATTERN_DEFS } from "../../../lib/patternDetection";
import { RESULTS_CACHE_KEY, runPatternsScanAndCache } from "../../../lib/patternsScan";

// ?refresh=1 수동 새로고침 경로에서만 실제로 무거운 스캔을 도므로 유지.
// 일반 경로(캐시 읽기)는 훨씬 빨리 끝남.
export const maxDuration = 60;

// [2026-09-18 추가 — 방문자가 늘어날 때를 대비한 비용 안전장치]
// 이 라우트는 전 종목 × 25개 패턴 스캔 결과를 통째로 내려주기 때문에 응답
// 하나가 수백 KB나 됩니다. 그런데 캐시 헤더가 없어서, 패턴검색 화면을 여는
// 사람이 한 명 늘 때마다 Redis에서 그 수백 KB를 새로 읽어오고 있었습니다
// (방문자 5,000명이면 하루 1GB가 넘어가는 규모 — Upstash 대역폭 요금이
// 여기서 가장 먼저 터집니다).
//
// 아래 엣지 캐시를 붙이면 방문자가 몇 명이든 Redis 읽기는 5분에 한 번으로
// 고정됩니다. 화면에 보이는 내용은 그대로입니다 — 이 결과 자체가 30분마다
// 한 번(30분 자동작업 주기)만 바뀌므로 5분 캐시로는 전혀 늦지 않습니다.
// 관리자용 강제 재계산(?refresh=1)에는 캐시를 붙이지 않습니다.
const CACHE_HEADERS = {
  "Cache-Control": "public, max-age=0, s-maxage=300, stale-while-revalidate=600",
};

export async function GET(request) {
  if (!SHOW_PRICES) return priceOff(); // [2026-12-07] 시세 끄기 — 바깥에 묻지 않고 바로 끝냄(lib/priceOff.js)
  const redis = getRedis();
  if (!redis) {
    return Response.json({ error: "Redis(Upstash) 환경변수가 아직 설정되지 않았습니다." }, { status: 500 });
  }

  const { searchParams } = new URL(request.url);
  const force = searchParams.get("refresh") === "1";

  // /patterns 페이지가 "히스토리 쌓는 중" 진행률을 보여줄 수 있게, 항상
  // 최신 값으로 계산함 (아래 scan 결과 캐시와는 별개 — 캐시 적중 여부와
  // 무관하게 매번 새로 구함).
  const historyDays = await getStoredDayCount(redis).catch(() => 0);
  const historyTarget = HISTORY_LOOKBACK_DAYS;

  if (force) {
    try {
      await runPatternsScanAndCache(redis);
    } catch (err) {
      return Response.json(
        { error: "수동 재계산 실패: " + String(err.message || err), patternDefs: PATTERN_DEFS, historyDays, historyTarget },
        { status: 500 }
      );
    }
  }

  try {
    const cached = await redis.get(RESULTS_CACHE_KEY);
    if (cached) {
      const data = typeof cached === "string" ? JSON.parse(cached) : cached;
      if (data?.patterns) {
        return Response.json(
          { ...data, patternDefs: PATTERN_DEFS, historyDays, historyTarget },
          // 관리자가 ?refresh=1로 방금 새로 계산시킨 응답은 캐시하지 않음
          force ? undefined : { headers: CACHE_HEADERS }
        );
      }
    }
  } catch {
    // corrupt/unreadable cache entry — fall through to the warming response
  }

  // 캐시가 아직 한 번도 안 채워진 상태 — 배포 직후라 poll이 아직 한 번도
  // 안 돌았거나, 시세 히스토리 자체가 아직 없는 경우. 예전처럼 여기서
  // 직접 스캔을 돌리지 않고(그러면 다시 사용자가 기다리게 됨), 빈 결과 +
  // warming 플래그만 내려줌 — 프론트가 "곧 채워집니다" 안내를 보여주고,
  // 실제로는 다음 poll 사이클(최대 30분 이내)에 자동으로 채워짐.
  // 아직 한 번도 계산이 안 된 상태(배포 직후 등) — 곧 채워질 테니 짧게만 캐시
  return Response.json(
    {
      patternDefs: PATTERN_DEFS,
      patterns: {},
      historyDays,
      historyTarget,
      warming: true,
    },
    { headers: { "Cache-Control": "public, max-age=0, s-maxage=60" } }
  );
}
