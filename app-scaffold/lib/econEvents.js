// lib/econEvents.js
//
// [2026-12-07 신설] 경제 캘린더의 "꼭 챙길 발표" 목록 — 재성님: "6번을 이런 것처럼 주요 발표 같은 거 싹 넣을 수 있는지 확인"
//
// 두 가지를 같이 씁니다.
//   ① 이 파일: 시장이 가장 크게 움직이는 발표 날짜를 직접 적어 둔 목록(다음 발표까지 남은 시간·홈 화면 "2주 일정"에 씀)
//   ② 트레이딩뷰 경제 캘린더 위젯(app/calendar): 전 세계 지표 수백 건 + 예상·실제·이전 값
//      (예상치는 유료 자료라 우리가 직접 가질 수 없어서, 무료로 끼워 넣을 수 있는 트레이딩뷰 화면을 씁니다)
//
// 날짜 출처(2026-12-07 확인) — 전부 발표 기관이 직접 공개한 일정입니다.
//   · 미국 기준금리(FOMC): 미국 연준 federalreserve.gov "Meeting calendars" — 회의 둘째 날 14:00(미국 동부) 발표
//       2027년 10월 26~27일은 "통화정책 전략 회의"라 금리 결정 목록에서 뺐습니다. 날짜는 연준이 "잠정"이라고 적어 둔 것입니다.
//   · 미국 소비자물가(CPI)·고용보고서: 미국 노동통계국 bls.gov 발표 일정 — 08:30(미국 동부)
//   · 한국은행 기준금리(금통위): 한국은행이 2026-10-29 발표한 2027년 통화정책방향 결정회의 일정 — 오전 10시 무렵
//   · 옵션 만기일: 매달 둘째 목요일(3·6·9·12월은 선물·옵션 동시 만기) — 달력 계산
//
// ★ 해가 바뀌면(2027년 말) 아래 목록에 2028년 날짜를 이어 붙여야 합니다. 목록이 끝나면 화면에서는 그 칸만 조용히 사라집니다.

// 미국 동부 시각 → 한국 시각. 미국 서머타임(3월 둘째 일요일 ~ 11월 첫째 일요일)에는 13시간, 아니면 14시간 차이.
function usDst(y, m, d) {
  const nth = (month, n) => {
    const first = new Date(Date.UTC(y, month - 1, 1)).getUTCDay();
    return 1 + ((7 - first) % 7) + (n - 1) * 7; // n번째 일요일
  };
  const start = nth(3, 2);
  const end = nth(11, 1);
  if (m < 3 || m > 11) return false;
  if (m > 3 && m < 11) return true;
  return m === 3 ? d >= start : d < end;
}
function fromEt(dateIso, hhmm) {
  const [y, m, d] = dateIso.split("-").map(Number);
  const [hh, mm] = hhmm.split(":").map(Number);
  const offset = usDst(y, m, d) ? 4 : 5; // 동부 시각 = UTC-4(서머타임) / UTC-5
  return Date.UTC(y, m - 1, d, hh + offset, mm);
}
// [2026-12-10] 한국 시각 "04:30" 글자 — 재성님: "30분 뒤 연준 의장 기자회견이 계속 이 상태야, 오류 같으니까 수정해"
//   남은 시간이 아니라 "발표 30분 뒤에 열린다"는 설명이었는데 멈춘 카운트다운처럼 보였습니다. 실제 시각을 적도록 바꿨습니다.
const hmKst = (ts) => new Date(ts + 9 * 3600 * 1000).toISOString().slice(11, 16);
const fromKst = (dateIso, hhmm) => Date.parse(`${dateIso}T${hhmm}:00+09:00`);

const FOMC = ["2026-12-09", "2027-01-27", "2027-03-17", "2027-04-28", "2027-06-09", "2027-07-28", "2027-09-15", "2027-11-17"];
const US_CPI = ["2027-01-13", "2027-02-11", "2027-03-10", "2027-04-13", "2027-05-12", "2027-06-10", "2027-07-14", "2027-08-11", "2027-09-14", "2027-10-14", "2027-11-10", "2027-12-10"];
const US_JOBS = ["2027-01-08", "2027-02-05", "2027-03-05", "2027-04-02", "2027-05-07", "2027-06-04", "2027-07-02", "2027-08-06", "2027-09-03", "2027-10-08", "2027-11-05", "2027-12-03"];
const BOK = ["2027-01-14", "2027-02-25", "2027-04-09", "2027-05-27", "2027-07-15", "2027-08-26", "2027-10-15", "2027-11-25"];

function expiryDays(fromMs, months = 14) {
  const out = [];
  const start = new Date(fromMs + 9 * 3600 * 1000);
  for (let k = 0; k < months; k++) {
    const y = start.getUTCFullYear() + Math.floor((start.getUTCMonth() + k) / 12);
    const m = (start.getUTCMonth() + k) % 12;
    const first = new Date(Date.UTC(y, m, 1));
    const day = 1 + ((4 - first.getUTCDay() + 7) % 7) + 7; // 둘째 목요일
    const iso = new Date(Date.UTC(y, m, day)).toISOString().slice(0, 10);
    const quad = (m + 1) % 3 === 0;
    out.push({ key: `exp-${iso}`, ts: fromKst(iso, "15:30"), country: "KR", title: quad ? "선물·옵션 동시 만기일" : "옵션 만기일", level: quad ? 3 : 2, note: quad ? "네 마녀의 날 — 장 막판 변동이 커질 수 있는 날" : "매달 둘째 목요일" });
  }
  return out;
}

// 전체 목록(시각 순). level: 3 = 최고, 2 = 중요
export function allEconEvents(nowMs = Date.now()) {
  const out = [
    ...FOMC.map((d) => ({ key: `fomc-${d}`, ts: fromEt(d, "14:00"), country: "US", title: "미국 기준금리 결정 (FOMC)", level: 3, note: `연준 의장 기자회견은 같은 날 ${hmKst(fromEt(d, "14:30"))}` })),
    ...US_CPI.map((d) => ({ key: `cpi-${d}`, ts: fromEt(d, "08:30"), country: "US", title: "미국 소비자물가지수 (CPI)", level: 3, note: "금리 전망을 가장 크게 흔드는 물가 지표" })),
    ...US_JOBS.map((d) => ({ key: `jobs-${d}`, ts: fromEt(d, "08:30"), country: "US", title: "미국 고용보고서 (비농업 고용·실업률)", level: 3, note: "매달 첫 금요일 무렵" })),
    ...BOK.map((d) => ({ key: `bok-${d}`, ts: fromKst(d, "10:00"), country: "KR", title: "한국은행 기준금리 결정 (금통위)", level: 3, note: "오전 10시 무렵 발표" })),
    ...expiryDays(nowMs),
  ];
  return out.sort((a, b) => a.ts - b.ts);
}

// 앞으로 올 발표만(지금부터 days일 안)
export function upcomingEconEvents(nowMs = Date.now(), days = 60) {
  const to = nowMs + days * 86400000;
  return allEconEvents(nowMs).filter((e) => e.ts > nowMs && e.ts <= to);
}

const WD = ["일", "월", "화", "수", "목", "금", "토"];
// 한국 시각 글자: { iso: "2026-12-10", md: "12.10 목", hm: "04:00" }
export function kstParts(ts) {
  const d = new Date(ts + 9 * 3600 * 1000);
  const iso = d.toISOString().slice(0, 10);
  return { iso, md: `${d.getUTCMonth() + 1}.${d.getUTCDate()} ${WD[d.getUTCDay()]}`, hm: d.toISOString().slice(11, 16) };
}

// ══════════════════════════════════════════════════════════════════════════════════
// [2026-12-10 신설] 미국 주요 지표 "결과" 속보 — 재성님: "미국 주요 일정 결과 발생 시 메인화면 속보칸에 띄울 것
//   (예: 미국 CPI 결과 발표 → 한 줄 요약해서 일반 뉴스처럼). 관련주는 없어도 됨"
//
// 원래 속보는 "관련 종목이 있는 기사"만 올라가서, 미국 물가·고용·금리 결과 같은 큰 소식이 빠졌습니다.
// 아래 함수가 "지금 들어온 제목이 미국 지표 결과인지"를 글자만 보고 판단합니다(AI를 부르지 않아 비용 0원).
//   ① 미국 지표가 나오는 시간대일 것(한국 시각)
//        · 밤 21:25 ~ 00:40 — 물가·고용·성장률 등(미국 동부 8:30·10:00 발표)
//        · 새벽 02:55 ~ 05:40 — 기준금리 결정과 연준 의장 기자회견(미국 동부 14:00·14:30)
//   ② 제목에 지표 이름이 있을 것(CPI·고용·FOMC …)
//   ③ 제목에 결과가 있을 것(숫자 % 나 "동결·인하·인상")
//   ④ 발표 전 예고 기사("앞두고", "대기")는 뺌
// 같은 지표는 하룻밤에 1건만 올립니다(금리 결정은 결정 1건 + 기자회견 1건) — app/api/telegram-ingest/route.js
const ECON_KINDS = [
  { kind: "fomc", label: "미국 기준금리", re: /FOMC|연준|Fed\b|파월|美\s*기준금리|미국\s*기준금리/i, max: 2, dawn: true },
  { kind: "cpi", label: "미국 소비자물가", re: /CPI|소비자물가/i, max: 1 },
  { kind: "pce", label: "미국 개인소비지출 물가", re: /PCE|개인소비지출/i, max: 1 },
  { kind: "ppi", label: "미국 생산자물가", re: /PPI|생산자물가/i, max: 1 },
  { kind: "jobs", label: "미국 고용", re: /비농업|고용보고서|실업률|신규\s*고용|고용\s*\d/i, max: 1 },
  { kind: "claims", label: "미국 실업수당", re: /실업수당/i, max: 1 },
  { kind: "gdp", label: "미국 성장률", re: /GDP|성장률/i, max: 1 },
  { kind: "retail", label: "미국 소매판매", re: /소매판매/i, max: 1 },
  { kind: "ism", label: "미국 제조업·서비스업 지수", re: /ISM|PMI/i, max: 1 },
];
const ECON_RESULT = /\d+(\.\d+)?\s*(%|％|퍼센트|만\s*(명|건|개)|bp|bp)|동결|인하|인상/i;
const ECON_PREVIEW = /앞두고|앞둔|대기|관망|경계|발표\s*예정|D-\d|이번\s*주|내일|오늘\s*밤|전망은|주목/;
const ECON_NOT_US = /한국|국내|한은|한국은행|금통위|중국|中|일본|日|유로존|ECB|영국|독일|통계청|BOJ|BOE/;
const ECON_US = /美|미국|미\s|뉴욕|연준|FOMC|Fed\b|파월|\bUS\b/i;

export function econResultOf(title, nowMs = Date.now()) {
  const t = String(title || "");
  if (t.length < 6 || t.length > 120) return null;
  const k = new Date(nowMs + 9 * 3600 * 1000);
  const mins = k.getUTCHours() * 60 + k.getUTCMinutes();
  const night = mins >= 21 * 60 + 25 || mins <= 40;
  const dawn = mins >= 2 * 60 + 55 && mins <= 5 * 60 + 40;
  if (!night && !dawn) return null;
  if (ECON_PREVIEW.test(t) || ECON_NOT_US.test(t)) return null;
  if (!ECON_RESULT.test(t)) return null;
  for (const e of ECON_KINDS) {
    if (!e.re.test(t)) continue;
    if (e.dawn ? !dawn : !night) continue;
    // 금리 결정 말고는 "미국" 표시가 제목에 있어야 함(다른 나라 지표·기업 기사와 헷갈리지 않게)
    if (e.kind !== "fomc" && !ECON_US.test(t)) continue;
    // 같은 밤을 하나로 묶는 날짜(자정을 넘겨도 같은 묶음) — 한국 시각 정오 기준으로 자름
    const night0 = new Date(nowMs + 9 * 3600 * 1000 - 12 * 3600 * 1000).toISOString().slice(0, 10);
    return { kind: e.kind, label: e.label, max: e.max, slot: `${e.kind}:${night0}` };
  }
  return null;
}
