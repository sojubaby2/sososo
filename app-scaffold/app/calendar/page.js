// app/calendar/page.js
//
// [2026-12-07 신설] 경제 캘린더 — 재성님: "6번을 이런 것처럼 주요 발표 같은 거 싹 넣을 수 있는지 확인"
//
// 화면 구성
//   1. 다음 주요 발표까지 남은 시간(미국 금리·물가·고용, 한국은행 금리, 만기일) — 직접 적어 둔 일정(lib/econEvents.js)
//   2. 꼭 챙길 발표(앞으로 90일)
//   3. 전 세계 경제 지표 일정 — 트레이딩뷰 경제 캘린더 위젯(예상·실제·이전 값까지)
//
// 왜 3번은 위젯인가: 지표의 "예상치"는 유료 자료라 우리가 직접 가질 수 없습니다. 트레이딩뷰는 자기 화면을
//   다른 사이트에 무료로 끼워 넣게 해 주므로(표시·링크 유지 조건), 그 화면을 그대로 보여 줍니다.
//   우리 서버는 그 숫자를 받지도 저장하지도 않습니다 → 비용 0, 약관 문제 없음.
//   대신 위젯 안의 모양(글씨·색·줄 배치)은 우리가 바꿀 수 없습니다.

import Link from "next/link";
import Header from "../../components/Header";
import AdSlot from "../../components/AdSlot";
import { NextEventCard, KeyEventList, TvEconCalendar } from "../../components/EconCalendar";
import { CalendarShare } from "../../components/BriefShare"; // [2026-12-30] "사진 공유" 단추

export const metadata = {
  title: "경제 캘린더 — 미국 금리(FOMC)·CPI·고용 발표 일정, 한국 시간 | 뉴스매매",
  description:
    "미국 기준금리(FOMC), 소비자물가(CPI), 고용보고서, 한국은행 금통위, 옵션 만기일까지. 주식 시장을 움직이는 경제 지표 발표 일정을 한국 시간으로 정리하고 다음 발표까지 남은 시간을 보여 줍니다.",
  alternates: { canonical: "/calendar" },
  openGraph: {
    title: "이번 주 증시를 흔들 발표는? — 경제 캘린더(한국 시간)",
    description: "미국 금리·물가·고용, 한국은행 금리, 옵션 만기일. 다음 발표까지 남은 시간과 예상·실제·이전 값.",
    type: "website",
    siteName: "뉴스매매",
    locale: "ko_KR",
  },
};

export default function CalendarPage() {
  return (
    <div>
      <Header />
      <main className="stock-page market-page ec-page">
        <div className="ec-titlebar">
          <h1 className="mk-title">경제 캘린더</h1>
          <CalendarShare />
        </div>
        <p className="stock-asof">국내 · 해외 주요 발표 일정 · 모든 시각은 한국 시간</p>

        <NextEventCard />

        <section className="panel stock-section">
          <h2 className="stock-h2">꼭 챙길 발표 (앞으로 90일)</h2>
          <KeyEventList days={90} />
          <p className="stock-text muted ec-foot">
            미국 금리·물가·고용, 한국은행 금리, 옵션 만기일만 골랐습니다. 종목별 일정은 <Link href="/disclosure">공시 일정</Link>,{" "}
            <Link href="/earnings">실적 캘린더</Link>, <Link href="/ipo">공모주</Link>에서 볼 수 있어요.
          </p>
        </section>

        <AdSlot />

        <section className="panel stock-section">
          <h2 className="stock-h2">전 세계 경제 지표 일정 · 예상 · 실제 · 이전</h2>
          <p className="stock-text muted ec-foot" style={{ marginTop: -4, marginBottom: 10 }}>
            한국 · 미국 · 중국 · 일본 · 유럽의 보통 이상 지표입니다. 표 위쪽 단추로 나라와 중요도를 바꿀 수 있어요.
          </p>
          <TvEconCalendar />
        </section>

        <p className="stock-disclaimer">
          미국 기준금리 결정 날짜는 미국 연준이 &quot;잠정&quot;이라고 밝힌 일정이고, 물가·고용 발표일은 미국 노동통계국, 한국은행 금리 결정일은
          한국은행이 공개한 일정입니다. 기관 사정으로 바뀔 수 있습니다. 아래 표의 예상·실제·이전 값은 트레이딩뷰가 제공하는 화면입니다. 투자
          권유가 아닌 참고 자료입니다.
        </p>
      </main>
    </div>
  );
}
