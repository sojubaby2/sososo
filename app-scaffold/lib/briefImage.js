"use client";

// lib/briefImage.js
//
// [2026-12-29 신설] 브리핑 한 편을 사진(PNG)으로 — 재성님: "버튼 누르면 해당 브리핑이 사진파일로 공유될 수 있도록 /
//   뉴스매매 사이트인게 보여야함 / 폰에서 버튼눌러도 저장되는건 pc버전의 화면으로"
//
// 어떻게: 화면 밖에 폭 1180px짜리 빈 칸(iframe)을 만들고, 그 안에 브리핑을 사이트 스타일 그대로 다시 그린 뒤 사진으로 찍습니다.
//   · 칸 폭이 1180px이라 휴대폰에서 눌러도 늘 PC 배치(두 줄 판 모양)로 나옵니다.
//   · 글은 지금 화면이 아니라 서버에서 새로 받은 원본을 씁니다 — 화면에는 광고·광고 링크가 끼어 있어서 사진에 같이 찍히기 때문.
//   · 광고 코드는 넣지 않으므로 광고 요청도 생기지 않습니다. 위아래에 뉴스매매 이름과 주소를 붙입니다.
//   · [2026-12-30] 경제 캘린더도 같은 방식으로 사진을 만듭니다(makeCalendarImage). 다른 화면을 더할 때는 내용만 만들어 renderShot 에 넘기면 됩니다.
//   · 사진은 방문자 기기에서 만들어집니다(서버 비용 0). 찍는 도구(html2canvas-pro)는 단추를 눌렀을 때만 받아 옵니다.

import { upcomingEconEvents, kstParts } from "./econEvents";

const BRIEF_WIDTH = 1180;
const CALENDAR_WIDTH = 900;
const THEME_WIDTH = 1000;
const MAX_PIXELS = 16000000; // 아이폰이 한 번에 그릴 수 있는 한도(약 1,670만 점)보다 조금 작게
const FONT_WAIT = 8000;

const wait = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);

// 글자 조각 만들기(빈 것은 건너뜀)
function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter((k) => k !== null && k !== undefined && k !== ""));
  return e;
}

async function readArticle(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`브리핑을 못 받음(${res.status})`);
  const page = new DOMParser().parseFromString(await res.text(), "text/html");
  const art = page.querySelector(".bf-article");
  if (!art) throw new Error("브리핑 글을 못 찾음");
  art.querySelectorAll(".ad-wrap, ins, iframe, script, .bf-share, .bf-new, .bf-theme-name small").forEach((e) => e.remove());
  art.querySelectorAll(".desk-only").forEach((e) => !e.textContent.trim() && e.remove());
  // 출처 기사 목록은 언론사 이름만 한 줄로(사진에서는 링크를 누를 수 없음)
  const src = art.querySelector(".bf-sources");
  if (src) {
    const names = [...src.querySelectorAll("li a")].map((a) => a.textContent.split(" · ")[0].trim());
    const p = page.createElement("p");
    p.className = "bf-note";
    p.textContent = `출처: ${[...new Set(names)].join(", ")}`;
    src.querySelectorAll("h2, ul").forEach((e) => e.remove());
    src.prepend(p);
  }
  // 꺾은선 색은 사이트 스타일에서 오는데 사진 도구가 그림 속 스타일은 못 읽어서 직접 적어 줌
  art.querySelectorAll(".bf-line-plot polyline").forEach((l) => {
    l.setAttribute("stroke", "#45474e");
    l.setAttribute("stroke-width", "2");
    l.setAttribute("stroke-linejoin", "round");
    l.setAttribute("stroke-linecap", "round");
  });
  return art;
}

export async function makeBriefImage(path) {
  return renderShot(await readArticle(path), { width: BRIEF_WIDTH, mainClass: "legal-page bf-page" });
}

// 경제 캘린더 — 일정은 우리가 적어 둔 목록(lib/econEvents.js)만 넣습니다.
//   화면 아래의 트레이딩뷰 표는 남의 화면을 끼워 둔 것이라 사진에 찍히지도 않고, 찍어서 퍼뜨려서도 안 되므로 뺍니다.
//   사진은 나중에 볼 수도 있어서 초 단위 카운트다운 대신 "D-9"와 기준 날짜를 적습니다.
export async function makeCalendarImage(days = 90) {
  const now = Date.now();
  const rows = upcomingEconEvents(now, days);
  if (!rows.length) throw new Error("넣을 일정이 없음");
  const today = kstParts(now);
  const dday = (ts) => {
    const n = Math.round((Date.parse(kstParts(ts).iso) - Date.parse(today.iso)) / 86400000);
    return n === 0 ? "오늘" : `D-${n}`;
  };
  const flag = (c) => ({ US: "미국", KR: "한국" })[c] || c;
  const next = rows[0];
  const np = kstParts(next.ts);
  const top = el("p", "ec-next-top", el("span", "ec-chip-next", "NEXT"), el("span", "ec-flag", flag(next.country)), el("b", "", `${np.md} ${np.hm}`));
  const card = el(
    "section",
    "panel ec-next",
    el("div", "ec-next-main", top, el("h2", "ec-next-title", next.title), next.note ? el("p", "ec-next-note", next.note) : null),
    el("div", "ec-count", el("span", "ec-count-label", "발표까지"), el("div", "ec-count-row", el("span", "ec-digit", el("b", "mono", dday(next.ts)))))
  );
  const list = el("ul", "ec-list");
  let last = "";
  for (const e of rows) {
    const k = kstParts(e.ts);
    const head = k.iso !== last;
    last = k.iso;
    list.append(
      el(
        "li",
        head ? "ec-row ec-row-head" : "ec-row",
        el("span", "ec-row-day", head ? el("b", "mono", k.md) : null, head ? el("small", "", dday(e.ts)) : null),
        el("span", "ec-row-time mono", k.hm),
        el("span", "ec-row-body", el("span", "ec-flag", flag(e.country)), el("b", "", e.title), e.note ? el("small", "", e.note) : null),
        el("span", `ec-level lv${e.level}`, e.level >= 3 ? "최고" : "중요")
      )
    );
  }
  const [y, m, d] = today.iso.split("-").map(Number);
  const box = el(
    "div",
    "",
    el("h1", "mk-title", "증시를 흔들 경제 일정"),
    el("p", "stock-asof", `${y}년 ${m}월 ${d}일 기준 · 앞으로 ${days}일 · 모든 시각은 한국 시간`),
    card,
    el("section", "panel stock-section", el("h2", "stock-h2", "꼭 챙길 발표"), list),
    el("p", "stock-disclaimer", "각 발표 기관이 공개한 일정이며, 기관 사정으로 바뀔 수 있습니다. 투자 권유가 아닌 참고 자료입니다.")
  );
  return renderShot(box, { width: CALENDAR_WIDTH, mainClass: "stock-page market-page ec-page" });
}

// [2026-12-30] 테마별 관련주 한 장 — 한국 종목 + 이어지는 미국 종목. 재성님: "미국 관련주 되살리고 테마별 사진 공유" → "ㅇㅇ 해봐"
//   title: 큰 제목, kr: [{ name, code, market }], us: [{ theme, stocks: [{ n, t }] }], krThemes: 미국 테마 사진에 적는 "이어지는 한국 테마" 이름들
export async function makeThemeImage({ title, kr = [], us = [], krThemes = [] }) {
  const [y, m, d] = kstParts(Date.now()).iso.split("-").map(Number);
  const cell = (name, sub) => el("li", "", el("b", "", name), el("span", "mono", sub));
  const usCount = new Set(us.flatMap((g) => g.stocks.map((x) => x.t))).size;
  const box = el(
    "div",
    "",
    el("h1", "mk-title", title),
    el("p", "stock-asof", [`${y}년 ${m}월 ${d}일 기준`, kr.length ? `한국 ${kr.length}종목` : "", usCount ? `미국 ${usCount}종목` : ""].filter(Boolean).join(" · ")),
    kr.length ? el("section", "panel stock-section", el("h2", "stock-h2", "한국 종목"), el("ul", "bs-grid", ...kr.map((x) => cell(x.name, `${x.code} ${x.market}`)))) : null,
    us.length
      ? el(
          "section",
          "panel stock-section",
          el("h2", "stock-h2", "미국 종목"),
          ...us.flatMap((g) => [us.length > 1 || kr.length ? el("h3", "bs-sub", g.theme) : null, el("ul", "bs-grid", ...g.stocks.map((x) => cell(x.n, x.t)))])
        )
      : null,
    krThemes.length ? el("section", "panel stock-section", el("h2", "stock-h2", "이어지는 한국 테마"), el("p", "bs-line", krThemes.join(" · "))) : null,
    el("p", "stock-disclaimer", "사업 내용이 이어질 여지가 있는 종목을 묶은 참고 자료이며, 실적에 반영된다는 보장이 아닙니다. 특정 종목의 매수·매도를 권하지 않습니다.")
  );
  return renderShot(box, { width: THEME_WIDTH, mainClass: "stock-page bs-theme" });
}

async function renderShot(content, { width: WIDTH, mainClass }) {
  const { default: html2canvas } = await import("html2canvas-pro");
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = `position:fixed;left:-${WIDTH + 200}px;top:0;width:${WIDTH}px;height:900px;border:0;visibility:visible;pointer-events:none`;
  document.body.appendChild(frame);
  try {
    const doc = frame.contentDocument;
    const css = [...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => `<link rel="stylesheet" href="${l.href}">`).join("");
    doc.open();
    doc.write(
      `<!DOCTYPE html><html lang="ko" data-theme="light" class="${document.documentElement.className.replace(/nm-anchor-on/g, "")}"><head><meta charset="utf-8">${css}</head>` +
        `<body class="${document.body.className}"><div id="shot" class="bs-shot">` +
        `<header class="bs-head"><span class="bs-logo"><i>뉴</i>스매매</span><span class="bs-tag">실시간 주식 속보 · 관련주</span><b class="mono">newsmeme.co.kr</b></header>` +
        `<main class="${mainClass}"></main>` +
        `<footer class="bs-foot"><span>네이버에서 <b>뉴스매매</b> 검색</span><span>회원가입 없이 무료</span><b class="mono">newsmeme.co.kr</b></footer>` +
        `</div></body></html>`
    );
    doc.close();
    doc.querySelector("main").appendChild(doc.importNode(content, true));
    const shot = doc.getElementById("shot");

    // 스타일과 글꼴이 다 온 뒤에 찍기(안 그러면 모양이 풀리거나 기본 글씨로 찍힘)
    await wait(
      Promise.all(
        [...doc.querySelectorAll('link[rel="stylesheet"]')].map((l) => (l.sheet ? null : new Promise((r) => ((l.onload = r), (l.onerror = r)))))
      ),
      FONT_WAIT
    );
    const text = shot.textContent;
    const need = ["400", "500", "600", "700"].map((w) => `${w} 16px "IBM Plex Sans KR"`).concat(["400", "500", "600"].map((w) => `${w} 16px "IBM Plex Mono"`));
    await wait(Promise.all([doc, document].flatMap((d) => need.map((f) => d.fonts?.load(f, text)))), FONT_WAIT);
    await wait(doc.fonts?.ready, 2000);

    const height = Math.ceil(shot.getBoundingClientRect().height);
    frame.style.height = `${height}px`;
    const canvas = await html2canvas(shot, {
      scale: Math.min(2, Math.sqrt(MAX_PIXELS / (WIDTH * height))),
      width: WIDTH,
      height,
      windowWidth: WIDTH,
      windowHeight: height,
      backgroundColor: "#f4f4f1",
      logging: false,
      useCORS: true,
    });
    const blob = await new Promise((r) => canvas.toBlob(r, "image/png"));
    canvas.width = 0; // 휴대폰 메모리 바로 비우기
    if (!blob) throw new Error("사진으로 바꾸지 못함");
    return blob;
  } finally {
    frame.remove();
  }
}
