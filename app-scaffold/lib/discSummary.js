// lib/discSummary.js
//
// [2026-12-07 신설] 공시 "한 줄 요약"을 글자로 만드는 곳 — 화면(브라우저)과 서버가 같이 씁니다.
//   재성님: "허전해졌으니까 채울만한거 아이디어 내봐" → "1,2,3번 먼저"
//   2번 = 실적·수주 공시를 한 줄로("계약 120억원 · 작년 매출의 31%", "매출 1,230억(+12%) · 영업이익 85억(흑자전환)")
//
// 숫자는 전부 회사가 금융감독원(DART)에 직접 낸 공시 문서에 적힌 것입니다 — 주가(시세) 자료가 아닙니다.
// 숫자를 문서에서 꺼내는 일은 lib/dartDoc.js가 하고, 이 파일은 꺼낸 숫자를 읽기 좋은 글자로만 바꿉니다.
//
// sum(요약) 모양
//   수주:  { k: "deal", amt: 원, pct: 작년 매출 대비 %, to: 계약 상대, what: 계약 이름 }
//   실적:  { k: "earn", rev: 원, revYoy: %, revNote: "흑자전환" 같은 말, op: 원, opYoy: %, opNote: 말, base: "전년 같은 분기" | "직전 해" }

// 원 단위 숫자 → "1.2조", "123억", "9,300만"
export function wonText(n) {
  if (!Number.isFinite(n)) return "";
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  if (a >= 1e12) {
    const v = a / 1e12;
    return `${sign}${v >= 100 ? Math.round(v).toLocaleString("ko-KR") : (Math.round(v * 10) / 10).toLocaleString("ko-KR")}조`;
  }
  if (a >= 1e8) {
    const v = a / 1e8;
    return `${sign}${v >= 100 ? Math.round(v).toLocaleString("ko-KR") : (Math.round(v * 10) / 10).toLocaleString("ko-KR")}억`;
  }
  if (a >= 1e4) return `${sign}${Math.round(a / 1e4).toLocaleString("ko-KR")}만`;
  return `${sign}${Math.round(a).toLocaleString("ko-KR")}`;
}

function pctText(p) {
  if (!Number.isFinite(p)) return "";
  const v = Math.abs(p) >= 100 ? Math.round(p) : Math.round(p * 10) / 10;
  return `${v > 0 ? "+" : ""}${v.toLocaleString("ko-KR")}%`;
}

function changeText(yoy, note) {
  if (note) return note;
  return Number.isFinite(yoy) ? pctText(yoy) : "";
}

// 요약 한 줄(글자). 요약이 없으면 "".
export function summaryLine(sum) {
  if (!sum) return "";
  if (sum.k === "deal") {
    const parts = [];
    if (Number.isFinite(sum.amt)) parts.push(`계약 ${wonText(sum.amt)}원`);
    if (Number.isFinite(sum.pct)) parts.push(`작년 매출의 ${Math.round(sum.pct * 10) / 10}%`);
    if (sum.to) parts.push(`상대 ${sum.to}`);
    return parts.join(" · ");
  }
  if (sum.k === "earn") {
    const one = (label, v, yoy, note) => {
      if (!Number.isFinite(v)) return "";
      const c = changeText(yoy, note);
      return `${label} ${wonText(v)}${c ? `(${c})` : ""}`;
    };
    return [one("매출", sum.rev, sum.revYoy, sum.revNote), one("영업이익", sum.op, sum.opYoy, sum.opNote)].filter(Boolean).join(" · ");
  }
  return "";
}

// 눈에 띄게 할지: "big"(큰 수주·실적 급증), "bad"(영업이익 급감·적자 전환), ""(보통)
export function summaryTone(sum) {
  if (!sum) return "";
  if (sum.k === "deal") return Number.isFinite(sum.pct) && sum.pct >= 20 ? "big" : "";
  if (sum.k === "earn") {
    if (/흑자전환/.test(sum.opNote || "") || (Number.isFinite(sum.opYoy) && sum.opYoy >= 30)) return "big";
    if (/적자전환|적자확대/.test(sum.opNote || "") || (Number.isFinite(sum.opYoy) && sum.opYoy <= -30)) return "bad";
  }
  return "";
}

// 홈 화면에서 "먼저 보여 줄 만한 정도"를 숫자로(클수록 위)
export function summaryWeight(sum) {
  if (!sum) return 0;
  if (sum.k === "deal") return Number.isFinite(sum.pct) ? Math.min(sum.pct, 300) : 1;
  if (sum.k === "earn") {
    if (/흑자전환|적자전환/.test(sum.opNote || "")) return 60;
    return Number.isFinite(sum.opYoy) ? Math.min(Math.abs(sum.opYoy), 300) : 1;
  }
  return 0;
}
