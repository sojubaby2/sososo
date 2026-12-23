// lib/briefLatest.js — 서버 쪽 전용. 홈 화면 "최신 브리핑" 칸에 필요한 것만 골라 줍니다(글 전체를 보내지 않음).
import { sortedBriefs } from "./briefs";

export function latestBriefCard() {
  const b = sortedBriefs()[0];
  if (!b) return null;
  const stats = (b.body || []).find((x) => x.type === "stats");
  return { slug: b.slug, date: b.date, kind: b.kind, title: b.title, points: (b.points || []).slice(0, 1), body: stats ? [{ type: "stats", items: stats.items.slice(0, 6) }] : [] };
}
