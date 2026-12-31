import "./globals.css";
// [2026-11-04 추가] Bklit UI 그래프용 꾸미기 설정(app/bklit.css)
import "./bklit.css";
// [2026-11-04 추가] 움직임·색감 강화(app/fx.css) — 이 줄을 지우면 예전 꾸밈으로 돌아감
import "./fx.css";
// [2026-11-04 추가] 사이트 전체 움직임 효과(Motion·Anime.js) — components/MotionFX.js
import MotionFX from "../components/MotionFX";
import SiteFooterNav from "../components/SiteFooterNav";
// [2026-10-26 추가] 종목을 누르면 뜨는 일봉 차트 창 — 모든 페이지에서 쓰도록 여기 한 번만 달아 둠
import StockChartModal from "../components/StockChartModal";
import NoDrag from "../components/NoDrag";
// [2026-10-27 추가] 휴대폰 전용 맨 아래 탭 줄(속보·시장·관심·일정·전체). PC에서는 안 보임.
import MobileTabBar from "../components/MobileTabBar";
// [2026-12-08] 홈 화면에 앱으로 설치 — 작은 도우미(public/sw.js) 등록
import { AppHelper } from "../components/AppInstall";
// [2026-10-28 추가] 구글 앵커 광고가 뜨면 탭 줄·머리띠를 비켜 줌
import AnchorAdSpacer from "../components/AnchorAdSpacer";
import VignetteGuard from "../components/VignetteGuard";
import SideAds from "../components/SideAds";
// [2026-12-18 추가] 광고 코드를 화면이 다 그려진 뒤에 불러옴 — 홈에서 앵커·전면 광고가 사라지던 문제(components/AdsenseLoader.js)
import AdsenseLoader from "../components/AdsenseLoader";
// [2026-10-29 추가] 종목 검색 창 — 위 메뉴줄 돋보기·홈 검색창·"/" 키로 열림(components/StockSearch.js)
import StockSearch from "../components/StockSearch";
import NavProgress from "../components/NavProgress";
import { Suspense } from "react";

const SITE_URL = "https://newsmeme.co.kr";
// [2026-11-19 변경] 재성님: 네이버에 "뉴스매매"를 검색했을 때 "회원가입 없고 완전 무료" 같은 멘트가 보였으면.
//   네이버·구글 검색 결과의 파란 제목과 그 아래 회색 설명은 아래 두 줄에서 나옵니다.
//   (검색 로봇이 다시 다녀간 뒤에 바뀌므로 며칠~2주쯤 걸릴 수 있음)
//   이전: "뉴스매매 — 실시간 뉴스 속보와 관련주 매칭" / "실시간 주식 속보와 관련주를 한눈에 보고, 빠르게 시장에 대응하세요."
// [2026-11-21 변경] 재성님: 네이버에 "주식속보", "주식속보사이트"를 검색했을 때 뉴스매매가 뜨게.
//   네이버는 제목·설명에 검색어가 그대로 들어 있는 사이트를 먼저 봅니다. 그래서 "주식 속보 사이트"라는 말을
//   제목 앞쪽과 설명 첫머리에 넣었습니다(회원가입 없이 무료 문구는 그대로 유지).
//   ※ 이것만으로 순위가 보장되지는 않습니다 — 검색 로봇이 다시 읽어 가야 하고, 다른 사이트와의 경쟁도 있습니다.
//   이전(11-19): "뉴스매매 — 회원가입 없이 무료로 보는 실시간 주식 속보·관련주"
// [2026-11-30] 재성님: 네이버에 "뉴스매매"·"주식속보"는 뜨는데 "주식뉴스"는 안 뜸 → 제목·설명에 "주식 뉴스"를 넣음
// [2026-12-31] 구글 결과에서 제목 끝("회원가입 없이 …")이 잘려서, 그 자리에 많이 찾는 말 "관련주·테마주"를 넣음(무료 안내는 바로 아래 설명 줄에 그대로 있음)
const TITLE = "뉴스매매 — 실시간 주식 뉴스·주식 속보 사이트 | 관련주·테마주";
const DESCRIPTION = "실시간 주식 뉴스·주식 속보 사이트 뉴스매매. 회원가입 없이 완전 무료로 오늘의 주식 뉴스와 관련주, 테마별 종목, 장전 브리핑, 장 마감 브리핑을 앱 설치 없이 바로 보세요.";
// 검색엔진에 "이 사이트가 무엇인지" 알려 주는 표(구조화 자료). 화면에는 안 보입니다.
const SITE_JSONLD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "뉴스매매",
  alternateName: ["뉴스매매 주식 속보", "주식 속보 사이트 뉴스매매", "newsmeme"],
  url: SITE_URL,
  inLanguage: "ko-KR",
  description: DESCRIPTION,
  keywords: "주식 뉴스, 주식뉴스, 실시간 주식 뉴스, 주식 속보, 주식속보, 주식 속보 사이트, 실시간 주식 속보, 관련주, 테마주, 장전 브리핑, 장 마감 브리핑",
  isAccessibleForFree: true,
};
// [2026-11-30 추가] 재성님: 네이버 검색 결과 아래에 뜨는 메뉴를
//   "실시간 뉴스속보, 장전 브리핑, 테마별종목정리, 종목분석기, 공모주, 차트가이드"로 바꾸고 싶음
//   → 그 줄은 네이버가 알아서 고르는 것이라 직접 정할 수는 없습니다. 대신 "이 사이트의 대표 메뉴는 이 여섯 개"라고
//     검색엔진에 알려 주는 표를 넣었습니다(화면에는 안 보임). 골라 줄지는 네이버가 정합니다.
const NAV_JSONLD = {
  "@context": "https://schema.org",
  "@type": "ItemList",
  name: "뉴스매매 대표 메뉴",
  itemListElement: [
    ["실시간 뉴스 속보", "/"],
    ["장전 브리핑", "/briefing"],
    ["관련주·테마주 모음", "/themes"],
    ["종목 분석기", "/analyzer"],
    ["공모주", "/ipo"],
    ["차트 가이드", "/guide"],
  ].map(([name, path], i) => ({ "@type": "SiteNavigationElement", position: i + 1, name, url: `${SITE_URL}${path}` })),
};

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["주식 뉴스", "주식뉴스", "실시간 주식 뉴스", "주식 속보", "주식속보", "주식 속보 사이트", "실시간 주식 속보", "관련주", "테마주", "장전 브리핑", "장 마감 브리핑", "뉴스매매"],
  manifest: "/manifest.json",
  // [2026-12-08 추가] 아이폰에서 홈 화면에 추가했을 때 주소창 없이 앱처럼 열리게
  appleWebApp: { capable: true, title: "뉴스매매", statusBarStyle: "default" },
  // [2026-11-19 변경] 아이콘 새로 만듦(검은 바탕 + 흰 "뉴" + 빨간 실시간 점) — 재성님: "아이콘 같은 거 좀 만들고".
  //   네이버 검색 결과 왼쪽의 작은 그림은 favicon.ico를 가져다 쓰므로 그 파일도 새로 넣었습니다(public/favicon.ico).
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icon-192.png", type: "image/png", sizes: "192x192" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico",
    apple: "/apple-touch-icon.png",
  },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
    siteName: "뉴스매매",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: "뉴스매매" }],
    locale: "ko_KR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/og-image.png"],
  },

  // [2026-10-04 추가] 네이버 검색 등록(서치어드바이저) 소유확인용 표시입니다.
  //
  // 네이버에 사이트를 등록하려면 "이 사이트가 정말 당신 것인지" 확인하는
  // 절차를 거쳐야 하는데, 그 방법 중 하나가 네이버가 준 문자열을 사이트
  // 페이지 안에 적어두는 것입니다. 네이버 로봇이 들어와서 이 문자열이
  // 보이면 소유자로 인정합니다.
  //
  // 아래 한 줄이 실제 페이지에서는 이렇게 나옵니다:
  //   <meta name="naver-site-verification" content="0ac4e1..." />
  //
  // 주의: 소유확인이 끝난 뒤에도 이 줄은 지우면 안 됩니다. 네이버가 주기적으로
  // 다시 확인하는데, 그때 없으면 등록이 풀립니다.
  //
  // 구글(서치콘솔)은 이 방식 대신 도메인 DNS에 TXT 레코드를 넣는 방식으로
  // 2026-10-04에 소유확인을 마쳤습니다(가비아 DNS 설정). 그래서 구글용
  // 문자열은 여기에 없습니다.
  verification: {
    other: {
      "naver-site-verification": "0ac4e1d1e04d729f4573b9f69a8e1b89b6b3fa4f",
      // [2026-12-18] 애드센스 사이트 소유 확인 표시 — 광고 코드를 늦게 불러오게 바꾸면서(components/AdsenseLoader.js) 확인용으로 남김
      "google-adsense-account": "ca-pub-1329092235174593",
    },
  },
};

// [2026-09-07 변경] width/initialScale이 빠져 있었음 — themeColor만 지정된
// viewport export가 Next.js의 기본 "width=device-width, initial-scale=1"
// 메타 태그를 밀어내면서, 모바일에서 실제 화면 폭 기준으로 반응형 CSS(작은
// 화면용 @media 규칙들)가 제대로 안 먹히고 화면 비율이 깨지는 원인이었음.
// 명시적으로 다시 넣어줌.
export const viewport = {
  width: "device-width",
  initialScale: 1,
  // [2026-10-19 변경] 휴대폰에서 브라우저 주소창 색입니다. 사이트 색을
  // 남색으로 바꾸면서 같이 맞췄습니다(주황으로 두면 주소창만 따로 놀았음).
  // [2026-10-26 변경] 어두운 터미널 디자인으로 바꾸면서 주소창 색도 거의 검정으로.
  themeColor: "#fbfbf9", // [2026-10-26] 기본 화면을 밝게 바꾸면서 휴대폰 주소창 색도 밝게
};

// [2026-10-26] 글꼴 교체: Noto Serif KR(제목)·Noto Sans KR(본문)·Roboto Mono(숫자)
// → IBM Plex Sans KR(제목·본문 하나로) + IBM Plex Mono(숫자).
// 어두운 터미널 화면에 맞는 단단한 글꼴이고, 숫자 자릿수가 딱딱 맞습니다.
export default function RootLayout({ children }) {
  return (
    // [2026-10-26 변경] 기본 화면을 밝은 화면으로 — 재성님: "밝은 화면이 더 나은 것 같다, 기본을 밝게 하자"
    //   처음부터 data-theme="light"를 붙여서 내보내고, 어두운 화면을 골라 둔 사람만
    //   아래 짧은 코드가 화면 뜨기 전에 떼어 냅니다.
    // suppressHydrationWarning: 그 짧은 코드가 data-theme을 바꿀 수 있으므로
    // "서버가 그린 것과 다르다"는 경고를 이 한 줄(html 태그)에 한해서만 끕니다.
    <html lang="ko" data-theme="light" suppressHydrationWarning>
      <head>
        {/* [2026-10-26 추가] 밝은/어두운 화면 기억값을 화면이 그려지기 "전에" 적용 —
            이게 없으면 어두운 화면을 고른 사람도 페이지를 열 때마다 잠깐 하얗게
            번쩍였다가 바뀝니다. (components/ThemeToggle.js 참고) */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('nm-theme')==='dark')document.documentElement.removeAttribute('data-theme')}catch(e){}",
          }}
        />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap"
          rel="stylesheet"
        />
        {/* [2026-12-18] 애드센스 광고 코드는 여기(head)에 직접 넣지 않고 화면이 다 그려진 뒤에 불러옵니다 → 아래 <AdsenseLoader />.
            여기서 바로 불러오면 홈 화면에서 구글이 끼워 넣은 자동 광고 칸(앵커·전면 광고)이 지워졌습니다. 설명은 components/AdsenseLoader.js */}
      </head>
      <body>
        {/* [2026-11-21] 검색엔진용 사이트 소개 표(화면에는 안 보임) */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(SITE_JSONLD) }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(NAV_JSONLD) }} />
        {children}
        <SiteFooterNav />
        <StockChartModal />
        {/* [2026-10-29] 종목 검색 창 (components/StockSearch.js) */}
        <StockSearch />
        {/* [2026-10-27] 드래그 방지 (components/NoDrag.js) */}
        <NoDrag />
        <MotionFX />
        {/* [2026-11-17] 링크를 누르는 즉시 맨 위에 뜨는 진행 막대 (components/NavProgress.js) */}
        <Suspense fallback={null}>
          <NavProgress />
        </Suspense>
        {/* [2026-10-27] 휴대폰 전용 맨 아래 탭 줄 (components/MobileTabBar.js) */}
        <MobileTabBar />
        {/* [2026-12-08] 홈 화면 설치·휴대폰 알림용 도우미 등록(화면에는 안 보임) */}
        <AppHelper />
        {/* [2026-10-28] 앵커 광고와 겹치지 않게 (components/AnchorAdSpacer.js) */}
        <AnchorAdSpacer />
        {/* [2026-10-28] 전면 광고는 "테마별 종목정리" 메뉴에서만 (components/VignetteGuard.js) */}
        <VignetteGuard />
        {/* [2026-12-18] 애드센스 광고 코드 불러오기 — 화면이 다 그려진 뒤에 (components/AdsenseLoader.js) */}
        <AdsenseLoader />
        {/* [2026-10-28] PC 화면 양옆 빈자리 광고 (components/SideAds.js) — 구글 자동 사이드 레일 대신 */}
        <SideAds />
      </body>
    </html>
  );
}
