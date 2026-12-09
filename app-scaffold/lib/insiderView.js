// lib/insiderView.js
//
// [2026-12-07 신설] 내부자 매매 자료를 화면에 맞게 정리하는 계산만 모은 곳.
//   서버(lib/insider.js)와 브라우저(홈 화면 칸)가 같이 씁니다 — 저장소·DART를 부르는 코드는 여기 없습니다.

// 직위가 무거운 순(대표 > 등기임원 > 주요주주 > 그 밖)
export function rankOfRole(r) {
  if (/대표|회장|사장|CEO/i.test(r.role)) return 3;
  if (r.reg) return 2;
  if (r.major) return 1;
  return 0;
}
export function roleText(r) {
  if (r.role) return r.role;
  if (r.major) return /10%/.test(r.major) ? "10% 이상 주주" : r.major;
  return "임원";
}

// 회사별로 묶기 — dir: "buy"(늘림) | "sell"(줄임). 처음 보고는 뺌.
export function groupByCompany(rows, dir, fromIso) {
  const m = new Map();
  for (const r of rows || []) {
    if (r.first || !r.diff) continue;
    if ((dir === "buy") !== r.diff > 0) continue;
    if (fromIso && r.date < fromIso) continue;
    if (!m.has(r.code)) m.set(r.code, { code: r.code, name: r.name, market: r.market, people: new Map(), shares: 0, rateSum: 0, last: r.date, top: r });
    const g = m.get(r.code);
    g.shares += Math.abs(r.diff);
    g.rateSum += Math.abs(r.diffRate || 0);
    if (r.date > g.last) g.last = r.date;
    if (rankOfRole(r) > rankOfRole(g.top) || (rankOfRole(r) === rankOfRole(g.top) && Math.abs(r.diff) > Math.abs(g.top.diff))) g.top = r;
    const p = g.people.get(r.who) || { who: r.who, role: roleText(r), rank: rankOfRole(r), shares: 0 };
    p.shares += Math.abs(r.diff);
    g.people.set(r.who, p);
  }
  const out = [...m.values()].map((g) => ({
    code: g.code,
    name: g.name,
    market: g.market,
    count: g.people.size,
    shares: g.shares,
    rateSum: Math.round(g.rateSum * 100) / 100,
    last: g.last,
    lead: { who: g.top.who, role: roleText(g.top), rank: rankOfRole(g.top) },
    people: [...g.people.values()].sort((a, b) => b.rank - a.rank || b.shares - a.shares).slice(0, 4),
  }));
  // [2026-12-09 고침] 지분율 변화가 거의 없는 소량(합쳐서 0.01%p 미만)은 맨 뒤로.
  //   실제 자료를 보니 "카카오 · 14명 · +1,414주"처럼 인원만 많고 양은 의미 없는 신고(우리사주·상여 등)가 1위로 올라왔습니다.
  // 그다음: 여러 사람이 같이 움직인 회사 → 직위가 무거운 사람 → 지분율 변화가 큰 순
  const big = (g) => (g.rateSum >= 0.01 ? 1 : 0);
  out.sort((a, b) => big(b) - big(a) || b.count - a.count || b.lead.rank - a.lead.rank || b.rateSum - a.rateSum || b.shares - a.shares);
  return out;
}

// "+12,000주" / "-3,500주"
export function sharesText(n) {
  if (!Number.isFinite(n)) return "";
  return `${n > 0 ? "+" : n < 0 ? "-" : ""}${Math.abs(n).toLocaleString("ko-KR")}주`;
}
