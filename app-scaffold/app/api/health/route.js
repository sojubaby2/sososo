// GET /api/health
// GET /api/health?secret=<CRON_SECRET>   (환경변수 설정 여부까지 같이 봄)
//
// [2026-09-11 추가] 사이트의 "건강검진표". 자동으로 돌아야 하는 것들이
// 지금 실제로 돌고 있는지를 한 번에 모아서 보여줌.
//
// 만든 이유: 2026-09-11 점검에서 뉴스 피드(하루 멈춤) / 패턴검색 결과
// (나흘 멈춤) / 마감시황(글 0건)이 동시에 문제였는데, 각각을 따로따로
// 열어보고 시각을 비교해봐야만 알 수 있었음. 앞으로는 /health 주소 한 번만
// 열면 어디가 멈췄는지 바로 보이게 함.
//
// 여기서는 "값을 읽기만" 함 — 어떤 것도 새로 계산하거나 갱신하지 않으므로
// 아무 때나 마음 놓고 열어봐도 됨(무거운 작업 없음, Redis 읽기 몇 번뿐).
//
// 보안: 환경변수(API 키 등)가 "설정돼 있는지 아닌지"는 남한테 굳이 보여줄
// 정보가 아니라서, ?secret=CRON_SECRET 을 붙였을 때만 env 항목을 포함함.
// 키 값 자체는 어떤 경우에도 절대 내보내지 않음(설정됨/안됨만).

import { getRedis } from "../../../lib/redis";
import { getStoredDayCount, getStoredDatesAscending, HISTORY_LOOKBACK_DAYS } from "../../../lib/priceHistory";
import { RESULTS_CACHE_KEY, RESULTS_CACHE_TTL_SECONDS } from "../../../lib/patternsScan";
import { getCachedDailyOutlook } from "../../../lib/dailyOutlook";
import { readRun, RUN_OFFICIAL, RUN_WAR, RUN_POLL, RUN_TELEGRAM, RUN_DAILY_OUTLOOK, readIngestCounts, kstDayKey, readRejected, readAiCost, AI_STAGE_LABELS, USD_KRW } from "../../../lib/runStatus";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// 어떤 시각이 "몇 분 전"인지 계산. 시각이 없거나 이상하면 null.
function minutesAgo(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return null;
  return Math.round((Date.now() - t) / 60000);
}

// 신호등 판정 — okMax분 이내면 초록, warnMax분 이내면 노랑, 그 뒤는 빨강.
// 값 자체가 없으면 빨강("아예 안 돌고 있음"이 가장 흔한 원인이라서).
function level(mins, okMax, warnMax) {
  if (mins === null) return "red";
  if (mins <= okMax) return "ok";
  if (mins <= warnMax) return "warn";
  return "red";
}

// KST 기준 "지금이 평일 장중~장마감 직후인지" — 주말·새벽에 "뉴스가 안
// 들어온다"고 빨간불을 켜는 건 오해를 부르므로, 그런 시간대에는 판정을
// 한 단계 느슨하게 함.
function kstNow() {
  const d = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return { day: d.getUTCDay(), hour: d.getUTCHours() };
}

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const cronSecret = process.env.CRON_SECRET;
  const showEnv = !!cronSecret && searchParams.get("secret") === cronSecret;

  const redis = getRedis();
  if (!redis) {
    return Response.json(
      {
        generatedAt: new Date().toISOString(),
        fatal: "Redis(Upstash) 환경변수가 설정되지 않았습니다 — 사이트의 거의 모든 기능이 동작하지 않습니다.",
      },
      { status: 500 }
    );
  }

  const report = { generatedAt: new Date().toISOString(), checks: [] };
  const { day: kstDay, hour: kstHour } = kstNow();
  const isWeekend = kstDay === 0 || kstDay === 6;
  // [2026-09-14 수정] 예전엔 23시 이후만 "조용한 시간"으로 봤는데, 장이
  // 15시 30분에 끝나고 나면 저녁에도 새 뉴스가 뜸해짐 — 그래서 평일 밤마다
  // 멀쩡한 피드가 노란불로 뜨는 일이 반복됐음(2026-09-14 확인: 마지막 글이
  // 저녁 7시 28분인데 밤 10시 반에 경고). 장 마감 이후(18시~)부터 다음 날
  // 아침 7시까지를 조용한 시간으로 넓힘.
  const isQuietHours = kstHour < 7 || kstHour >= 18;

  // ── 1) 뉴스 피드 ────────────────────────────────────────────────
  try {
    const [count, head] = await Promise.all([
      redis.llen("feed"),
      redis.lrange("feed", 0, 0),
    ]);
    let latest = null;
    if (head && head.length > 0) {
      const item = typeof head[0] === "string" ? JSON.parse(head[0]) : head[0];
      latest = item?.pubDate || item?.publishedAt || null;
    }
    const mins = minutesAgo(latest);
    // 평일 낮이면 3시간 넘게 새 글이 없는 건 이상함. 주말·심야엔 훨씬 느슨하게.
    const okMax = isWeekend || isQuietHours ? 60 * 24 * 3 : 180;
    const warnMax = isWeekend || isQuietHours ? 60 * 24 * 4 : 60 * 8;
    report.checks.push({
      key: "feed",
      label: "뉴스 피드",
      level: level(mins, okMax, warnMax),
      latestAt: latest,
      minutesAgo: mins,
      count,
      hint: "새 글이 안 들어오면 오라클 서버의 텔레그램 수집 프로그램(telegram-listener)을 먼저 확인하세요.",
    });
  } catch (err) {
    report.checks.push({ key: "feed", label: "뉴스 피드", level: "red", error: String(err?.message || err) });
  }

  // ── 2) 텔레그램 수집 (마지막으로 메시지가 도착한 시각) ──────────
  //
  // [2026-09-28 수정] 재성님이 겪은 문제 — API 키가 죽어서 뉴스가 하루 넘게
  // 한 건도 안 올라가는 동안에도 이 칸은 계속 초록불("정상")이었습니다.
  // 판정 기준이 "메시지가 최근에 도착했는가" 하나뿐이었기 때문입니다.
  // 메시지는 잘 도착했고, 그 다음 AI 처리 단계에서 전부 터지고 있었는데
  // 그게 겉으로 안 보였습니다(자세한 값을 펼쳐야만 보였음).
  //
  // 그래서 마지막 기록의 stage가 "오류"면 무조건 빨간불로 바꾸고, 그 에러
  // 문구를 lastError로 겉에 같이 내려줍니다 — 이제 /health를 열면 펼쳐보지
  // 않아도 "무엇이 왜 실패했는지"가 바로 보입니다.
  try {
    const run = await readRun(redis, RUN_TELEGRAM);
    // [2026-10-28 추가] 오늘·어제 텔레그램 메시지가 단계별로 몇 건씩 처리됐는지(lib/runStatus.js countIngest)
    const [countsToday, countsYesterday, recentRejected] = await Promise.all([
      readIngestCounts(redis, kstDayKey()),
      readIngestCounts(redis, kstDayKey(new Date(Date.now() - 86400000))),
      readRejected(redis), // [2026-10-29] 최근에 빠진 기사 제목 60건
    ]);
    const mins = minutesAgo(run?.at);
    const okMax = isWeekend || isQuietHours ? 60 * 24 * 3 : 180;
    const warnMax = isWeekend || isQuietHours ? 60 * 24 * 4 : 60 * 8;
    const hadError = run?.stage === "오류";
    report.checks.push({
      key: "telegram",
      label: "텔레그램 수집",
      level: hadError ? "red" : level(mins, okMax, warnMax),
      latestAt: run?.at || null,
      minutesAgo: mins,
      lastStage: run?.stage || null,
      lastStep: run?.step || null,
      lastError: hadError ? String(run?.error || "").slice(0, 300) : null,
      countsToday: countsToday || null,
      countsYesterday: countsYesterday || null,
      recentRejected,
      detail: run || null,
      hint: hadError
        ? "메시지는 잘 도착했는데 그 다음 처리에서 실패했습니다. 위 '마지막 오류' 문구를 보세요 — API key is invalid 계열이면 Vercel의 ANTHROPIC_API_KEY 값 문제입니다."
        : "여기 시각이 안 움직이면 사이트가 아니라 오라클 서버 쪽 문제입니다. (이 기록은 2026-09-11 이후 배포분부터 쌓입니다)",
    });
  } catch (err) {
    report.checks.push({ key: "telegram", label: "텔레그램 수집", level: "red", error: String(err?.message || err) });
  }

  // ── [2026-12-31] 미국 공식 발표(연준·SEC) — lib/usOfficial.js, 10분마다 ──
  try {
    const run = await readRun(redis, RUN_OFFICIAL);
    const failed = Object.entries(run?.sources || {}).filter(([, v]) => String(v).startsWith("실패"));
    report.checks.push({
      key: "us-official",
      label: "미국 공식 발표 수집",
      level: !run ? "warn" : failed.length ? "warn" : level(minutesAgo(run.at), 60 * 24 * 4, 60 * 24 * 6), // 주말·미국 밤에는 쉼
      latestAt: run?.at || null,
      minutesAgo: minutesAgo(run?.at),
      lastError: failed.length ? failed.map(([k, v]) => `${k} ${v}`).join(" / ") : null,
      detail: run || null,
      hint: "미국 동부 평일 06~22시(한국 저녁~오전)에만 돕니다. 한 곳이 실패해도 나머지는 그대로 받습니다.",
    });
  } catch (err) {
    report.checks.push({ key: "us-official", label: "미국 공식 발표 수집", level: "red", error: String(err?.message || err) });
  }

  // ── [2027-01-02] 전쟁·공습·국제유가 뉴스 — lib/warNews.js, 10분마다 ──
  try {
    const run = await readRun(redis, RUN_WAR);
    report.checks.push({
      key: "war-news",
      label: "전쟁·유가 뉴스 수집",
      level: !run || run.failed || run.error ? "warn" : level(minutesAgo(run.at), 40, 180),
      latestAt: run?.at || null,
      minutesAgo: minutesAgo(run?.at),
      lastError: run?.error || (run?.failed ? (run.errors || []).join(" / ") : null),
      detail: run || null,
      hint: "10분마다 돌고, 새 소식이 있을 때만 올립니다. 새 사건이 없으면 published가 0인 것이 정상입니다.",
    });
  } catch (err) {
    report.checks.push({ key: "war-news", label: "전쟁·유가 뉴스 수집", level: "red", error: String(err?.message || err) });
  }

  // ── 3) 30분 자동 작업(/api/poll) ────────────────────────────────
  try {
    const run = await readRun(redis, RUN_POLL);
    const mins = minutesAgo(run?.at);
    report.checks.push({
      key: "poll",
      label: "30분 자동작업 (시세저장·패턴스캔)",
      level: level(mins, 70, 180), // 30분 주기 → 70분 넘으면 노랑
      latestAt: run?.at || null,
      minutesAgo: mins,
      detail: run || null,
      hint: "시각이 안 움직이면 cron-job.org에 등록된 /api/poll 작업이 꺼져 있거나 실패하고 있습니다. (이 기록은 2026-09-11 이후 배포분부터 쌓입니다)",
    });
  } catch (err) {
    report.checks.push({ key: "poll", label: "30분 자동작업", level: "red", error: String(err?.message || err) });
  }

  // ── 4) 패턴검색 결과 캐시 ───────────────────────────────────────
  // [2026-09-13 수정 — 비용] 처음엔 redis.get(RESULTS_CACHE_KEY)로 캐시를
  // 통째로 읽어서 그 안의 generatedAt만 꺼내 썼는데, 이 캐시는 전 종목 ×
  // 24개 패턴 스캔 결과라 수백 KB짜리임 — 날짜 한 줄 보려고 그 큰 덩어리를
  // 매번 내려받는 건 Upstash 대역폭 낭비(재성님이 예전에 대역폭 급증으로
  // 고생했던 것과 똑같은 종류의 실수). 대신 TTL(남은 유효시간)만 물어보면
  // 되는데, 이 캐시는 저장할 때 항상 같은 유효기간(3시간)으로 넣으므로
  // "지난 시간 = 3시간 - 남은 시간" 으로 나이를 정확히 계산할 수 있음.
  // ttl 호출은 응답이 숫자 하나뿐이라 사실상 공짜.
  try {
    const ttl = await redis.ttl(RESULTS_CACHE_KEY);
    // Upstash: -2 = 키 없음, -1 = 유효기간 없음
    const hasCache = typeof ttl === "number" && ttl > 0;
    const mins = hasCache ? Math.round((RESULTS_CACHE_TTL_SECONDS - ttl) / 60) : null;
    report.checks.push({
      key: "patterns",
      label: "패턴검색 결과",
      level: level(mins, 60 * 6, 60 * 24),
      minutesAgo: mins,
      cacheKey: RESULTS_CACHE_KEY,
      ttlSeconds: typeof ttl === "number" ? ttl : null,
      hint: "30분 자동작업(/api/poll)이 이 값을 갱신합니다. 여기가 오래됐으면 위 3번을 먼저 보세요.",
    });
  } catch (err) {
    report.checks.push({ key: "patterns", label: "패턴검색 결과", level: "red", error: String(err?.message || err) });
  }

  // ── 5) 시세 히스토리(일봉) 쌓인 정도 ────────────────────────────
  try {
    // [2026-09-13 수정 — 비용] 예전엔 저장된 날짜를 750개 전부 받아와서
    // 마지막 하나만 썼음. limit을 1로 주면 가장 최신 하루치만 돌려주므로
    // (lib/priceHistory.js의 getStoredDatesAscending 구현 참고) 결과는
    // 똑같고 주고받는 양만 750분의 1이 됨.
    const [days, newestList] = await Promise.all([
      getStoredDayCount(redis).catch(() => 0),
      getStoredDatesAscending(redis, 1).catch(() => []),
    ]);
    const newest = newestList.length ? newestList[newestList.length - 1] : null;
    report.checks.push({
      key: "history",
      label: "시세 히스토리",
      level: days > 0 ? "ok" : "red",
      storedDays: days,
      targetDays: HISTORY_LOOKBACK_DAYS,
      newestBasDt: newest,
      hint: "목표치까지는 30분 자동작업이 조금씩 채웁니다. 일수가 며칠째 그대로면 백필이 멈춘 것입니다.",
    });
  } catch (err) {
    report.checks.push({ key: "history", label: "시세 히스토리", level: "red", error: String(err?.message || err) });
  }

  // [2026-09-22] 여기에 "마감시황" 점검이 있었는데, 기능 자체를 없애면서
  // 같이 제거했습니다(KRX가 그날 시세를 저녁까지 안 올려줘서 글이 제대로
  // 쌓이지 않았고, 재성님 결정으로 기능을 통째로 걷어냈습니다).

  // ── 6) 오늘의 전망 ──────────────────────────────────────────────
  try {
    const [outlook, run] = await Promise.all([
      getCachedDailyOutlook(redis).catch(() => null),
      readRun(redis, RUN_DAILY_OUTLOOK),
    ]);
    const mins = minutesAgo(outlook?.generatedAt);
    report.checks.push({
      key: "dailyOutlook",
      label: "오늘의 전망",
      level: level(mins, 60 * 30, 60 * 48), // 하루 한 번 갱신 → 30시간까지는 정상
      latestAt: outlook?.generatedAt || null,
      minutesAgo: mins,
      dateLabel: outlook?.dateLabel || null,
      lastRun: run || null,
      hint: "cron-job.org의 /api/daily-outlook/refresh 작업(평일 아침 7시 50분)이 갱신합니다.",
    });
  } catch (err) {
    report.checks.push({ key: "dailyOutlook", label: "오늘의 전망", level: "red", error: String(err?.message || err) });
  }

  // ── 7) 환경변수 (secret을 붙였을 때만) ──────────────────────────
  if (showEnv) {
    const names = [
      "KV_REST_API_URL",
      "KV_REST_API_TOKEN",
      "UPSTASH_REDIS_REST_URL",
      "UPSTASH_REDIS_REST_TOKEN",
      "ANTHROPIC_API_KEY",
      "KRX_OPENAPI_KEY",
      "CRON_SECRET",
      "TELEGRAM_INGEST_SECRET",
      "FRED_API_KEY",
      "ALPHA_VANTAGE_API_KEY",
    ];
    report.env = {};
    for (const n of names) report.env[n] = process.env[n] ? "설정됨" : "없음";

    // [2026-09-28 추가] "키를 새로 바꿨는데도 계속 같은 에러가 난다"를 끝내기
    // 위한 확인용입니다. 실제 서비스가 지금 손에 쥐고 있는 ANTHROPIC_API_KEY가
    // 진짜로 새 키인지, 아니면 예전 키 그대로인지를 눈으로 확인할 수 있게
    // "지문"만 보여줍니다.
    //
    // 키 값 자체는 절대 안 보여줍니다 — 앞 15자리와 뒤 4자리만 남기고 가운데는
    // 가립니다(앤트로픽 콘솔 화면이 키를 보여주는 방식과 같습니다). 이 정보는
    // secret을 붙였을 때만 나옵니다.
    //
    // 무엇을 보면 되나:
    //  · 미리보기(앞·뒤 글자)가 앤트로픽 콘솔의 새 키와 다르면 → Vercel에 새
    //    키가 아직 반영되지 않은 것(환경 체크박스, 중복 등록, 재배포 누락)
    //  · 공백있음 = true 이면 → 붙여넣을 때 앞뒤에 공백·줄바꿈이 딸려 들어간 것
    //  · 길이가 콘솔 키보다 짧으면 → 키가 중간까지만 복사된 것
    const rawKey = process.env.ANTHROPIC_API_KEY;
    if (rawKey) {
      const trimmed = rawKey.trim();
      report.anthropicKeyShape = {
        미리보기: `${trimmed.slice(0, 15)}...${trimmed.slice(-4)}`,
        길이: trimmed.length,
        "sk-ant-로시작": trimmed.startsWith("sk-ant-"),
        공백있음: trimmed.length !== rawKey.length || /\s/.test(trimmed),
      };
    }
  } else {
    report.envNote = "환경변수 설정 여부까지 보려면 주소 뒤에 ?secret=<CRON_SECRET> 을 붙이세요.";
  }

  // ── [2026-10-29 추가] AI 비용(실제 사용 토큰 기준, lib/runStatus.js recordAiUsage) ──────────
  // 재성님: "비용계산 잘해줘봐". 최근 7일치를 읽어 오늘·어제·7일 평균·한 달 예상(평균×30)을 보여줌. 신호등은 항상 정상.
  try {
    const days = [];
    for (let i = 0; i < 7; i++) {
      const k = kstDayKey(new Date(Date.now() - i * 86400000));
      days.push({ day: k, ...((await readAiCost(redis, k)) || { stages: {}, krw: 0 }) });
    }
    const counted = days.filter((d) => Object.keys(d.stages).length > 0);
    const avg = counted.length ? Math.round(counted.reduce((a, d) => a + d.krw, 0) / counted.length) : 0;
    report.checks.push({
      key: "aiCost",
      label: "AI 비용 (실제 사용량)",
      level: "ok",
      today: days[0],
      yesterday: days[1],
      days,
      avgKrw: avg,
      monthKrw: avg * 30,
      countedDays: counted.length,
      stageLabels: AI_STAGE_LABELS,
      hint: `Claude Haiku 5.5 공식 가격(5.5가 실패해 4.5로 대신 부른 건 4.5 가격), 1달러=${USD_KRW.toLocaleString()}원으로 계산. 2026-10-29 배포분부터 쌓입니다. 정확한 청구액은 Anthropic Console의 Usage 화면이 기준입니다.`,
    });
  } catch {
    // 비용 칸 실패는 무시
  }

  const worst = report.checks.some((c) => c.level === "red")
    ? "red"
    : report.checks.some((c) => c.level === "warn")
      ? "warn"
      : "ok";
  report.overall = worst;

  return Response.json(report, {
    headers: { "Cache-Control": "no-store" },
  });
}
