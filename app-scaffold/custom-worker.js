// custom-worker.js — Cloudflare에서 실제로 실행되는 입구 파일
//
// [2026-10-28 신설] 기본 입구(.open-next/worker.js, 빌드할 때 자동으로 만들어짐)를 그대로 쓰면서,
// "예약 실행"(정해진 시각에 저절로 도는 일) 하나를 덧붙였습니다.
//
//   예약 실행 → /api/market-close (장 마감 직후 잠정 장 마감 정리 모으기, lib/marketClose.js)
//            → /api/premarket/refresh (매일 아침 장전 브리핑, lib/premarket.js) [2026-10-29 추가]
//   언제: wrangler.jsonc의 "triggers" — 평일 한국 시간 15시~17시 사이 3분마다 + 월~토 아침 07:40
//
// 바깥 인터넷을 거치지 않고 사이트 안에서 바로 부르므로 추가 요금·지연이 없습니다.
// 아래 맨 끝 줄(export { DOQueueHandler ... })은 "N분마다 새로 만들기" 일꾼을 Cloudflare에 알려 주는 것이라 지우면 안 됩니다.

// @ts-ignore — 빌드할 때 만들어지는 파일
import { default as handler } from "./.open-next/worker.js";
import { wwwRedirect } from "./lib/wwwRedirect.js";

// [2026-10-29 추가] 예약 실행이 두 가지가 됐습니다(wrangler.jsonc의 crons). 어느 시각에 깨어났는지(event.cron)로 나눕니다.
//   "40 22 * * SUN-FRI" → 장전 브리핑(한국 시간 월~토 07:40, lib/premarket.js)
//   그 밖("*/3 6-8 * * MON-FRI") → 장 마감 정리 자료 모으기(평일 15~17시 3분마다)
//   [2026-11-16] 17시까지 못 만든 날은 매시 15분 실행이 18~23시에 이어서 다시 시도(retryMarketClose)
// [2026-10-30 수정] 요일 표기를 바꿔도 안 어긋나게 "40 22"로 시작하는지만 봅니다.
const isPremarketCron = (cron) => String(cron || "").startsWith("40 22 ");

// [2026-11-03 추가] 패턴검색 결과를 매시간 새로 계산시키는 예약 실행("15 * * * *" = 매시 15분).
//   이 계산은 너무 무거워 Cloudflare 안에서는 못 돌리고, 예전 Vercel 주소에서 계산해 같은 저장소(Redis)에 넣습니다.
//   원래 cron-job.org가 매시간 부르던 일인데 몇 시간씩 실패해 패턴검색이 "0종목"으로 비는 일이 반복돼서,
//   Cloudflare가 직접 부르게 했습니다(추가 요금 없음 — 하루 24번 호출).
const isPatternsCron = (cron) => String(cron || "").startsWith("15 * ");
const PATTERNS_REFRESH_URL = "https://sososo-xi.vercel.app/api/patterns?refresh=1";

async function retryMarketClose(env, ctx) {
  try {
    const k = new Date(Date.now() + 9 * 3600 * 1000); // 한국 시간
    const wd = k.getUTCDay();
    const hour = k.getUTCHours();
    if (wd === 0 || wd === 6 || hour < 18) return;
    const url = `https://newsmeme.co.kr/api/market-close?secret=${encodeURIComponent(env.CRON_SECRET || "")}`;
    // 한 번에 약 700종목씩 → 최대 6번 이어서. 한 번 한 번을 따로 된 요청으로 보내야 종목 요청 한도에 안 걸립니다.
    for (let i = 0; i < 6; i++) {
      const res = env.WORKER_SELF_REFERENCE
        ? await env.WORKER_SELF_REFERENCE.fetch(new Request(url))
        : await handler.fetch(new Request(url), env, ctx);
      const out = await res.json().catch(() => null);
      if (!out || !out.progress) break; // 완성·이미 있음·기다림·오류 → 그만
      if (!env.WORKER_SELF_REFERENCE) break; // 따로 된 요청으로 못 보내면 한 번만
    }
  } catch {
    // 다음 시간에 다시 시도
  }
}

export default {
  // [2027-01-01] www 주소로 들어오면 기본 주소로 넘기고, 나머지는 예전 그대로
  fetch: (request, env, ctx) => wwwRedirect(request) || handler.fetch(request, env, ctx),
  async scheduled(event, env, ctx) {
    // [2026-12-31 추가] 미국 공식 발표(연준·SEC·FDA) — 10분마다(lib/usOfficial.js)
    if (String(event.cron || "").startsWith("*/10 ")) {
      ctx.waitUntil(
        handler
          .fetch(new Request(`https://newsmeme.co.kr/api/us-official?secret=${encodeURIComponent(env.CRON_SECRET || "")}`), env, ctx)
          .then((r) => r.text())
          .catch(() => null)
      );
      // [2027-01-02 추가] 전쟁·공습·국제유가 뉴스도 같은 10분 예약에 얹음(lib/warNews.js)
      ctx.waitUntil(
        handler
          .fetch(new Request(`https://newsmeme.co.kr/api/war-news?secret=${encodeURIComponent(env.CRON_SECRET || "")}`), env, ctx)
          .then((r) => r.text())
          .catch(() => null)
      );
      return;
    }
    if (isPatternsCron(event.cron)) {
      ctx.waitUntil(fetch(PATTERNS_REFRESH_URL).then((r) => r.text()).catch(() => null));
      // [2026-11-03 추가] 같은 시각에 역사적 신고가 바탕표·후보도 갱신(lib/athBreakout.js)
      const athReq = new Request(`https://newsmeme.co.kr/api/ath/refresh?secret=${encodeURIComponent(env.CRON_SECRET || "")}`);
      ctx.waitUntil(handler.fetch(athReq, env, ctx));
      // [2026-11-16 추가] 장 마감 정리 "저녁 재시도" — 재성님: "장마감 정리 왜 안올라와"
      //   평일 18시~23시(한국 시간) 매시 15분에, 오늘 정리가 아직 안 만들어졌으면 이어서 만듭니다.
      //   이미 만들어진 날은 첫 호출에서 바로 "이미 완성"으로 끝나므로 하는 일이 없습니다.
      //   새 예약을 늘린 게 아니라 원래 돌던 매시 15분 실행에 얹은 것이라 추가 요금이 없습니다.
      ctx.waitUntil(retryMarketClose(env, ctx));
      // [2026-11-27 추가] 실적 캘린더 자료를 매시간 뒤에서 미리 받아 둠 — 재성님: "실적캘린더 누르면 왜케 느려"
      //   방문자가 들어왔을 때 새로 받느라 기다리게 하지 않으려고, 받는 일을 여기로 옮겼습니다(lib/earnings.js).
      //   원래 돌던 매시 15분 실행에 얹은 것이라 추가 요금이 없습니다.
      ctx.waitUntil(
        handler.fetch(new Request("https://newsmeme.co.kr/api/earnings?refresh=1"), env, ctx).then((r) => r.text()).catch(() => null)
      );
      // [2026-12-07 추가] 내부자 매매(임원·대주주 주식 변동) 자료도 매시간 뒤에서 미리 받아 둠(lib/insider.js)
      //   원래 돌던 매시 15분 실행에 얹은 것이라 추가 요금이 없습니다.
      ctx.waitUntil(
        handler.fetch(new Request("https://newsmeme.co.kr/api/insider?refresh=1"), env, ctx).then((r) => r.text()).catch(() => null)
      );
      // [2026-12-07 추가] 큰손 지분 변동(5% 이상 주주 신고)도 같은 방식으로(lib/bigHolders.js)
      ctx.waitUntil(
        handler.fetch(new Request("https://newsmeme.co.kr/api/big-holders?refresh=1"), env, ctx).then((r) => r.text()).catch(() => null)
      );
      return;
    }
    const secret = encodeURIComponent(env.CRON_SECRET || "");
    const path = isPremarketCron(event.cron) ? "/api/premarket/refresh" : "/api/market-close";
    const req = new Request(`https://newsmeme.co.kr${path}?secret=${secret}`);
    ctx.waitUntil(handler.fetch(req, env, ctx));
  },
};

// @ts-ignore
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";
