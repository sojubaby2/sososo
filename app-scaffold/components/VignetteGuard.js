"use client";

// components/VignetteGuard.js
//
// [2026-10-28 신설] 구글 "전면 광고(비넷)"를 "테마별 종목정리" 메뉴에서만 뜨게 하기.
//   재성님: "pc, 모바일 전부 메뉴중 테마별 종목정리를 누르면 팝업광고 뜨게 해줘"
//
// 왜 이렇게 하나:
//   · 사이트가 직접 만든 팝업 광고는 애드센스 정책 위반입니다(계정 정지 위험).
//   · 대신 구글이 공식으로 주는 "전면 광고"는 허용됩니다. 링크를 누르면 다음 페이지로 넘어가기 전에
//     화면 전체에 광고가 한 번 뜨고, 닫기 단추로 닫으면 원래 가려던 페이지로 갑니다.
//   · 그런데 전면 광고를 켜면 기본으로 "사이트 안 모든 링크"에서 뜰 수 있습니다.
//     속보·종목을 누를 때마다 광고가 끼어들면 사용자가 떠나므로,
//     구글이 정해 둔 방법대로 링크마다 data-google-vignette="false" 표시를 붙여 막습니다.
//   · 예외: data-vignette-allow 표시가 붙은 링크(= lib/siteMenu.js에서 vignette: true 인 메뉴)는 막지 않습니다.
//
// 방법: 화면에 링크가 새로 생길 때마다(속보가 들어오거나 페이지를 옮길 때) 찾아서 표시를 붙입니다.
//   화면 모양·속도에는 영향 없습니다.
//
// ★ 전면 광고 자체는 애드센스 화면에서 켜야 나옵니다(광고 → 사이트 설정 → 전면 광고).
//   "추가 트리거 허용"(뒤로 가기·글 끝 등에서도 뜨게 하는 설정)은 꺼 두세요. 켜 두면 메뉴가 아니어도 뜹니다.

// [2026-12-18 추가] 재성님: "상단에 모든 메뉴 누를 때 전면광고 뜨게 바꿔 1분단위로 / 홈 메인화면에도 전면광고 띄워 이건 5분단위로"
//   · 메뉴: lib/siteMenu.js에서 메뉴 전부에 vignette: true → data-vignette-allow 가 붙어 여기서 막지 않습니다.
//           "1분에 한 번"은 애드센스 설정(전면 광고 게재 빈도 = 1분)이 지켜 줍니다.
//   · 홈 메인화면: 홈("/")에 있는 사이트 안 링크(종목·테마·브리핑 등 다른 페이지로 가는 링크)도 전면 광고를 허용하되,
//           홈에서 전면 광고가 한 번 뜨면 그 뒤 5분 동안은 홈 링크를 다시 막습니다(HOME_GAP_MS).
//           전면 광고가 실제로 떴는지는 주소 끝에 #google_vignette 가 붙는 것으로 압니다(구글이 띄울 때 붙이는 표시).
//   ★ 구글 전면 광고는 "다른 페이지로 넘어갈 때"만 뜹니다. 홈에 가만히 있는 동안 시간 맞춰 저절로 띄우는 방법은
//     애드센스에 없고(직접 만든 팝업 광고는 정책 위반), 애드센스의 "추가 트리거 허용"을 켜야 탭에 돌아올 때 등에도 뜹니다.
//     그 설정은 사이트 전체에 한 가지 빈도로만 적용되어 홈만 5분으로 따로 둘 수 없어서 꺼 둔 상태입니다.
//   ★ 홈 링크 허용을 끄려면 HOME_VIGNETTE 를 false 로, 간격을 바꾸려면 HOME_GAP_MS 숫자를 바꾸면 됩니다.

import { useEffect } from "react";

const HOME_VIGNETTE = true;
const HOME_GAP_MS = 5 * 60 * 1000; // 홈 화면 링크: 전면 광고 사이 최소 5분
const HOME_KEY = "nm_vg_home"; // 홈에서 마지막으로 전면 광고가 뜬 시각(이 기기에만 저장)

// 지금 홈 화면이고, 마지막 전면 광고에서 5분이 지났는지
function homeOpen() {
  if (!HOME_VIGNETTE || typeof window === "undefined" || window.location.pathname !== "/") return false;
  try {
    return Date.now() - Number(window.localStorage.getItem(HOME_KEY) || 0) >= HOME_GAP_MS;
  } catch {
    return false; // 저장소를 못 쓰는 브라우저 — 간격을 지킬 수 없으니 홈 링크는 막아 둠
  }
}

// 홈 화면에서 전면 광고를 허용할 링크인지 — 우리 사이트 안의 "다른 페이지"로 가는 링크만
//   (새 창으로 여는 링크·바깥 주소·같은 페이지 안 이동(#)·홈 자신은 제외)
function isHomeLink(a) {
  if (a.target === "_blank") return false;
  const href = a.getAttribute("href") || "";
  return href.startsWith("/") && !href.startsWith("//") && !href.startsWith("/#") && href !== "/";
}

// 전면 광고가 홈에서 실제로 떴으면 시각을 적어 둠 → 그때부터 5분 동안 홈 링크를 다시 막음
function noteHomeVignette() {
  if (window.location.pathname !== "/" || !window.location.hash.includes("google_vignette")) return false;
  try {
    window.localStorage.setItem(HOME_KEY, String(Date.now()));
  } catch {
    // 저장 실패 — 넘어감
  }
  return true;
}

function mark(root) {
  if (!root?.querySelectorAll) return;
  const home = homeOpen(); // [2026-12-18] 홈 화면 링크를 지금 허용할 차례인지
  const list = root.matches?.("a[href]") ? [root] : [];
  for (const a of root.querySelectorAll("a[href]")) list.push(a);
  for (const a of list) {
    if (a.hasAttribute("data-vignette-allow") || (home && isHomeLink(a))) {
      if (a.getAttribute("data-google-vignette") === "false") a.removeAttribute("data-google-vignette");
      continue;
    }
    if (a.getAttribute("data-google-vignette") !== "false") a.setAttribute("data-google-vignette", "false");
  }
}

export default function VignetteGuard() {
  useEffect(() => {
    mark(document.body);
    let queued = false;
    const mo = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      // 한꺼번에 많이 바뀌어도 한 번만 훑습니다
      requestAnimationFrame(() => {
        queued = false;
        mark(document.body);
      });
    });
    mo.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["href", "data-vignette-allow"],
    });
    // 누르는 순간에도 한 번 더 확인(표시가 붙기 전 아주 짧은 틈에 누른 경우 대비) — 광고 코드보다 먼저 실행되도록 capture 단계
    // [2026-12-18] 홈에서 링크를 누른 뒤 몇 초 동안 전면 광고가 떴는지 살핌(떴으면 시각을 적고 홈 링크를 다시 막음)
    let watch = 0;
    const stopWatch = () => {
      clearInterval(watch);
      watch = 0;
    };
    const onHash = () => {
      if (noteHomeVignette()) mark(document.body);
    };
    const onDown = (e) => {
      const a = e.target?.closest?.("a[href]");
      if (!a) return;
      mark(a);
      if (window.location.pathname !== "/" || watch) return;
      let tries = 0;
      watch = setInterval(() => {
        tries += 1;
        if (noteHomeVignette()) {
          mark(document.body);
          stopWatch();
        } else if (tries >= 16) {
          stopWatch(); // 약 5초 동안 안 떴으면 그만 살핌
        }
      }, 300);
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("hashchange", onHash);
    return () => {
      mo.disconnect();
      stopWatch();
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("hashchange", onHash);
    };
  }, []);
  return null;
}
