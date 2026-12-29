"use client";

// components/MotionFX.js
//
// [2026-11-04 신설] 사이트 전체 "움직임 효과" 담당 — 재성님: "효과가 들어가면 좋을법한 곳에 전부 적용해,
//   혁신적이고 진취적인 디자인으로" (배치는 그대로 두고 움직임·색감만 강화하기로 결정)
//
// app/layout.js에 한 번만 달아 두면 모든 페이지에 적용됩니다. 화면에는 아무것도 직접 그리지 않고,
// 이미 있는 화면 조각에 움직임만 입힙니다.
//
// 쓰는 도구 두 가지:
//   · Motion   — 스크롤하면 카드가 아래에서 떠오르며 나타남, 새 속보가 미끄러져 들어옴,
//                맨 위 읽은 만큼 차오르는 진행 막대 (자석 효과는 2026-11-17 삭제)
//   · Anime.js — 로고 "뉴" 글자가 통통 튀며 등장, 브리핑 띠 세계지도의 시장 위치 점이 레이더처럼 퍼져 나감
//
// 안전장치:
//   · 컴퓨터/휴대폰 설정에서 "움직임 줄이기"를 켠 사람에게는 효과를 하나도 안 줍니다.
//   · 첫 화면(스크롤 안 해도 보이는 부분)은 숨기지 않습니다 — 깜빡임 없이 바로 보이고, 검색엔진도 그대로 읽음.
//   · 효과가 실패해도 글·숫자는 항상 그대로 보이게(숨김 표시가 지워지면 그냥 보임) 만들었습니다.
//   · 화면 글자(숫자)는 절대 직접 고치지 않습니다 — 실시간 시세 갱신이 멈추는 일을 막기 위해서.

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { animate, inView, scroll } from "motion";
import { animate as animeAnimate, stagger } from "animejs";

// 스크롤하면 떠오르며 나타날 조각들(카드·패널·글 덩어리). 페이지가 달라도 이 이름이면 다 적용됩니다.
// [2026-12-29] 속보 줄·본문 글·표·옆 칸은 뺐습니다 — 화면에 들어올 때까지 숨겨 두는 방식이라, 빨리 내리면 속보 목록이
//   통째로 빈칸으로 보였습니다. 읽는 내용은 항상 바로 보이고, 장식 카드에만 효과를 씁니다.
const REVEAL_SELECTORS = [
  ".trending-panel",
  ".nb-lead",
  ".nb-second",
  ".mk2-idx",
  ".blog-card",
  ".post-card",
  ".card",
  ".section-card",
  "main article > h2",
  "main section > h2",
  ".home-about > *",
].join(",");

// [2026-11-17 삭제] 자석 효과(메뉴 단추가 마우스 쪽으로 끌려오던 것) — 재성님: "뭐 클릭하면 버벅버벅 하는 느낌"
//   마우스를 움직일 때마다(초당 60~120번) 새 움직임을 만들어서 메뉴 위에서 화면이 끊겼고,
//   누르려는 단추가 움직여서 누르는 느낌도 둔했습니다. 아래 "가벼운 버전으로 바꾼 것"도 같은 날 같이 고침.

// [2026-12-22] React가 아직 넘겨받지 않은 조각은 건드리지 않습니다. 브리핑처럼 나눠서 들어오는 화면에서, 넘겨받기 전에
//   로고 글자 모양을 바꿔 놓으면 "처음 받은 화면과 다르다"며 오류가 났습니다. React가 넘겨받은 조각에는 이 표시가 붙습니다.
const ready = (el) => Object.keys(el).some((k) => k.startsWith("__reactFiber$"));

const reduced = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export default function MotionFX() {
  const pathname = usePathname();

  // ── 한 번만: 진행 막대, 로고 등장, 빛 따라다니기, 자석 단추, 누른 자리 물결 ──────────
  useEffect(() => {
    if (reduced()) return undefined;
    const cleanups = [];

    // 1) 맨 위 진행 막대 — 페이지를 읽은 만큼 빨강→호박색 막대가 차오름 (Motion scroll)
    try {
      let bar = document.getElementById("fx-progress");
      if (!bar) {
        bar = document.createElement("div");
        bar.id = "fx-progress";
        bar.setAttribute("aria-hidden", "true");
        document.body.appendChild(bar);
      }
      const stop = scroll(animate(bar, { scaleX: [0, 1] }, { ease: "linear" }));
      cleanups.push(() => stop?.());
    } catch {}

    // 2) 로고 등장 — "뉴" 글자가 통통 튀고, 옆 설명이 미끄러져 들어옴 (Anime.js, 방문마다 한 번)
    let brandTimer = 0;
    const brand = (left) => {
     try {
      const first = document.querySelector(".site-header .brand-name > span");
      if (first && !ready(first)) {
        if (left > 0) brandTimer = setTimeout(() => brand(left - 1), 250);
        return;
      }
      if (first && !sessionStorage.getItem("fx-brand")) {
        sessionStorage.setItem("fx-brand", "1");
        first.style.display = "inline-block";
        animeAnimate(first, { scale: [0.3, 1], rotate: [-25, 0], duration: 900, ease: "outElastic(1, .55)" });
        animeAnimate(".site-header .brand-tag", { opacity: [0, 1], translateX: [-8, 0], duration: 600, delay: 250, ease: "outExpo" });
      }
     } catch {}
    };
    brand(12);
    cleanups.push(() => clearTimeout(brandTimer));

    // 3) (2026-11-10 삭제) 마우스를 따라 카드 위에 빛이 번지던 효과 — 재성님: "PC에서 마우스 따라서 번지는 효과 없애줘"
    // 4) (2026-11-17 삭제) 자석 단추 — 위 설명 참고

    // 5) 누른 자리 물결 — 단추·종목·속보 줄을 누르면 그 자리에서 동그란 물결이 퍼짐 (Motion)
    const onDown = (e) => {
      const t = e.target instanceof Element ? e.target : null;
      if (!t?.closest("button, a, [role='button']")) return;
      const dot = document.createElement("span");
      dot.className = "fx-ripple";
      dot.setAttribute("aria-hidden", "true");
      dot.style.left = `${e.clientX}px`;
      dot.style.top = `${e.clientY}px`;
      document.body.appendChild(dot);
      animate(dot, { scale: [0, 1], opacity: [0.45, 0] }, { duration: 0.6, ease: "easeOut" }).then(() => dot.remove());
    };
    document.addEventListener("pointerdown", onDown, { passive: true });
    cleanups.push(() => document.removeEventListener("pointerdown", onDown));

    return () => cleanups.forEach((f) => f());
  }, []);

  // ── 페이지마다: 스크롤 등장, 새 속보 들어오기, 지도 레이더 ──────────────────────
  useEffect(() => {
    if (reduced()) return undefined;
    const seen = new WeakSet();
    const stops = [];
    let groupQueue = [];
    let groupTimer = 0;
    let waiting = false; // 아직 넘겨받지 않은 조각이 있었는지

    // 화면에 들어오는 순간 여러 개가 동시에 들어오면 차례로(0.06초 간격) 떠오르게
    const flushGroup = () => {
      const els = groupQueue;
      groupQueue = [];
      els.forEach((el, i) => {
        // [2026-11-17 변경] 흐림(blur) 효과를 빼고 시간을 0.6초 → 0.35초로 — 흐림은 화면을 통째로 다시 그려서
        //   스크롤할 때 끊기는 주범이었습니다. 투명도와 위치만 바꾸면 그래픽 장치가 처리해서 부드럽습니다.
        animate(el, { opacity: [0, 1], y: [14, 0] }, { duration: 0.35, delay: Math.min(i, 6) * 0.04, ease: [0.22, 1, 0.36, 1] }).then(() => {
          el.classList.remove("fx-pre");
          el.style.removeProperty("opacity");
          el.style.removeProperty("transform");
          el.style.removeProperty("filter");
        });
      });
    };

    const prepare = (el) => {
      if (seen.has(el)) return;
      if (!ready(el)) {
        waiting = true;
        return;
      }
      seen.add(el);
      const r = el.getBoundingClientRect();
      // 이미 보이는 자리(첫 화면)면 건드리지 않음 — 깜빡임 방지
      if (r.top < window.innerHeight * 0.92 || r.height === 0) return;
      el.classList.add("fx-pre");
      const stop = inView(
        el,
        () => {
          groupQueue.push(el);
          clearTimeout(groupTimer);
          groupTimer = setTimeout(flushGroup, 16);
        },
        { margin: "0px 0px -8% 0px" }
      );
      stops.push(stop);
    };

    let retry = 0;
    let tries = 0;
    const scan = () => {
      waiting = false;
      try {
        document.querySelectorAll(REVEAL_SELECTORS).forEach(prepare);
      } catch {}
      clearTimeout(retry);
      if (waiting && tries++ < 8) retry = setTimeout(scan, 300);
    };

    // 새 속보(빨갛게 번쩍이는 줄)가 위에 끼어들 때 — 왼쪽에서 탄력 있게 미끄러져 들어옴
    const arrive = (node) => {
      if (!(node instanceof Element)) return;
      const targets = node.matches?.(".nb-arrive, .mf-new") ? [node] : [...node.querySelectorAll?.(".nb-arrive, .mf-new") || []];
      targets.forEach((el) => {
        if (el.dataset.fxArrived) return;
        el.dataset.fxArrived = "1";
        animate(el, { opacity: [0, 1], x: [-28, 0], scale: [0.98, 1] }, { type: "spring", stiffness: 240, damping: 22 }).then(() => {
          el.style.removeProperty("opacity");
          el.style.removeProperty("transform");
        });
      });
    };

    // 처음엔 화면이 다 그려진 뒤 한 번 훑고, 이후 바뀌는 부분만 다시 훑음
    const t0 = setTimeout(scan, 60);
    // [2026-11-17 변경] 화면이 조금만 바뀌어도(시세 숫자가 1초에 여러 번 바뀜) 매번 화면 전체를 훑던 것을
    //   "바뀐 뒤 0.25초 조용해지면 한 번"으로 줄임. 새로 들어온 조각이 없으면 아예 안 훑음.
    let pending = 0;
    const mo = new MutationObserver((list) => {
      let added = false;
      for (const m of list) {
        if (!m.addedNodes.length) continue;
        added = true;
        m.addedNodes.forEach(arrive);
      }
      if (!added) return;
      clearTimeout(pending);
      pending = setTimeout(scan, 250);
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // 세계지도 시장 위치 점 — 레이더처럼 동그라미가 퍼져 나감 (Anime.js)
    let radar = null;
    const t1 = setTimeout(() => {
      try {
        const rings = document.querySelectorAll(".brief-pins g > circle:first-child");
        if (rings.length) {
          radar = animeAnimate(rings, {
            r: [6, 30],
            opacity: [0.45, 0],
            duration: 2400,
            delay: stagger(220),
            loop: true,
            ease: "outQuad",
          });
        }
      } catch {}
    }, 400);

    return () => {
      clearTimeout(t0);
      clearTimeout(t1);
      clearTimeout(groupTimer);
      clearTimeout(pending);
      clearTimeout(retry);
      mo.disconnect();
      stops.forEach((s) => s?.());
      try {
        radar?.revert?.();
      } catch {}
      document.querySelectorAll(".fx-pre").forEach((el) => el.classList.remove("fx-pre"));
    };
  }, [pathname]);

  return null;
}
