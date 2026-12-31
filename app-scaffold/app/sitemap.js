// app/sitemap.js
//
// [2026-10-01 추가] 이 파일 하나가 https://newsmeme.co.kr/sitemap.xml 주소를
// 만들어 줍니다. 사이트맵은 "우리 사이트에는 이런 페이지들이 있습니다"라고
// 검색엔진에 건네주는 목차입니다.
//
// 왜 필요한가: 검색엔진은 링크를 타고 다니며 페이지를 찾는데, 칼럼이 100편쯤
// 되면 전부 찾아내는 데 시간이 오래 걸리고 일부는 영영 못 찾기도 합니다.
// 목차를 직접 건네주면 훨씬 빨리, 빠짐없이 등록됩니다.
//
// 좋은 점 하나: 칼럼 목록(lib/allBlogPosts)을 그대로 읽어오기 때문에,
// 앞으로 칼럼을 더 써서 추가하면 이 파일은 손대지 않아도 사이트맵에 자동으로
// 들어갑니다.
//
// [2026-10-14 변경] 새로 만든 문서 페이지 세 개(용어사전·자주 묻는 질문·
// 면책조항)를 목록에 추가했습니다. 애드센스 심사에서 "가치 없는 콘텐츠"
// 판정을 받은 뒤, 사람이 쓴 설명 페이지를 늘리면서 함께 등록한 것입니다.
//
// 만든 뒤 할 일(한 번만 하면 됩니다):
//  · 네이버 서치어드바이저 → 요청 → 사이트맵 제출 → sitemap.xml
//  · 구글 서치콘솔 → Sitemaps → https://newsmeme.co.kr/sitemap.xml

import { blogPosts } from "../lib/allBlogPosts";
import { allStockCodes } from "../lib/stockDirectory";
import { getMarketDates } from "../lib/marketDay";
import { SHOW_PRICES } from "../lib/priceMode"; // [2026-12-07] 시세 끄기
import { briefs } from "../lib/briefs"; // [2026-12-09] 직접 쓴 브리핑
import { allUsThemeSlugs } from "../lib/usThemePages"; // [2026-12-31] 미국 테마 전용 페이지
import { allThemeSlugs } from "../lib/themeSlug"; // [2026-12-04] 테마별 전용 페이지

const SITE_URL = "https://newsmeme.co.kr";

// 칼럼에 적힌 날짜 문자열("2026-09-27")을 날짜로 바꿉니다. 혹시 날짜가
// 비었거나 형식이 깨진 글이 섞여 있어도 사이트맵 전체가 망가지면 안 되므로,
// 이상하면 조용히 오늘 날짜로 대체합니다.
function safeDate(value) {
  const parsed = value ? new Date(value) : null;
  return parsed && !Number.isNaN(parsed.getTime()) ? parsed : new Date();
}

// [2026-10-27] 장 마감 정리 날짜 목록(저장소 읽기)이 들어가서 요청 때 만듭니다.
// 날짜 목록 자체는 lib/marketDay.js가 1시간 저장해 둔 것을 씁니다.
export const dynamic = "force-dynamic";

export default async function sitemap() {
  const now = new Date();

  // 고정 페이지들.
  // changeFrequency(내용이 얼마나 자주 바뀌는지)와 priority(사이트 안에서의
  // 중요도, 0~1)는 검색엔진에 주는 참고값입니다. 뉴스가 계속 올라오는 첫
  // 화면과 패턴검색을 높게, 거의 안 바뀌는 약관·개인정보 안내를 낮게 뒀습니다.
  // /health와 /admin은 내부용이라 일부러 뺐습니다(robots.js에서도 막아둠).
  // [2026-12-07] 시세를 끈 동안에는 쉬는 화면(패턴검색·종목 분석기·밤사이 미국·장 마감·장전 브리핑)을 목록에서 뺍니다.
  const PRICE_ONLY = ["/patterns", "/analyzer", "/overnight", "/market"]; // [2026-12-09] /briefing은 직접 쓴 브리핑으로 다시 열어서 뺌
  const staticPagesAll = [
    { path: "", changeFrequency: "hourly", priority: 1.0 },
    { path: "/patterns", changeFrequency: "daily", priority: 0.9 },
    { path: "/analyzer", changeFrequency: "weekly", priority: 0.8 }, // [2026-11-14] 내 종목 분석기
    { path: "/earnings", changeFrequency: "daily", priority: 0.9 }, // [2026-11-15] 실적 캘린더
    { path: "/overnight", changeFrequency: "daily", priority: 0.8 }, // [2026-11-15] 내일 장 미리 보기
    { path: "/themes", changeFrequency: "daily", priority: 0.8 },
    { path: "/blog", changeFrequency: "daily", priority: 0.8 },
    { path: "/guide", changeFrequency: "monthly", priority: 0.6 },
    // [2026-10-14 추가] 아래 세 페이지는 읽을거리가 들어 있어서 가이드와
    // 비슷한 수준으로 뒀습니다. 용어사전은 "숏스퀴즈 뜻" 같은 검색으로
    // 들어오는 길이 되므로 조금 더 높게 잡았습니다.
    { path: "/glossary", changeFrequency: "monthly", priority: 0.7 },
    { path: "/faq", changeFrequency: "monthly", priority: 0.6 },
    // [2026-10-26 추가] 공모주 일정 — DART에서 3시간마다 자동 갱신
    { path: "/ipo", changeFrequency: "daily", priority: 0.8 },
    // [2026-10-27 추가] 날짜별 장 마감 정리 목록
    { path: "/market", changeFrequency: "daily", priority: 0.8 },
    // [2026-10-29 추가] 매일 아침 장전 브리핑
    { path: "/briefing", changeFrequency: "daily", priority: 0.8 },
    // [2026-10-27 추가] 공시 일정·주요 공시(30분마다 갱신)
    { path: "/disclosure", changeFrequency: "hourly", priority: 0.8 },
    // [2026-12-07 추가] 내부자 매매(임원·대주주 주식 변동)
    { path: "/insider", changeFrequency: "daily", priority: 0.8 },
    // [2026-12-07 추가] 경제 캘린더
    { path: "/calendar", changeFrequency: "daily", priority: 0.8 },
    { path: "/disclaimer", changeFrequency: "yearly", priority: 0.4 },
    { path: "/about", changeFrequency: "yearly", priority: 0.4 },
    { path: "/contact", changeFrequency: "yearly", priority: 0.4 },
    { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
    { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  ];
  const staticPages = staticPagesAll.filter((p) => SHOW_PRICES || !PRICE_ONLY.includes(p.path)).map((page) => ({
    url: `${SITE_URL}${page.path}`,
    lastModified: now,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  // 칼럼 전체(앞으로 늘어나는 것 포함). 한 번 쓰면 내용이 거의 안 바뀌므로
  // changeFrequency는 monthly로 두고, lastModified에는 글에 적힌 작성일을
  // 그대로 넣습니다.
  const columnPages = blogPosts.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: safeDate(post.date),
    changeFrequency: "monthly",
    priority: 0.7,
  }));

  // [2026-10-27 추가] 종목별 페이지 — 테마 자료에 있는 종목(약 1,100개).
  // 시세·속보가 계속 바뀌므로 daily. 검색엔진이 "○○ 주가" 검색으로 들어오는 입구입니다.
  const stockPages = allStockCodes().map((code) => ({
    url: `${SITE_URL}/stock/${code}`,
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.6,
  }));

  // [2026-10-27 추가] 날짜별 장 마감 정리 — 최근 60거래일. 한 번 지난 날짜는 내용이 안 바뀜.
  // 날짜 목록은 1시간 저장본(lib/marketDay.js)을 쓰고, 못 읽으면 이 부분만 빠집니다.
  let marketPages = [];
  try {
    const dates = SHOW_PRICES ? (await getMarketDates()).slice(1).slice(-60) : [];
    marketPages = dates.map((d) => ({
      url: `${SITE_URL}/market/${d}`,
      lastModified: safeDate(`${d}T18:00:00+09:00`),
      changeFrequency: "monthly",
      priority: 0.6,
    }));
  } catch {
    marketPages = [];
  }

  // [2026-12-04 추가] 테마별 전용 페이지(/themes/로봇 등 250개) — "○○ 관련주·테마주" 검색으로 들어오는 입구.
  // 한글 주소는 사이트맵에 넣을 때 %로 바꿔 적어야 해서 encodeURI를 거칩니다.
  const themePages = allThemeSlugs().map((slug) => ({
    url: encodeURI(`${SITE_URL}/themes/${slug}`),
    lastModified: now,
    changeFrequency: "daily",
    priority: 0.8,
  }));

  // [2026-12-31 추가] 미국 테마 전용 페이지(/themes/us/…)와 그 목차
  const usThemePages = ["", ...allUsThemeSlugs().map((s) => `/${s}`)].map((s) => ({
    url: encodeURI(`${SITE_URL}/themes/us${s}`),
    lastModified: now,
    changeFrequency: "weekly",
    priority: 0.7,
  }));

  // [2026-12-09 추가] 직접 쓴 브리핑(lib/briefs.js) — 시세를 끈 동안에만
  const briefPages = SHOW_PRICES
    ? []
    : briefs.map((b) => ({ url: `${SITE_URL}/briefing/${b.slug}`, lastModified: new Date(`${b.date}T07:00:00Z`), changeFrequency: "yearly", priority: 0.7 }));

  return [...staticPages, ...columnPages, ...themePages, ...usThemePages, ...marketPages, ...briefPages, ...stockPages];
}
