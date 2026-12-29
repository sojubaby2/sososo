"use client";

// components/BriefShare.js
//
// [2026-12-29 신설] 브리핑 "사진으로 공유" 단추. 사진 만드는 일은 lib/briefImage.js.
//   단추 → 사진 만들기(몇 초) → 미리보기 창 → 공유하기(휴대폰) / 사진 복사(PC) / 사진 저장
//   왜 바로 공유 창을 안 띄우나: 브라우저는 "방금 손으로 누른 순간"에만 공유 창을 허락합니다. 사진을 만드는 몇 초 사이에
//   그 허락이 끝나서 막히기 때문에, 다 만든 뒤 한 번 더 눌러 공유하게 했습니다.

import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Share2, Download, Copy, Check, X, Loader2 } from "lucide-react";
import { makeBriefImage } from "../lib/briefImage";

export default function BriefShare({ path, slug, title }) {
  const [state, setState] = useState("idle"); // idle | busy | error
  const [shot, setShot] = useState(null); // { url, file }
  const [copied, setCopied] = useState(false);
  const [touch, setTouch] = useState(false);
  const dlg = useRef(null);

  useEffect(() => setTouch(window.matchMedia("(pointer: coarse)").matches), []);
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
      const blob = await makeBriefImage(path);
      const file = new File([blob], `newsmeme-briefing-${slug}.png`, { type: "image/png" });
      setShot({ url: URL.createObjectURL(blob), file });
      setState("idle");
    } catch (e) {
      console.error("[briefing image]", e);
      setState("error");
    }
  }
  async function share() {
    try {
      await navigator.share({ files: [shot.file], title: `뉴스매매 브리핑 — ${title}` });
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
        <dialog ref={dlg} className="bf-shot" aria-label="브리핑 사진" onClose={() => setShot(null)} onClick={(e) => e.target === dlg.current && dlg.current.close()}>
          <div className="bf-shot-in">
            <div className="bf-shot-head">
              <b>브리핑 사진이 준비됐어요</b>
              <button type="button" onClick={() => dlg.current.close()} aria-label="닫기">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className="bf-shot-view">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={shot.url} alt={`뉴스매매 브리핑: ${title}`} />
            </div>
            {touch && !canShare && <p className="bf-shot-tip">저장이 안 되면 사진을 길게 눌러 저장하세요.</p>}
            <div className="bf-shot-acts">
              {canShare && (
                <button type="button" className="main" onClick={share}>
                  <Share2 size={16} aria-hidden="true" /> 공유하기
                </button>
              )}
              {canCopy && (
                <button type="button" className="main" onClick={copy}>
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />} {copied ? "복사됐어요" : "사진 복사"}
                </button>
              )}
              <a href={shot.url} download={shot.file.name}>
                <Download size={16} aria-hidden="true" /> 사진 저장
              </a>
            </div>
          </div>
        </dialog>
      )}
    </span>
  );
}
