"use client";

// app/error.js
//
// [2026-12-29 신설] 화면을 그리다 오류가 났을 때 — 예전에는 영어 오류 문구만 나왔습니다. 다시 불러오기 단추를 둡니다.

import Link from "next/link";

export default function ErrorPage({ reset }) {
  return (
    <main className="container-wide nf">
      <h1>화면을 불러오지 못했어요</h1>
      <p>잠깐 연결이 끊겼을 수 있어요. 다시 불러와 주세요.</p>
      <div className="nf-links">
        <button type="button" className="nf-main" onClick={() => reset()}>다시 불러오기</button>
        <Link href="/">홈으로</Link>
      </div>
    </main>
  );
}
