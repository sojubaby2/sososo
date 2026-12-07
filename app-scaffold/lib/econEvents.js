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
    ...FOMC.map((d) => ({ key: `fomc-${d}`, ts: fromEt(d, "14:00"), country: "US", title: "미국 기준금리 결정 (FOMC)", level: 3, note: "30분 뒤 연준 의장 기자회견" })),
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
