// lib/siteMenu.js
//
// [2026-10-27 신설] 사이트 메뉴 목록을 한 곳에 모았습니다.
//
// 예전에는 메뉴 목록이 components/Header.js 안에만 있었습니다. 이제 휴대폰 화면에는
// 맨 아래 탭 줄(components/MobileTabBar.js)의 "전체" 창에도 같은 메뉴가 나와서,
// 두 곳이 같은 목록을 보도록 여기로 옮겼습니다.
//
// ★ 메뉴를 더하거나 빼거나 이름을 바꾸려면 아래 MENU만 고치면 됩니다.
//   PC 위쪽 메뉴 줄과 휴대폰 "전체" 창이 함께 바뀝니다.
//   external: true 면 새 창으로 열리는 바깥 링크입니다.
//   icon: 휴대폰 "전체" 창에 그려지는 그림 이름(components/MobileTabBar.js의 ICONS에 있는 이름)
//   vignette: true 면 이 메뉴를 누를 때 구글 "전면 광고(비넷)"가 뜰 수 있습니다.
//     [2026-10-28] 재성님: "메뉴중 테마별 종목정리를 누르면 팝업광고 뜨게 해줘"
//     → 사이트가 직접 띄우는 팝업 광고는 애드센스 정책 위반이라, 구글 공식 전면 광고를 이 메뉴에서만 허용합니다.
//     다른 링크는 전부 막아 둡니다(components/VignetteGuard.js). 다른 메뉴에도 켜려면 그 줄에 vignette: true 를 붙이면 됩니다.
//     ★ 실제로 뜨게 하려면 애드센스 → 광고 → 사이트 설정(연필) → "전면 광고" 켜기가 필요합니다.
//       구글이 정한 횟수 제한이 있어서 누를 때마다 뜨지는 않습니다.

// [2026-10-29 추가] live: true → PC 메뉴에 깜빡이는 빨간 점(실시간), badge: "글자" → 메뉴 옆 작은 꼬리표
//   재성님: "이 메뉴들이 눈에 너무 안띄어" → PC 위 메뉴에 그림·꼬리표를 붙여 눈에 띄게(components/Header.js)
//   ★ 꼬리표를 없애려면 그 줄의 badge: "..." 를 지우면 됩니다.
//   pc: PC 위 메뉴 줄에서만 쓰는 짧은 이름(메뉴가 9개라 한 줄에 들어가게). 없으면 label을 씀.
import { SHOW_PRICES } from "./priceMode";

// [2026-12-07] 시세를 끈 동안(lib/priceMode.js) 가격으로 만드는 메뉴는 숨깁니다.
//   재성님: "패턴검색은 아예 없애버려야겠네 / 종목 분석기도 그렇고" + 장전·장 마감 브리핑(야후·네이버·거래소 숫자로 만든 글)
//   메뉴 줄 자체는 지우지 않았습니다 — SHOW_PRICES를 true로 되돌리면 그대로 다시 나옵니다.
// [2026-12-09] "/briefing"은 목록에서 뺐습니다 — 시세 없이 "직접 쓴 브리핑"(lib/briefs.js)으로 다시 열었기 때문.
const PRICE_ONLY_MENUS = ["/market", "/patterns", "/analyzer"];

const ALL_MENU = [
  // [2026-10-29 순서 변경] 재성님: "홈, 장전브리핑, 장마감 정리, 테마별 종목정리, 패턴검색, 공시일정, 공모주정보, 차트가이드, 칼럼"
  // [2026-11-23] 재성님: 네이버 검색 결과 아래에 뜨는 메뉴 이름을 "실시간 뉴스 속보 · 한국·미국 테마별 종목 · 장 마감 브리핑"으로
  //   → 네이버는 사이트 메뉴 글자를 그대로 가져가므로 메뉴 이름을 바꿨습니다.
  { href: "/", label: "실시간 뉴스 속보", short: "실시간 속보", icon: "zap", match: (p) => p === "/", live: true },
  // [2026-10-29 추가] 매일 아침 장전 브리핑(app/briefing, lib/premarket.js)
  // [2026-11-02] 고정 "NEW" 표시는 뺐습니다 — 대신 메뉴마다 그날 바뀐 내용을 작게 보여 줌(lib/navBadges.js, components/Header.js)
  // [2026-12-09] 재성님: "ㅇㅇ 브리핑이라고 만들고" — 시세를 끈 동안에는 장전·장마감을 한 메뉴 "브리핑"으로
  { href: "/briefing", label: SHOW_PRICES ? "장전 브리핑" : "브리핑", short: SHOW_PRICES ? "장전 브리핑" : "브리핑", icon: "sunrise" },
  { href: "/market", label: "장 마감 브리핑", short: "장 마감 브리핑", icon: "bars" },
  // [2026-11-30] 재성님: 네이버 검색 결과 아래 메뉴에 "테마별종목정리"로 나오게 → 이름을 다시 "테마별 종목정리"로(긴 이름은 네이버가 안 골라 줌)
  // [2026-12-15] 이름 변경: "테마별 종목정리" → "관련주·테마주 모음" — 재성님: 네이버 "관련주 모음" "테마주 모음" 검색에 뜨게
  { href: "/themes", label: "관련주·테마주 모음", short: "테마주 모음", icon: "layers", vignette: true, hot: true }, // [2026-12-15] hot: 메뉴 옆 빨간 "HOT" 딱지 — 재성님: "관련주·테마주 모음 메뉴 옆에 HOT 표시 붙여줘"
  { href: "/patterns", label: "패턴검색", short: "패턴검색", icon: "candle" },
  // [2026-11-14 추가] 내 종목 분석기(app/analyzer) — 종목 + 내 평단가 → 손절·익절·물타기 기준
  { href: "/analyzer", label: "종목 분석기", short: "종목 분석기", icon: "target" },
  // [2026-10-27 추가] DART 공시 일정·주요 공시(app/disclosure)
  { href: "/disclosure", label: "공시 일정", short: "공시 일정", icon: "calendar" },
  // [2026-12-07 추가] 내부자 매매(app/insider) — 임원·대주주가 자기 회사 주식을 늘리거나 줄인 신고(DART)
  { href: "/insider", label: "내부자 매매", short: "내부자 매매", icon: "usercheck" },
  // [2026-11-15 추가] 실적 캘린더(app/earnings) — 분기 실적 발표일 + 영업이익 비교
  { href: "/earnings", label: "실적 캘린더", short: "실적 캘린더", icon: "calcheck" },
  // [2026-12-07 추가] 경제 캘린더(app/calendar) — 미국 금리·물가·고용, 한국은행 금리 발표 일정 + 트레이딩뷰 경제 지표 일정
  { href: "/calendar", label: "경제 캘린더", short: "경제 캘린더", icon: "calclock" },
  // [2026-10-26 변경] 바깥 DART 링크 → 우리 사이트 공모주 페이지(app/ipo, 3시간마다 자동 갱신)
  { href: "/ipo", label: "공모주 정보", pc: "공모주", short: "공모주", icon: "ticket" },
  { href: "/guide", label: "차트 가이드", short: "차트 가이드", icon: "line" },
  { href: "/blog", label: "칼럼", short: "칼럼", icon: "book" },
];

// [2026-12-18] 메뉴 누를 때 전면 광고 — 재성님: "넣어도 빠를 메뉴에 넣자"
//   처음엔 메뉴 전부에 켜려 했지만, 전면 광고가 뜨려면 메뉴를 누를 때 화면을 통째로 새로 불러와야 해서
//   무거운 화면은 느려집니다. 그래서 가볍고 미리 만들어 둔 화면만 켭니다(PC 위 메뉴 줄 + 휴대폰 "전체" 창).
//   · 켠 메뉴: 아래 VIGNETTE_MENUS + 원래 켜져 있던 "관련주·테마주 모음"
//   · 끈 메뉴: 실시간 뉴스 속보(홈 — 가장 무겁고 속보를 처음부터 다시 받음), 브리핑·내부자 매매(누를 때마다 서버에서 새로 만드는 화면)
//   "1분에 한 번"은 애드센스 설정값입니다(광고 → newsmeme.co.kr 수정 → 오버레이 형식 → 고급 설정 → 전면 광고 게재 빈도).
//   구글이 한 사람에게 그 간격까지만 띄우고, 띄울 광고가 없으면 안 뜹니다.
//   ★ 메뉴를 더 켜거나 끄려면 아래 목록에 주소를 넣거나 빼면 됩니다. 전부 끄려면 목록을 비우면 됩니다([]).
const VIGNETTE_MENUS = ["/disclosure", "/earnings", "/calendar", "/ipo", "/guide", "/blog"];
const withVignette = (list) => list.map((m) => (!m.external && VIGNETTE_MENUS.includes(m.href) ? { ...m, vignette: true } : m));

export const MENU = withVignette(SHOW_PRICES ? ALL_MENU : ALL_MENU.filter((m) => !PRICE_ONLY_MENUS.includes(m.href)));

// 맨 아래 작은 글씨 링크들(components/SiteFooterNav.js와 휴대폰 "전체" 창 아래쪽)
export const FOOTER_LINKS = [
  { href: "/about", label: "소개" },
  { href: "/blog", label: "칼럼" },
  { href: "/glossary", label: "용어사전" },
  { href: "/faq", label: "자주 묻는 질문" },
  { href: "/contact", label: "문의" },
  { href: "/disclaimer", label: "면책조항" },
  { href: "/privacy", label: "개인정보처리방침" },
  { href: "/terms", label: "이용약관" },
];

// 지금 주소(pathname)가 이 메뉴에 해당하는지
export function isMenuActive(m, pathname) {
  if (m.external) return false;
  return m.match ? m.match(pathname) : Boolean(pathname?.startsWith(m.href));
}
