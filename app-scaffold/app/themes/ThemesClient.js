"use client";

// app/themes/ThemesClient.js
//
// [2026-10-14 분리] 원래 app/themes/page.js였던 화면 코드입니다. 동작은
// 예전과 완전히 동일하고, 아래 두 가지만 더해졌습니다.
//   ① 이 페이지가 무엇인지 설명하는 글(AboutThemesSection)
//   ② 전체 테마와 그 안의 종목을 한 번에 펼쳐볼 수 있는 목록(ThemeDirectory)
// 둘 다 고정 글이라 서버가 보내는 첫 HTML에 그대로 담깁니다 — 예전에는
// 종목 표가 "펼쳐진 테마" 하나만 HTML에 있어서, 검색엔진 입장에서는 테마
// 이름만 146개 나열된 페이지로 보였습니다.

import { Fragment, useEffect, useMemo, useState } from "react";
import { Search, ShieldAlert, TrendingUp, TrendingDown, Minus, CandlestickChart } from "lucide-react";
// [2026-10-26 추가] 종목 줄을 누르면 일봉 차트 창(components/StockChartModal.js)이 뜹니다
import { openStockChart } from "../../lib/openStockChart";
import Header from "../../components/Header";
import { getThemesGrouped, isPoliticalTheme } from "../../lib/themeData";
// [2026-11-17] 테마가 250개로 늘어 "분야별로 보기" 단추를 붙임 (lib/themeGroups.js)
import { THEME_GROUP_NAMES, groupOfTheme } from "../../lib/themeGroups";
import { loadThemeMomentum } from "../../lib/themeMomentumClient";
// [2026-11-18] 미국 테마 — 같은 화면에서 [한국 | 미국] 단추로 바꿔 보기. 미국 쪽 코드는 "미국"을 눌렀을 때만 내려받음.
import dynamic from "next/dynamic";
// [2026-12-04] 전체 테마 목록의 테마 이름을 테마별 전용 페이지(/themes/로봇 등)로 연결 — 검색엔진이 새 페이지를 찾아가는 길
import Link from "next/link";
import { themePath } from "../../lib/themeSlug";
import { SHOW_PRICES } from "../../lib/priceMode"; // [2026-12-07] 시세 끄기
import { THEMES_FAQ } from "../../lib/themesFaq"; // [2026-12-15] 자주 묻는 질문(검색엔진용 자료와 같은 글)
import ThemeTrendBoard from "../../components/ThemeTrendBoard"; // [2026-12-07] 요즘 뜨는 테마 순위(우리 속보로 만든 순위)
import AdSlot from "../../components/AdSlot"; // [2026-12-18] 광고 칸(번호는 lib/ads.js)
import { extractThemes } from "../../lib/todayBrief"; // 속보 한 건이 어느 테마인지(홈과 같은 규칙)
import { loadUsThemes, usThemesForKorean } from "../../lib/usThemesClient";
import { ThemeShare } from "../../components/BriefShare"; // [2026-12-30] 테마별 "사진 공유"
const UsThemesPanel = dynamic(() => import("./UsThemesPanel"), { ssr: false, loading: () => <p className="ec-empty">미국 테마를 불러오는 중…</p> });

// [2026-12-18] 이 화면 광고 자리 — 그동안 본문 광고가 하나도 없었습니다(휴대폰에서 화면 41장 길이).
//   · 휴대폰 테마 목록: 12번째·45번째 테마 앞(PC는 목록이 작은 창 안에서 따로 굴러가서 넣지 않음 — .m-only)
//   · 설명 글과 "전체 테마 목록" 사이 1개, "전체 테마 목록" 가운데 1개(PC·휴대폰 공통)
const THEME_LIST_ADS = [12, 45];
const THEMES = getThemesGrouped(); // [{ theme, stocks: [{theme,name,code,market}] }, ...]

// [2026-12-07] 시세를 끈 동안(lib/priceMode.js)에는 등락률 대신 "오늘 속보 N건"을 보여 줍니다(없으면 빈칸).
//   재성님: "등락률은 안 나오더라도 등락이 높은 순으로 배치가 가능한지?" → 순서만 등락률로 세워도 거래소 시세를
//   쓰는 것은 같아서(숫자를 숨길 뿐), 시세를 끈 동안에는 "오늘 속보가 많은 테마 순"으로 세웁니다.
function ChangeTag({ value }) {
  if (!SHOW_PRICES) {
    return typeof value === "number" && value > 0 ? (
      <span className="lp lp-news" title={`오늘 이 테마에 걸린 속보 ${value}건`}>
        속보 {value}
      </span>
    ) : null;
  }
  if (typeof value !== "number") return <span className="flat mono">—</span>;
  const isUp = value > 0, isDown = value < 0;
  const cls = isUp ? "up" : isDown ? "down" : "flat";
  const Icon = isUp ? TrendingUp : isDown ? TrendingDown : Minus;
  return (
    <span className={`mono ${cls}`} style={{ display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 600 }}>
      <Icon size={14} strokeWidth={2.5} />
      {isUp ? "+" : ""}
      {value.toFixed(1)}%
    </span>
  );
}

// [2026-10-14 추가] 이 페이지가 무엇인지, 테마를 어떻게 묶었는지 설명하는 글.
//
// 스타일은 globals.css에 새 클래스를 추가하는 대신 인라인으로 넣었습니다 —
// 기존 디자인 파일을 건드리지 않아야 다른 화면이 깨질 위험이 없기 때문입니다.
const aboutSectionStyle = {
  marginTop: 40,
  paddingTop: 28,
  borderTop: "1px solid var(--border)",
  maxWidth: 760,
  lineHeight: 1.75,
  fontSize: 14.5,
  color: "var(--ink-muted)",
};
const aboutH2Style = { fontSize: 19, fontWeight: 700, margin: "0 0 12px", color: "var(--ink)" };
const aboutH3Style = { fontSize: 15.5, fontWeight: 700, margin: "22px 0 8px", color: "var(--ink)" };
const aboutPStyle = { margin: "0 0 12px" };

function AboutThemesSection() {
  return (
    <section style={aboutSectionStyle}>
      {/* [2026-12-15] 재성님: 네이버 "관련주 모음" "테마주 모음" 검색 대비 — 그 말로 찾아온 사람이 바로 알아보게 제목과 첫 문단을 맞춤 */}
      <h2 style={aboutH2Style}>관련주 모음 · 테마주 모음은 무엇인가요</h2>
      <p style={aboutPStyle}>
        뉴스에 어떤 재료가 나왔을 때 &ldquo;그래서 관련주가 뭐지?&rdquo;를 매번 찾아보지 않아도 되도록, 테마 {THEMES.length}개와
        거기에 묶인 종목을 한곳에 모아 둔 페이지입니다. 테마 이름이나 종목 이름으로 검색하면 관련주 목록이 바로 나오고,
        테마를 누르면 그 테마에 오늘 어떤 속보가 나왔는지도 함께 볼 수 있습니다.
      </p>
      <p style={aboutPStyle}>
        증시에서 테마란 같은 재료에 함께 움직이는 종목들의 묶음을 말합니다. 반도체 장비, 2차전지 소재, 비만
        치료제처럼 사업 내용이 겹치는 경우가 대부분이고, 특정 사건이나 정책에 함께 노출되는 경우도 있습니다.
        이 페이지는 그 묶음을 테마 이름별로 정리해, 어떤 종목이 어디에 속하는지 한 번에 볼 수 있게 한 표입니다.
      </p>
      {SHOW_PRICES ? (
        <>
          <h3 style={aboutH3Style}>등락률은 어떤 숫자인가요</h3>
          <p style={aboutPStyle}>
            각 종목 옆의 숫자는 선택한 기간(1주일 또는 1개월) 동안의 누적 등락률입니다. 테마 이름 옆의 숫자는 그
            테마에 속한 종목들의 등락률을 모아 계산한 값으로, 테마 전체가 그 기간에 얼마나 움직였는지를 가늠하는
            용도입니다. 목록은 등락률이 높은 테마부터 위에 보이도록 정렬됩니다.
          </p>
        </>
      ) : (
        <>
          <h3 style={aboutH3Style}>테마 옆 &ldquo;속보&rdquo; 숫자는 무엇인가요</h3>
          <p style={aboutPStyle}>
            테마 이름 옆의 숫자는 오늘 그 테마로 분류된 속보가 몇 건 들어왔는지입니다. 목록은 오늘 속보가 많은
            테마부터 위에 보이도록 정렬되며, 주가의 오르내림과는 다른 기준입니다. 속보가 많다는 것은 그 테마가
            오늘 시장에서 자주 언급됐다는 뜻이지, 주가가 올랐다는 뜻은 아닙니다.
          </p>
        </>
      )}
      <h3 style={aboutH3Style}>테마에 묶였다는 것의 의미</h3>
      <p style={aboutPStyle}>
        어떤 종목이 테마에 들어 있다는 것은 그 재료와 사업적으로 연결될 여지가 있다는 뜻이지, 실적에 실제로
        반영된다는 보장이 아닙니다. 같은 테마 안에서도 매출의 대부분이 그 사업인 회사가 있는가 하면, 비중이
        매우 작은 회사도 함께 묶여 있습니다. 종목을 보실 때는 그 회사의 사업보고서에서 해당 사업의 실제 비중을
        확인하시는 편이 안전합니다.
      </p>
      <h3 style={aboutH3Style}>자주 묻는 질문</h3>
      {THEMES_FAQ.slice(0, 5).map(([q, a]) => (
        <p key={q} style={aboutPStyle}>
          <strong style={{ color: "var(--ink)" }}>{q}</strong>
          <br />
          {a}
        </p>
      ))}
      <h3 style={aboutH3Style}>투자 추천이 아닙니다</h3>
      <p style={aboutPStyle}>
        이 표는 종목을 추천하거나 매수·매도를 권유하지 않습니다. 테마 구성{SHOW_PRICES ? "과 과거 등락률" : "과 오늘 나온 속보"}을 정리해 보여주는
        것까지가 역할이며, 판단과 책임은 투자자 본인에게 있습니다.
      </p>
    </section>
  );
}

// [2026-10-14 추가] 전체 테마와 그 안의 종목을 글로 나열한 목록.
// 위쪽 표는 한 번에 한 테마만 펼쳐지는 구조라, 검색엔진이 보는 HTML에는
// 종목이 몇 개밖에 담기지 않았습니다. 이 블록은 접혀 있어도 HTML에는 전부
// 들어가므로, 방문자에게는 깔끔하게 유지하면서 검색에는 모두 노출됩니다.
function ThemeDirectory() {
  return (
    <section style={aboutSectionStyle}>
      <h2 style={aboutH2Style}>전체 테마 목록 ({THEMES.length}개)</h2>
      <p style={aboutPStyle}>
        현재 분류해 둔 테마와 각 테마에 속한 종목입니다. {SHOW_PRICES ? "위쪽 검색창에 테마 이름을 넣으면 해당 테마의 등락률까지 함께 볼 수 있습니다." : "테마 이름을 누르면 관련 종목과 최근 속보를 정리한 전용 페이지로 갑니다."}
      </p>
      <div style={{ fontSize: 13.5, lineHeight: 1.7 }}>
        {THEMES.map((t, i) => (
          <Fragment key={t.theme}>
          {i === Math.floor(THEMES.length / 2) && <AdSlot />}
          <p style={{ margin: "0 0 10px" }}>
            {/* [2026-12-04] 테마 이름 → 그 테마 전용 페이지. 글자 모양은 예전(굵은 글씨) 그대로 둠 */}
            <Link href={themePath(t.theme)} prefetch={false} style={{ color: "inherit", textDecoration: "none" }}>
              <strong>{t.theme}</strong>
            </Link>{" "}
            <span>{t.stocks.map((s) => s.name).join(", ")}</span>
          </p>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

// [2026-11-18] 한국 테마 아래에 붙는 "미국에서는" 한 줄 — 이어지는 미국 종목 4개와 밤사이 등락률
function UsPeers({ data, theme, onOpen }) {
  const us = usThemesForKorean(data, theme);
  if (!us.length) return null;
  // [2026-12-30] 시세를 끈 동안: 등락률 없이 이어지는 미국 종목 이름만
  if (!SHOW_PRICES) {
    const names = [...new Map(us.flatMap((t) => t.stocks).map((s) => [s.t, s.n])).values()];
    return (
      <p className="us-peers">
        <i>관련 미국 종목</i>
        <span>
          {names.slice(0, 6).join(", ")}
          {names.length > 6 ? ` 외 ${names.length - 6}개` : ""}
        </span>
        <button type="button" className="us-peers-more" onClick={() => onOpen(us[0].theme)}>
          미국 종목 보기
        </button>
      </p>
    );
  }
  const seen = new Set();
  const picks = [];
  for (const t of us) {
    for (const s of [...t.stocks].sort((a, b) => Math.abs(b.c ?? 0) - Math.abs(a.c ?? 0))) {
      if (seen.has(s.t) || typeof s.c !== "number") continue;
      seen.add(s.t);
      picks.push(s);
      if (picks.length >= 4) break;
    }
    if (picks.length >= 4) break;
  }
  if (!picks.length) return null;
  return (
    <p className="us-peers">
      <i>밤사이 미국</i>
      {picks.map((s) => (
        <span key={s.t}>
          {s.n} <b className={s.c > 0 ? "up" : s.c < 0 ? "down" : ""}>{s.c > 0 ? "+" : ""}{s.c.toFixed(1)}%</b>
        </span>
      ))}
      <button type="button" className="us-peers-more" onClick={onOpen}>
        미국 테마 보기
      </button>
    </p>
  );
}

export default function ThemesClient() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("전체"); // [2026-11-17] 분야 단추 — "전체" 또는 분야 이름
  // [2026-11-18] "kr" 한국 테마(기본) | "us" 미국 테마. 주소에 ?m=us 가 있으면 미국으로 시작.
  const [market, setMarket] = useState("kr");
  // [2027-01-01] 재성님: "그냥 종목코드 대신 설명을 넣는건 어때?" → 표의 코드 칸을 "관련주인 이유"로. 코드는 종목 이름 밑에 작게 남김("종목코드 자체를 없애지는 마").
  //   설명 글(lib/themeNotes.json)은 커서 화면이 뜬 뒤 따로 내려받습니다(고정 파일이라 비용 없음).
  const [notes, setNotes] = useState(null);
  useEffect(() => {
    import("../../lib/themeNotes.json").then((m) => setNotes(m.default || m)).catch(() => setNotes({}));
  }, []);
  const [usData, setUsData] = useState(null); // 한국 테마 아래 "미국에서는" 한 줄에 쓰는 자료
  useEffect(() => {
    // [2026-12-30] 시세를 끈 동안에도 미국 "테마 — 종목" 정리는 보여 줍니다(/api/us-themes 가 시세 없이 목록만 줌)
    if (new URLSearchParams(window.location.search).get("m") === "us") setMarket("us");
    loadUsThemes().then(setUsData);
  }, []);
  const pickMarket = (m, { ut = null, q = "" } = {}) => {
    setMarket(m);
    setQuery(q);
    try {
      const u = new URL(window.location.href);
      if (m === "us") {
        u.searchParams.set("m", "us");
        if (ut) u.searchParams.set("ut", ut); // 이 미국 테마를 펼친 채로 열기(UsThemesPanel 이 읽음)
        else u.searchParams.delete("ut");
      } else {
        u.searchParams.delete("m");
        u.searchParams.delete("ut");
      }
      window.history.replaceState(null, "", u);
    } catch {}
  };
  // 미국 테마에서 "이어지는 한국 테마" 단추를 눌렀을 때 — 한국 쪽으로 돌아와 그 테마를 엶
  const pickKorean = (name) => {
    if (!THEMES.some((t) => t.theme === name)) return;
    pickMarket("kr");
    setSelected(name);
    setExpanded(name);
    setUserPicked(true);
    setGroup(groupOfTheme(name));
  };
  // [2026-11-25 고침] 처음 들어오면 왼쪽 목록 1위(등락률 가장 높은 테마)가 오른쪽에 보여야 하는데,
  //   자료 파일의 맨 첫 테마("세종시 이전")가 고정으로 떠 있었습니다(왼쪽 1위는 "로봇"인데 오른쪽은 다른 테마).
  //   → 사용자가 직접 테마를 고르기 전(userPicked=false)에는 "지금 목록의 1위"를 보여 줍니다.
  const [userPicked, setUserPicked] = useState(false);
  const [selectedRaw, setSelected] = useState(THEMES[0]?.theme ?? "");
  // 모바일 드롭다운이 "펼쳐져 있는지"만 따로 관리 — selected(데스크톱 오른쪽
  // 패널/좌측 강조 표시용)는 항상 마지막으로 누른 테마를 유지하지만,
  // 모바일에서는 같은 테마를 한 번 더 누르면 드롭다운만 접히고 selected는
  // 그대로 둠(다시 열면 바로 그 테마가 보이도록).
  const [expandedRaw, setExpanded] = useState(THEMES[0]?.theme ?? "");
  const [rawThemeChanges, setRawThemeChanges] = useState([]); // [{theme, change1W, change1M}, ...]
  const [stockChanges1W, setStockChanges1W] = useState({}); // code -> change1W
  const [stockChanges1M, setStockChanges1M] = useState({}); // code -> change1M
  const [loadState, setLoadState] = useState("loading"); // loading | ready | error
  // [2026-10-29 전체 점검] 등락률이 몇 월 며칠 확정 시세까지인지 표시("20261028" → "10/28")
  const [baseDay, setBaseDay] = useState("");
  const [range, setRange] = useState("1W"); // "1W" | "1M" — 재성님 요청으로 기본값을 1주일로 변경

  // [2026-09-08 추가] 홈페이지 "국장 예측" 배너(components/DailyOutlookBanner.js)
  // 에서 특정 테마 줄을 누르면 /themes?theme=반도체 처럼 쿼리스트링을 달고
  // 들어오는데, 그 값이 있으면 처음부터 그 테마가 선택된 채로 보여줌(useState
  // 함수를 그냥 window.location.search가 아니라 useEffect에서 나중에 읽는
  // 이유: 이 페이지가 "use client"라 Next.js의 useSearchParams()를 쓰려면
  // Suspense 경계가 필요한데, 그냥 브라우저 기본 API로 읽으면 그럴 필요가 없음).
  useEffect(() => {
    const themeParam = new URLSearchParams(window.location.search).get("theme");
    if (themeParam && THEMES.some((t) => t.theme === themeParam)) {
      setSelected(themeParam);
      setExpanded(themeParam);
      setUserPicked(true);
      setGroup(groupOfTheme(themeParam)); // [2026-11-17] 그 테마가 속한 분야를 같이 열어 줌
    }
  }, []);

  useEffect(() => {
    // [2026-12-07] 시세를 끈 동안: 등락률 대신 오늘 속보를 받아 테마별 건수를 셉니다(같은 칸에 넣어 정렬에 그대로 씀).
    if (!SHOW_PRICES) {
      fetch("/api/feed?limit=250")
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
          const count = {};
          for (const it of d?.items || []) {
            const t = Date.parse(it.pubDate || "");
            if (!Number.isFinite(t) || new Date(t + 9 * 3600 * 1000).toISOString().slice(0, 10) !== today) continue;
            for (const th of extractThemes(it)) count[th] = (count[th] || 0) + 1;
          }
          setRawThemeChanges(Object.entries(count).map(([theme, n]) => ({ theme, change1W: n, change1M: n })));
          setLoadState("ready");
        })
        .catch(() => setLoadState("ready"));
      return;
    }
    loadThemeMomentum() // [2026-11-17] 홈에서 이미 받았으면 그대로 써서 바로 뜸 (lib/themeMomentumClient.js)
      .then((data) => {
        if (!data || data.error || !data.themeChanges) {
          setLoadState("error");
          return;
        }
        setRawThemeChanges(data.themeChanges);
        {
          const d = String(data.recentBasDt || "");
          if (/^\d{8}$/.test(d)) setBaseDay(`${Number(d.slice(4, 6))}/${Number(d.slice(6, 8))}`);
        }
        setStockChanges1W(data.stockChanges1W || {});
        setStockChanges1M(data.stockChanges1M || {});
        setLoadState("ready");
      })
      .catch(() => setLoadState("error"));
  }, []);

  const themeField = range === "1W" ? "change1W" : "change1M";
  const rangeLabel = range === "1W" ? "1주일" : "1개월";

  const themeChangeMap = useMemo(() => {
    const map = {};
    for (const t of rawThemeChanges) map[t.theme] = t[themeField];
    return map;
  }, [rawThemeChanges, themeField]);

  const stockChangeMap = range === "1W" ? stockChanges1W : stockChanges1M;

  // [2026-11-17 변경] ① 검색어는 테마 이름뿐 아니라 "종목 이름"으로도 찾음(예: "한화엔진" → 조선(엔진) 등)
  //   ② 검색어가 없을 때는 고른 분야(반도체·조선·2차전지 …)의 테마만 보여 줌
  const filteredThemes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      return THEMES.filter(
        (t) => t.theme.toLowerCase().includes(q) || t.stocks.some((s) => s.name.toLowerCase().includes(q))
      );
    }
    if (group === "전체") return THEMES;
    return THEMES.filter((t) => groupOfTheme(t.theme) === group);
  }, [query, group]);
  const usHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || !usData?.themes) return 0;
    return usData.themes.filter((t) => t.theme.toLowerCase().includes(q) || t.stocks.some((s) => s.n.toLowerCase().includes(q) || s.t.toLowerCase() === q)).length;
  }, [query, usData]);
  // 휴대폰에서 분야 단추가 옆으로 길게 늘어서므로, 고른 분야 단추가 화면 안에 보이게 살짝 밀어 줌
  useEffect(() => {
    try {
      document.querySelector(".theme-group-btn.active")?.scrollIntoView({ inline: "center", block: "nearest" });
    } catch {}
  }, [group]);
  const groupCounts = useMemo(() => {
    const m = { 전체: THEMES.length };
    for (const t of THEMES) {
      const g = groupOfTheme(t.theme);
      m[g] = (m[g] || 0) + 1;
    }
    return m;
  }, []);


  // 종목 테이블 하나를 데스크톱 오른쪽 패널과 모바일 인라인 드롭다운
  // 양쪽에서 그대로 재사용하기 위한 렌더 함수.
  function renderThemeDetail(group, stocks) {
    return (
      <>
        <div className="theme-heading">
          <h2>{group.theme}</h2>
          {SHOW_PRICES ? (
            <span className="text-xs" style={{ color: "var(--ink-muted)", fontSize: 12 }}>{rangeLabel} 누적 등락률 기준{baseDay ? ` · ${baseDay} 종가까지` : ""}</span>
          ) : (
            /* [2026-12-07] 시세를 끈 동안: 이 테마 전용 페이지(종목 목록·최근 속보)로 가는 링크 */
            <Link href={themePath(group.theme)} prefetch={false} style={{ fontSize: 12, fontWeight: 600, color: "var(--ink-muted)" }}>
              이 테마 속보 보기 →
            </Link>
          )}
          <ThemeShare
            data={{
              title: `${group.theme} 관련주`,
              kr: group.stocks.map((s) => ({ name: s.name, code: s.code, market: s.market })),
              us: usThemesForKorean(usData, group.theme).map((t) => ({ theme: t.theme, stocks: t.stocks })),
            }}
          />
          {isPoliticalTheme(group.theme) && (
            <span className="political-tag">
              <ShieldAlert size={12} />정치테마주 — 사업 실적과 무관한 인맥 기반 편입, 투자 주의
            </span>
          )}
        </div>

        {/* [2026-11-18] 이 테마와 이어지는 미국 종목 한 줄 — 밤사이 미국에서 어땠는지 바로 보이게. 없으면 아무것도 안 그림 */}
        <UsPeers data={usData} theme={group.theme} onOpen={(ut) => pickMarket("us", { ut })} />

        <table className="stock-table theme-reason">
          <thead>
            <tr>
              <th>종목명</th>
              <th>관련주인 이유</th>
              <th>시장</th>
              {SHOW_PRICES && <th>{rangeLabel} 등락률</th>}
            </tr>
          </thead>
          <tbody>
            {/* [2026-10-26 변경] 재성님: "테마별 종목정리의 종목들 클릭했을 때도 차트 뜨게"
                줄 아무 데나 누르거나, 키보드로 줄에 와서 Enter를 누르면 차트 창이 뜹니다. */}
            {stocks.map((s) => (
              <tr
                key={s.code}
                className="stock-row-click"
                tabIndex={0}
                title={SHOW_PRICES ? `${s.name} 일봉 차트 보기` : `${s.name} 종목 페이지 보기`}
                onClick={() => openStockChart({ code: s.code, name: s.name, market: s.market })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openStockChart({ code: s.code, name: s.name, market: s.market });
                  }
                }}
              >
                <td style={{ fontWeight: 500 }}>
                  {s.name}
                  {SHOW_PRICES && <>{"\u2060"}<CandlestickChart size={13} className="stock-row-chart" aria-hidden="true" /></>}
                  <span className="mono ust-tk">{s.code}</span>
                </td>
                <td>{notes?.[group.theme]?.r?.[s.code] || (notes ? "—" : "")}</td>
                <td><span className="market-tag">{s.market}</span></td>
                {SHOW_PRICES && <td><ChangeTag value={stockChangeMap[s.code]} /></td>}
              </tr>
            ))}
          </tbody>
        </table>
      </>
    );
  }

  function sortStocksFor(group) {
    return [...group.stocks].sort((a, b) => {
      const ca = stockChangeMap[a.code];
      const cb = stockChangeMap[b.code];
      const na = typeof ca === "number", nb = typeof cb === "number";
      if (!na && !nb) return 0;
      if (!na) return 1;
      if (!nb) return -1;
      return cb - ca;
    });
  }

  // Hottest themes (highest change in the selected range) float to the top.
  const sortedThemes = useMemo(() => {
    return [...filteredThemes].sort((a, b) => {
      const ca = themeChangeMap[a.theme];
      const cb = themeChangeMap[b.theme];
      const na = typeof ca === "number", nb = typeof cb === "number";
      if (!na && !nb) return 0;
      if (!na) return 1;
      if (!nb) return -1;
      return cb - ca;
    });
  }, [filteredThemes, themeChangeMap]);

  // [2026-11-25] 직접 고르기 전에는 목록 1위를, 고른 뒤에는 고른 테마를 보여 줌
  const topTheme = sortedThemes[0]?.theme ?? "";
  const selected = userPicked ? selectedRaw : topTheme || selectedRaw;
  const expanded = userPicked ? expandedRaw : topTheme || expandedRaw;
  const selectedGroup = THEMES.find((t) => t.theme === selected) ?? THEMES[0];

  // Within the selected theme, sort stocks by the same range's change — this
  // is what stands in for a "대장주" leaderboard now that we don't show a
  // same-day price/change (which looked live but wasn't). sortStocksFor is
  // the same sort, reused for whichever theme's accordion is open on mobile.
  const sortedStocks = useMemo(() => (selectedGroup ? sortStocksFor(selectedGroup) : []), [selectedGroup, stockChangeMap]);

  return (
    <div>
      <Header />
      <main className="container-wide" style={{ paddingTop: 32, paddingBottom: 32 }}>
        {/* [2026-12-15] 이 화면에는 큰 제목(h1)이 없었음 — 검색엔진이 "이 페이지가 무엇인지" 읽는 가장 중요한 한 줄이라 추가 */}
        <h1 style={{ fontSize: 22, fontWeight: 800, margin: "0 0 6px", color: "var(--ink)", letterSpacing: "-0.01em" }}>관련주 모음 · 테마주 모음</h1>
        <p style={{ fontSize: 13.5, color: "var(--ink-muted)", margin: "0 0 18px", lineHeight: 1.6 }}>
          한국 테마 {THEMES.length}개와 미국 테마의 관련주를 한곳에 모았습니다. 테마나 종목 이름으로 찾아보세요.
        </p>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 20 }}>
          <div className="search-box" style={{ marginBottom: 0 }}>
            <Search size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={market === "us" ? "미국 테마·종목 검색 (예: 원전, 엔비디아, NVDA)" : "테마·종목 이름 검색"} />
          </div>
          {/* [2026-11-18] 한국 | 미국 — 같은 화면에서 바꿔 보기 */}
          <div className="range-toggle market-toggle" role="tablist" aria-label="시장 선택">
            <button type="button" role="tab" aria-selected={market === "kr"} className={`range-toggle-btn ${market === "kr" ? "active" : ""}`} onClick={() => pickMarket("kr")}>
              한국
            </button>
            <button type="button" role="tab" aria-selected={market === "us"} className={`range-toggle-btn ${market === "us" ? "active" : ""}`} onClick={() => pickMarket("us")}>
              미국
            </button>
          </div>
          <div className="range-toggle" style={market === "us" || !SHOW_PRICES ? { display: "none" } : undefined}>
            <button
              type="button"
              className={`range-toggle-btn ${range === "1W" ? "active" : ""}`}
              onClick={() => setRange("1W")}
            >
              1주일
            </button>
            <button
              type="button"
              className={`range-toggle-btn ${range === "1M" ? "active" : ""}`}
              onClick={() => setRange("1M")}
            >
              1개월
            </button>
          </div>
        </div>

        {market === "us" && <UsThemesPanel query={query} onPickKorean={pickKorean} />}

        {/* [2026-12-30] 한국 화면에서 "엔비디아"처럼 미국 종목을 찾으면 미국 쪽 결과로 가는 단추 */}
        {market === "kr" && usHits > 0 && (
          <button type="button" className="us-hit" onClick={() => pickMarket("us", { q: query })}>
            미국 테마에서도 "{query.trim()}" 결과 {usHits}개를 찾았어요 <b>보기</b>
          </button>
        )}

        {market === "kr" && (<>
        {/* [2026-12-07] 요즘 뜨는 테마 순위 — 검색 중에는 숨김 */}
        {!query.trim() && <ThemeTrendBoard />}
        {/* [2026-11-17] 분야 단추 — 테마가 250개라 분야별로 골라 보기. 검색어를 넣으면 분야와 상관없이 전체에서 찾음 */}
        <div className="theme-groups" role="tablist" aria-label="테마 분야">
          {["전체", ...THEME_GROUP_NAMES].map((g) => (
            <button
              key={g}
              type="button"
              role="tab"
              aria-selected={group === g && !query.trim()}
              className={`theme-group-btn ${group === g && !query.trim() ? "active" : ""}`}
              onClick={() => {
                setGroup(g);
                setQuery("");
              }}
            >
              {g}
              <span className="theme-group-n">{groupCounts[g] || 0}</span>
            </button>
          ))}
        </div>

        {loadState === "error" && (
          <p style={{ fontSize: 13, color: "var(--amber-tint-ink)", background: "var(--amber-tint)", padding: "8px 12px", borderRadius: 8, marginBottom: 16 }}>
            시세 데이터를 잠시 불러오지 못했습니다. 잠시 후 새로고침해주세요. (테마·종목 목록은 정상 표시됩니다)
          </p>
        )}

        <div className="theme-layout">
          <aside>
            <h2 className="section-title">
              {SHOW_PRICES
                ? `전체 테마 (${sortedThemes.length}) · 🔥 ${rangeLabel} 등락률 높은 순${baseDay ? ` (${baseDay} 종가까지)` : ""}`
                : `전체 테마 (${sortedThemes.length}) · 오늘 속보 많은 순`}
            </h2>
            <div className="theme-list">
              {sortedThemes.flatMap((t, ti) => {
                const isActive = selected === t.theme;
                const isOpen = expanded === t.theme;
                const item = (
                  <Fragment key={t.theme}>
                    <button
                      onClick={() => {
                        setSelected(t.theme);
                        setExpanded(expanded === t.theme ? "" : t.theme);
                        setUserPicked(true);
                      }}
                      className={`theme-item ${isActive ? "active" : ""}`}
                    >
                      <span className="theme-item-name">
                        {isPoliticalTheme(t.theme) && <ShieldAlert size={14} style={{ color: "var(--amber)" }} />}
                        {t.theme}
                      </span>
                      <ChangeTag value={themeChangeMap[t.theme]} />
                    </button>
                    {/* 모바일 전용 인라인 드롭다운 — 데스크톱(768px 이상)에서는 CSS로 숨기고
                        오른쪽 <section> 패널을 대신 씀. 화면 폭과 상관없이 항상 렌더는 되지만
                        .open 클래스가 있어도 768px 이상에서는 globals.css가 display:none 처리함.
                        같은 테마를 다시 누르면 isOpen만 꺼지고(접힘) selected는 유지됨. */}
                    {isOpen && (
                      <div className="theme-item-accordion open">
                        {renderThemeDetail(t, sortStocksFor(t))}
                      </div>
                    )}
                  </Fragment>
                );
                // [2026-12-18] 휴대폰 목록 사이 광고 — 자리 번호로 이름표(key)를 붙여, 순서가 바뀌어도 광고를 다시 부르지 않게
                return THEME_LIST_ADS.includes(ti)
                  ? [
                      <div key={`ad-${ti}`} className="m-only" style={{ padding: "0 12px" }}>
                        <AdSlot />
                      </div>,
                      item,
                    ]
                  : [item];
              })}
            </div>
          </aside>

          <section className="theme-detail-desktop">
            {selectedGroup && renderThemeDetail(selectedGroup, sortedStocks)}
          </section>
        </div>
        </>)}

        <AboutThemesSection />
        {/* [2026-12-18] 광고 — 설명 글과 전체 테마 목록 사이 */}
        <AdSlot />
        <ThemeDirectory />
      </main>
    </div>
  );
}
