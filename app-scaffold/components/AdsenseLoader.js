"use client";

// components/AdsenseLoader.js
//
// [2026-12-18 신설] 구글 애드센스 광고 코드를 "화면이 다 그려진 뒤에" 불러옵니다.
//   재성님: "메인홈화면 하단에 앵커광고가 안뜨는거같은데 왜그런지 확인좀"
//
// 왜 이렇게 하나(원인):
//   · 예전에는 광고 코드를 app/layout.js의 <head>에 바로 넣어서, 화면이 완성되기 전에 광고 코드가 먼저 돌았습니다.
//   · 광고 코드는 돌자마자 화면(body)에 "자동 광고용 칸"을 하나 끼워 넣습니다. 앵커 광고·전면 광고가 이 칸에서 나옵니다.
//   · 그런데 홈 화면은 서버가 미리 만들어 둔 화면과 브라우저가 그린 화면이 자주 어긋납니다
//     ("10분 전" 같은 시간 글자가 그 사이에 "11분 전"으로 바뀌는 식). 어긋나면 화면을 통째로 다시 그리는데,
//     이때 구글이 끼워 넣은 칸까지 같이 지워져서 홈에서는 앵커 광고·전면 광고가 거의 안 나왔습니다(12/18 확인: 9번 중 1번만 나옴).
//   · 다른 페이지(종목·테마 등)는 화면이 어긋나지 않아서 정상으로 나옵니다.
//
// 고친 방법:
//   · 화면이 다 그려진 뒤(useEffect)에 광고 코드를 불러옵니다 → 구글의 칸이 지워질 일이 없습니다.
//     같은 조건으로 홈에서 시험했을 때 3번 중 3번 앵커 광고가 나왔습니다.
//   · 광고 칸(components/AdSlot.js)은 그대로 둡니다. 코드가 늦게 와도 요청은 줄 서 있다가 차례로 처리됩니다.
//   · 사이트 소유 확인은 public/ads.txt 와 app/layout.js의 google-adsense-account 표시가 대신합니다.
//
// ★ 예전 방식으로 되돌리려면: app/layout.js에서 <AdsenseLoader /> 줄을 지우고, <head> 안에 광고 코드 <script> 태그를 다시 넣으면 됩니다.

import { useEffect } from "react";
import { AD_CLIENT } from "../lib/ads";

export default function AdsenseLoader() {
  useEffect(() => {
    // 이미 불러왔으면 다시 넣지 않음(페이지를 옮겨 다녀도 한 번만)
    if (document.querySelector("script[data-nm-adsense]")) return;
    const s = document.createElement("script");
    s.async = true;
    s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`;
    s.crossOrigin = "anonymous";
    s.setAttribute("data-nm-adsense", "");
    document.head.appendChild(s);
  }, []);
  return null;
}
