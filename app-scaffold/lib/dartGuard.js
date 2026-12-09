// lib/dartGuard.js
//
// [2026-12-08 신설] 금융감독원(DART)을 "아껴서" 부르기 위한 안전장치
//
// 무슨 일이 있었나
//   12/7 저녁 19:37 이후로 공시 일정이 새로 안 들어왔습니다(재성님: "이건 왜 아직도 월요일이라고 해").
//   확인해 보니 DART가 우리 서버(Vercel)의 요청에 아예 답을 하지 않고 있었습니다(전부 8초 시간 초과).
//   12/7에 새로 붙인 기능들(내부자 매매·큰손 지분·공시 한 줄 요약·종목 화면 회사 정보)이
//   짧은 시간에 DART를 너무 많이 불러서, DART 쪽 "과다 접속 차단"에 걸린 것으로 보입니다.
//   특히 실패했을 때 "잠시 쉬었다가"가 없어서, 막힌 뒤에도 계속 두드리고 있었습니다.
//
// 그래서 정한 규칙
//   ① 가장 중요한 "공시 일정" 수집만 평소대로 시도합니다(30분에 한 번, 가벼움). 이게 성공하면 "DART 정상" 표시를 남깁니다.
//   ② 나머지 무거운 일(내부자·큰손·요약·회사 정보)은 "DART 정상" 표시가 있을 때만 움직입니다.
//      → DART가 막혀 있는 동안에는 공시 일정 말고는 아무도 DART를 부르지 않습니다.
//   ③ 무거운 일마다 한 시간에 쓸 수 있는 횟수를 따로 정해 두고 그 안에서만 부릅니다(HOURLY_BUDGET).
//
// 비용: Redis 작은 칸 읽기/쓰기 몇 번(일 한 번 할 때마다 1~2회) — 사실상 0.

import { getRedis } from "./redis";

const OK_KEY = "dart:ok:v1";
const OK_TTL_SEC = 2 * 3600; // 공시 일정 수집이 2시간 안에 성공한 적이 있어야 "정상"
// [2026-12-09 고침] 한 시간 몫을 "일마다 따로" 둡니다.
//   처음에는 전부 합쳐 400번이었는데, 종목 화면 회사 정보가 그 몫을 먼저 다 써 버려서
//   내부자 매매가 하루 종일 한 번도 못 돌았습니다(12/8 신고가 0건으로 남아 있던 원인).
//   합계 450번/시간 — 하루 한도 2만 건의 절반 정도이고, 한 번에 2개씩만 부르므로 몰리지 않습니다.
const HOURLY_BUDGET = {
  insider: 120, // 내부자 매매(한 번 도는 데 70번쯤)
  big: 120, // 큰손 지분
  sum: 60, // 공시 한 줄 요약(30분마다 최대 12건)
  company: 150, // 종목 화면 회사 정보(종목 하나에 3번 → 한 시간에 50종목)
};

// 공시 일정 수집이 성공/실패했을 때 부름
export async function markDart(ok) {
  const redis = getRedis();
  if (!redis) return;
  try {
    if (ok) await redis.set(OK_KEY, Date.now(), { ex: OK_TTL_SEC });
    else await redis.del(OK_KEY);
  } catch {
    // 무시
  }
}

// 무거운 일을 시작해도 되나
export async function dartHealthy() {
  const redis = getRedis();
  if (!redis) return false;
  try {
    return Boolean(await redis.get(OK_KEY));
  } catch {
    return false;
  }
}

// 이번 시간에 n번 더 불러도 되나 — 되면 그만큼 미리 적어 두고 true. who = "insider" | "big" | "sum" | "company"
export async function takeBudget(who, n) {
  const redis = getRedis();
  const limit = HOURLY_BUDGET[who];
  if (!redis || !limit) return false;
  const hour = new Date().toISOString().slice(0, 13);
  const key = `dart:budget:${who}:${hour}`;
  try {
    const used = await redis.incrby(key, n);
    if (used === n) await redis.expire(key, 2 * 3600);
    if (used > limit) {
      await redis.decrby(key, n);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// 부르는 사이사이 잠깐 쉬기(몰아서 두드리지 않게)
export const pause = (ms) => new Promise((r) => setTimeout(r, ms));
