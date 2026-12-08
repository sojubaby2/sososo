// lib/appInstall.js
//
// [2026-12-08 신설] "홈 화면에 앱으로 설치" 와 휴대폰 화면 알림을 위한 공용 도구
//   재성님: "앱으로 만들까 모바일버전은" → 진짜 앱(스토어 등록·연회비·광고 교체) 대신,
//   사이트를 홈 화면에 아이콘으로 깔 수 있게 만들기로 함. 비용 0, 심사 없음, 애드센스 그대로.
//
// 여기 있는 것
//   registerHelper()  — 작은 도우미(public/sw.js)를 브라우저에 등록. 화면이 다 뜬 뒤에 조용히.
//   showNote()        — 화면 알림 띄우기. PC는 예전 방식 그대로, 휴대폰은 도우미를 거쳐서.
//   useInstall()      — 설치 단추에 필요한 상태(설치 가능한지, 이미 앱으로 열었는지, 아이폰인지)

import { useEffect, useState } from "react";

let helperPromise = null;

export function registerHelper() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return Promise.resolve(null);
  if (!helperPromise) {
    helperPromise = navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => null);
  }
  return helperPromise;
}

// 화면 알림. onClick 은 PC 방식에서만 쓰입니다(휴대폰은 sw.js 가 눌렀을 때 화면을 앞으로 가져옴).
export function showNote(title, options = {}, onClick) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const viaHelper = () =>
    registerHelper()
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => reg.showNotification(title, { badge: "/badge-72.png", ...options }))
      .catch(() => {});
  try {
    // 휴대폰 크롬은 여기서 오류를 냅니다("도우미를 거쳐라") → 아래 catch 로
    const n = new Notification(title, options);
    n.onclick = () => {
      try {
        window.focus();
        n.close();
        if (onClick) onClick();
      } catch {
        // 무시
      }
    };
  } catch {
    if ("serviceWorker" in navigator) viaHelper();
  }
}

// 이미 "앱으로" 열려 있나(홈 화면 아이콘으로 실행)
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true;
}

function detectIos() {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}
// 아이폰에서 "홈 화면에 추가"가 되는 브라우저는 사파리뿐 — 카카오톡·네이버 앱 안에서 연 화면은 안 됩니다.
function detectInApp() {
  if (typeof navigator === "undefined") return false;
  return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent || "");
}

// 브라우저가 "설치할 수 있어요"라고 알려 주는 신호를 페이지 전체에서 한 번만 붙잡아 둠
let deferredPrompt = null;
const listeners = new Set();
let wired = false;
function wire() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault(); // 브라우저가 멋대로 띄우는 안내 대신, 우리 단추를 눌렀을 때 띄움
    deferredPrompt = e;
    listeners.forEach((fn) => fn());
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    listeners.forEach((fn) => fn());
  });
}

export function useInstall() {
  const [, force] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    wire();
    setReady(true);
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    return () => listeners.delete(fn);
  }, []);
  const standalone = ready && isStandalone();
  const ios = ready && detectIos();
  const inApp = ready && detectInApp();
  return {
    ready,
    standalone,
    ios,
    inApp,
    canPrompt: ready && !!deferredPrompt, // 안드로이드·PC 크롬: 단추 한 번으로 설치 창을 띄울 수 있음
    // 설치 창 띄우기 → "accepted" | "dismissed" | null
    prompt: async () => {
      if (!deferredPrompt) return null;
      const p = deferredPrompt;
      deferredPrompt = null;
      try {
        p.prompt();
        const choice = await p.userChoice;
        listeners.forEach((fn) => fn());
        return choice?.outcome || null;
      } catch {
        return null;
      }
    },
  };
}
