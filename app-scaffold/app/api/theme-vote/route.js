// app/api/theme-vote/route.js
//
// [2026-12-07 신설] 테마 투표 — "오늘 가장 뜨거울 테마는?" 한 번 누르는 투표(홈 화면 칸: components/NoPricePanels.js의 VotePanel)
//   재성님: "4번, 5번, 6번, 9번 만들고" 중 9번
//
//   GET  /api/theme-vote          → 오늘(한국 날짜) 테마별 득표수 { date, total, counts: { 테마: 표 } }
//   POST /api/theme-vote {theme}  → 한 표 넣기(같은 곳에서 하루 한 번)
//
// ★ 가짜 표는 없습니다. 실제로 누른 표만 셉니다(표가 없으면 "첫 투표" 안내만 보임).
// 저장: Redis 한 칸(날짜별 득표, 3일 뒤 지워짐). 표 하나에 명령 2~3번, 읽기는 서버가 20초 동안 기억해 둠 → 비용은 사실상 0.
// 중복 막기: 접속 주소(IP)를 알아볼 수 없게 뒤섞은 값(해시)으로 "오늘 이미 투표함"만 하루 동안 기억합니다. 주소 자체는 저장하지 않습니다.

import { getRedis } from "../../../lib/redis";
import { memo } from "../../../lib/memoCache";
import raw from "../../../lib/themeData.json";

export const dynamic = "force-dynamic";

const THEMES = new Set(raw.map((r) => r.theme));
const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const keyOf = (date) => `themevote:${date}`;

async function readCounts(date) {
  const redis = getRedis();
  if (!redis) return {};
  const h = (await redis.hgetall(keyOf(date)).catch(() => null)) || {};
  const out = {};
  for (const [k, v] of Object.entries(h)) {
    const n = Number(v);
    if (THEMES.has(k) && Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}
const pack = (date, counts) => ({ date, total: Object.values(counts).reduce((a, b) => a + b, 0), counts });

export async function GET() {
  const date = kstToday();
  const counts = await memo(`theme-vote:${date}`, 20000, () => readCounts(date)).catch(() => ({}));
  return Response.json(pack(date, counts), { headers: { "Cache-Control": "no-store" } });
}

async function hashOf(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].slice(0, 9).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function POST(request) {
  const redis = getRedis();
  if (!redis) return Response.json({ error: "저장소가 준비되지 않았습니다." }, { status: 503 });
  let theme = "";
  try {
    theme = String((await request.json())?.theme || "");
  } catch {
    theme = "";
  }
  if (!THEMES.has(theme)) return Response.json({ error: "없는 테마입니다." }, { status: 400 });
  const date = kstToday();
  const ip = request.headers.get("cf-connecting-ip") || (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const who = await hashOf(`${date}:${ip}`);
  let fresh = true;
  try {
    const ok = await redis.set(`themevote:who:${date}:${who}`, 1, { nx: true, ex: 86400 });
    fresh = ok === "OK" || ok === true;
  } catch {
    fresh = true;
  }
  if (fresh) {
    await redis.hincrby(keyOf(date), theme, 1).catch(() => {});
    await redis.expire(keyOf(date), 3 * 86400).catch(() => {});
  }
  const counts = await readCounts(date);
  return Response.json({ ...pack(date, counts), voted: theme, already: !fresh }, { headers: { "Cache-Control": "no-store" } });
}
