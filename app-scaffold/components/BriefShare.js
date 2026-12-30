"use client";

// components/BriefShare.js
//
// [2026-12-29 신설] 브리핑 "사진으로 공유" 단추. 사진 만드는 일은 lib/briefImage.js.
//   단추 → 사진 만들기(몇 초) → 미리보기 창 → 공유하기(휴대폰) / 사진 복사(PC) / 사진 저장
//   왜 바로 공유 창을 안 띄우나: 브라우저는 "방금 손으로 누른 순간"에만 공유 창을 허락합니다. 사진을 만드는 몇 초 사이에
//   그 허락이 끝나서 막히기 때문에, 다 만든 뒤 한 번 더 눌러 공유하게 했습니다.

//
// [2026-12-30] 재성님: "핸드폰에서 사진저장하기 눌러도 사진첩에 저장이 안돼 / 아이폰 기준"
//   아이폰은 웹페이지의 "내려받기"를 사진첩이 아니라 "파일" 앱에 넣습니다. 사진첩에 넣는 길은 두 가지뿐입니다.
//     ① 공유 창의 "이미지 저장"   ② 사진을 길게 눌러 "사진 앱에 저장"
//   그래서 아이폰에서는 "사진첩에 저장" 단추가 ①을 열고, ②도 되게 길게 누르기를 이 사진에서만 풀었습니다(globals.css).
//   공유 창에 글(title·text)을 같이 넘기면 "이미지 저장"이 안 보일 수 있어 사진 파일만 넘깁니다.

import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Share2, Download, Copy, Check, X, Loader2 } from "lucide-react";
import { makeBriefImage, makeCalendarImage, makeThemeImage } from "../lib/briefImage";

// [2026-12-30] 경제 캘린더용 — 재성님: "경제캘린더도 버튼 만들어줘"
export function CalendarShare() {
  return <PhotoShare label="경제 일정" make={() => makeCalendarImage(90)} file={() => `calendar-${new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10)}`} alt="뉴스매매 경제 캘린더: 앞으로 90일 주요 발표 일정" />;
}

// [2026-12-30] 테마별 관련주(한국 + 미국). data 는 lib/briefImage.js 의 makeThemeImage 에 그대로 넘김
export function ThemeShare({ data }) {
  return <PhotoShare label="관련주" make={() => makeThemeImage(data)} file={() => `theme-${new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10)}`} alt={`뉴스매매: ${data.title}`} />;
}

export default function BriefShare({ path, slug, title }) {
  return <PhotoShare label="브리핑" make={() => makeBriefImage(path)} file={() => `briefing-${slug}`} alt={`뉴스매매 브리핑: ${title}`} />;
}

// 단추 + 미리보기 창(공용). make: 사진(PNG)을 만들어 돌려주는 함수, file: 파일 이름(영어)
function PhotoShare({ label, make: makeImage, file: fileName, alt }) {
  const [state, setState] = useState("idle"); // idle | busy | error
  const [shot, setShot] = useState(null); // { url, file }
  const [copied, setCopied] = useState(false);
  const [touch, setTouch] = useState(false);
  const [ios, setIos] = useState(false);
  const dlg = useRef(null);

  useEffect(() => {
    setTouch(window.matchMedia("(pointer: coarse)").matches);
    // 요즘 아이패드는 자기를 맥이라고 알려서 손가락 터치 여부로 구분
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
  }, []);
  useEffect(() => {
    if (shot && dlg.current && !dlg.current.open) dlg.current.showModal();
    return () => {
      if (shot) URL.revokeObjectURL(shot.url);
    };
  }, [shot]);

  async function make() {
    if (state === "busy") return;
    setState("busy");
    try {
      const blob = await makeImage();
      const file = new File([blob], `newsmeme-${fileName()}.png`, { type: "image/png" });
      setShot({ url: URL.createObjectURL(blob), file });
      setState("idle");
    } catch (e) {
      console.error("[photo share]", e);
      setState("error");
    }
  }
  async function share() {
    try {
      await navigator.share({ files: [shot.file] });
    } catch {
      // 공유 창을 닫음
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": shot.file })]);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  const canShare = Boolean(shot && touch && navigator.canShare?.({ files: [shot.file] }));
  const canCopy = Boolean(shot && !touch && typeof ClipboardItem !== "undefined" && navigator.clipboard?.write);

  return (
    <span className="bf-share">
      <button type="button" className="bf-share-btn" onClick={make} disabled={state === "busy"}>
        {state === "busy" ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <ImageIcon size={15} aria-hidden="true" />}
        <span aria-live="polite">{state === "busy" ? "만드는 중" : state === "error" ? "다시 시도하기" : "사진 공유"}</span>
      </button>
      {shot && (
        <dialog ref={dlg} className="bf-shot" aria-label={`${label} 사진`} onClose={() => setShot(null)} onClick={(e) => e.target === dlg.current && dlg.current.close()}>
          <div className="bf-shot-in">
            <div className="bf-shot-head">
              <b>{label} 사진이 준비됐어요</b>
              <button type="button" onClick={() => dlg.current.close()} aria-label="닫기">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="bf-shot-view">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot.url} alt={alt} />
            </div>
            {ios ? (
              <p className="bf-shot-tip">
                {canShare ? (
                  <>
                    아래 단추를 누르고, 뜨는 창에서 <b>이미지 저장</b>을 누르면 사진첩에 들어가요.
                  </>
                ) : (
                  <>
                    위 사진을 <b>길게 눌러</b> 나오는 메뉴에서 저장을 누르면 사진첩에 들어가요.
                  </>
                )}
              </p>
            ) : (
              touch && !canShare && <p className="bf-shot-tip">저장이 안 되면 사진을 길게 눌러 저장하세요.</p>
            )}
            <div className="bf-shot-acts">
              {ios && canShare && (
                <button type="button" className="main" onClick={share}>
                  <Download size={16} aria-hidden="true" /> 사진첩에 저장
                </button>
              )}
              {ios && canShare && (
                <button type="button" onClick={share}>
                  <Share2 size={16} aria-hidden="true" /> 공유하기
                </button>
              )}
              {!ios && canShare && (
                <button type="button" className="main" onClick={share}>
                  <Share2 size={16} aria-hidden="true" /> 공유하기
                </button>
              )}
              {canCopy && (
                <button type="button" className="main" onClick={copy}>
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? "복사됐어요" : "사진 복사"}
                </button>
              )}
              {!ios && (
                <a href={shot.url} download={shot.file.name}>
                  <Download size={16} aria-hidden="true" /> 사진 저장
                </a>
              )}
              {ios && !canShare && (
                <button type="button" onClick={() => dlg.current.close()}>
                  닫기
                </button>
              )}
            </div>
          </div>
        </dialog>
      )}
    </span>
  );
}
