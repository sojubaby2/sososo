// app/not-found.js
//
// [2026-12-29 신설] 없는 주소로 들어왔을 때 화면. 예전에는 "404 This page could not be found."라는
//   영어 한 줄만 나오고 메뉴도 없어서, 잘못 들어온 방문자가 그대로 나갈 수밖에 없었습니다.

import Link from "next/link";
import Header from "../components/Header";

export const metadata = { title: "없는 페이지예요 | 뉴스매매", robots: { index: false } };

export default function NotFound() {
  return (
    <div>
      <Header />
      <main className="container-wide nf">
        <h1>찾으시는 페이지가 없어요</h1>
        <p>주소가 바뀌었거나 지워진 페이지예요. 아래에서 원하는 곳으로 가실 수 있어요.</p>
        <div className="nf-links">
          <Link href="/" className="nf-main">실시간 뉴스 속보</Link>
          <Link href="/themes">관련주·테마주 모음</Link>
          <Link href="/briefing">브리핑</Link>
          <Link href="/disclosure">공시 일정</Link>
        </div>
      </main>
    </div>
  );
}
