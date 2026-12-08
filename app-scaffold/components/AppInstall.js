"use client";

// components/AppInstall.js
//
// [2026-12-08 신설] "홈 화면에 앱으로 설치" — 재성님: "앱으로 만들까 모바일버전은"
//
//   AppHelper     — 화면 뒤에서 작은 도우미(public/sw.js)만 등록. 화면에는 아무것도 안 그림. (app/layout.js)
//   InstallRow    — 휴대폰 "전체" 메뉴 맨 위의 설치 단추 한 줄. (components/MobileTabBar.js)
//
// 어떻게 보이나
//   · 안드로이드 크롬/삼성 인터넷: "앱 설치" 단추 → 누르면 브라우저의 설치 창이 뜸.
//   · 아이폰 사파리: 단추를 누르면 "공유 → 홈 화면에 추가" 순서를 그 자리에서 펼쳐 보여 줌(아이폰은 사이트가 대신 눌러 줄 수 없음).
//   · 카카오톡·네이버 앱 안에서 연 경우: "사파리/크롬으로 열어 주세요" 안내.
//   · 이미 앱으로 열었으면 아무것도 안 보임.
//
// ★ 화면을 가리는 창(팝업)은 만들지 않았습니다. 메뉴를 연 사람에게만 한 줄로 보입니다.

import { useEffect, useState } from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { registerHelper, useInstall } from "../lib/appInstall";

export function AppHelper() {
  useEffect(() => {
    // 화면이 다 뜬 뒤에 등록(첫 화면이 뜨는 속도에 영향 없게)
    const go = () => registerHelper();
    if (document.readyState === "complete") {
      const t = setTimeout(go, 1500);
      return () => clearTimeout(t);
    }
    window.addEventListener("load", go, { once: true });
    return () => window.removeEventListener("load", go);
  }, []);
  return null;
}

export function InstallRow() {
  const { ready, standalone, ios, inApp, canPrompt, prompt } = useInstall();
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  if (!ready || standalone || done) return null;

  const onClick = async () => {
    if (canPrompt) {
      const r = await prompt();
      if (r === "accepted") setDone(true);
      return;
    }
    setOpen((v) => !v);
  };

  return (
    <div className="m-install">
      <button type="button" className="m-install-btn" onClick={onClick} aria-expanded={canPrompt ? undefined : open}>
        <span className="m-install-ico" aria-hidden="true">
          <img src="/icon-192.png" alt="" width="34" height="34" />
        </span>
        <span className="m-install-text">
          <b>뉴스매매를 앱처럼 쓰기</b>
          <small>홈 화면에 설치 · 무료 · 가입 없음</small>
        </span>
        <span className="m-install-go">
          <Download size={15} aria-hidden="true" /> 설치
        </span>
      </button>
      {open && !canPrompt && (
        <div className="m-install-how">
          {inApp ? (
            <p>
              지금은 다른 앱 안에서 열린 화면이라 설치할 수 없어요. 오른쪽 위 <b>⋯</b> 메뉴에서 <b>{ios ? "Safari로 열기" : "다른 브라우저로 열기"}</b>를 누른 뒤 다시
              시도해 주세요.
            </p>
          ) : ios ? (
            <ol>
              <li>
                화면 아래(또는 위)의 <b>공유</b> 단추 <Share size={14} aria-hidden="true" /> 를 누릅니다.
              </li>
              <li>
                목록을 내려 <b>홈 화면에 추가</b> <SquarePlus size={14} aria-hidden="true" /> 를 누릅니다.
              </li>
              <li>
                오른쪽 위 <b>추가</b>를 누르면 끝.
              </li>
            </ol>
          ) : (
            <ol>
              <li>
                브라우저 오른쪽 위 <b>⋮</b> (삼성 인터넷은 아래쪽 <b>≡</b>) 메뉴를 누릅니다.
              </li>
              <li>
                <b>홈 화면에 추가</b> 또는 <b>앱 설치</b>를 누릅니다.
              </li>
              <li>
                <b>설치</b>를 누르면 끝.
              </li>
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
