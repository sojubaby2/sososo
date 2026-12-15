// app/themes/page.js  (관련주·테마주 모음 — 서버 쪽. 예전 이름: 테마별 종목정리)
//
// [2026-10-14 변경] 이 페이지는 홈·패턴검색만큼 심각하진 않았습니다. 테마
// 목록 자체가 코드 안에 들어 있는 고정 데이터라, 크롤러도 테마 이름 146개는
// 볼 수 있었습니다. 다만 두 가지가 비어 보였습니다.
//   ① 종목 표가 "지금 펼쳐져 있는 테마" 하나만 HTML에 담겼습니다.
//   ② 등락률이 전부 "—"로 나왔습니다(숫자는 브라우저가 나중에 불러옴).
//   ③ 이 페이지가 무엇인지 설명하는 글이 한 줄도 없었습니다.
//
// 그래서 화면 코드는 app/themes/ThemesClient.js로 옮기고, 이 파일에서는
// 검색엔진용 제목·설명(metadata)만 붙입니다. 설명 글과 전체 테마 목록은
// ThemesClient.js 안에 고정 글로 넣어뒀습니다 — 고정 글이라 서버가 보내는
// 첫 HTML에 그대로 담깁니다.
//
// 등락률 숫자는 그대로 브라우저가 불러옵니다. 숫자는 검색 노출에 중요하지
// 않고, 매번 서버에서 계산하면 비용만 늘기 때문입니다.
//
// [2026-12-15 변경] 재성님: "네이버에 '관련주 모음' '테마주 모음' 검색했을 때 뉴스매매 뜨게 하려면?" → "ㅇㅇ 해줘"
//   사이트 어디에도 그 말이 제목으로 들어간 페이지가 없어서 검색 후보에 오를 수가 없었습니다.
//   ① 제목·설명에 "관련주 모음 · 테마주 모음"을 그대로 넣고, 테마·종목 수를 실제 자료에서 세어 붙입니다(숫자는 자동으로 바뀜).
//   ② 검색엔진이 읽는 "자주 묻는 질문" 자료(FAQPage)를 붙입니다. 같은 질문·답이 화면 아래쪽에도 그대로 보입니다
//      (화면에 없는 내용을 검색엔진에만 주면 안 되므로 lib/themesFaq.js 한 곳에서 같이 씁니다).
//   ③ 메뉴 이름도 "관련주·테마주 모음"으로 맞췄습니다(lib/siteMenu.js).

import ThemesClient from "./ThemesClient";
import themeRows from "../../lib/themeData.json";
import { THEMES_FAQ } from "../../lib/themesFaq";

const SITE_URL = "https://newsmeme.co.kr";
const THEME_COUNT = new Set(themeRows.map((r) => r.theme)).size;
const STOCK_COUNT = new Set(themeRows.map((r) => r.code)).size;
const STOCK_TEXT = STOCK_COUNT.toLocaleString("ko-KR");

const TITLE = `관련주 모음 · 테마주 모음 — ${THEME_COUNT}개 테마 ${STOCK_TEXT}종목 정리 | 뉴스매매`;
const DESCRIPTION = `반도체·2차전지·로봇·바이오·방산 등 ${THEME_COUNT}개 테마의 관련주와 테마주 ${STOCK_TEXT}종목을 한곳에 모았습니다. 테마 이름으로 검색하면 관련주 목록과 오늘 나온 속보를 바로 볼 수 있습니다. 회원가입 없이 무료.`;

export const metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: ["관련주 모음", "테마주 모음", "관련주", "테마주", "관련주 정리", "테마주 정리", "테마별 종목", "주식 테마", "대장주", "수혜주"],
  alternates: { canonical: `${SITE_URL}/themes` },
  openGraph: { title: TITLE, description: DESCRIPTION, url: `${SITE_URL}/themes`, type: "website", siteName: "뉴스매매", locale: "ko_KR" },
};

const jsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "관련주 모음 · 테마주 모음",
    description: DESCRIPTION,
    url: `${SITE_URL}/themes`,
    inLanguage: "ko",
    isPartOf: { "@type": "WebSite", name: "뉴스매매", url: SITE_URL },
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: THEMES_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  },
];

export default function ThemesPage() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <ThemesClient />
    </>
  );
}
