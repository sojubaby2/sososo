"use client";
// components/FxBits.js
//
// [2026-12-12 신설] 재성님: (레퍼런스 사이트 영상을 보여주며) "내가 보내준 영상에서 쓸만한걸로 바꿔볼순없어?"
//   영상에 나온 곳의 실제 부품을 가져와 홈 화면에 끼우는 "연결 부품" 모음입니다.
//   원본 부품은 components/reactbits(React Bits) · components/magicui(Magic UI)에 그대로 들어 있고,
//   여기서는 우리 색·크기에 맞춰 값만 정해서 내보냅니다. 효과를 바꾸고 싶으면 이 파일의 숫자만 고치면 됩니다.
//
//   SpotPanel  — 옆 칸 카드. 마우스를 따라 은은한 빛이 움직이고 테두리가 빛남(React Bits · Spotlight Card)
//   Shiny      — 글자 위로 빛이 지나감(React Bits · Shiny Text)
//   Count      — 숫자가 바뀔 때 굴러가듯 올라감(React Bits · Count Up)
//   LeadBeam   — 맨 위 큰 속보의 테두리를 따라 빛이 돎(Magic UI · Border Beam)
//
//   3D·화면 전환 같은 큰 효과는 일부러 뺐습니다(속보가 늦게 뜨는 느낌, 휴대폰 버벅임, 광고 가림).
//   휴대폰(760px 이하)에서는 빛 효과를 꺼 둡니다 — app/globals.css 맨 아래 "영상 속 부품" 묶음.

import { useEffect, useState } from "react";
import SpotlightCard from "./reactbits/SpotlightCard";
import ShinyText from "./reactbits/ShinyText";
import CountUp from "./reactbits/CountUp";
import { BorderBeam } from "./magicui/BorderBeam";

// 옆 칸 카드 — 예전 <section className="panel …" aria-label="…"> 자리에 그대로 바꿔 끼움
export function SpotPanel({ className = "", label, children }) {
  return (
    <SpotlightCard
      role="region"
      aria-label={label}
      className={`panel ${className} nm-spot`}
      theme="light"
      spotlightColor="var(--amber)"
      intensity={0.4}
      spotlightSize={260}
      softness={0.8}
      borderGlow={1}
      proximity={70}
      flare={false}
    >
      {children}
    </SpotlightCard>
  );
}

// 글자 위로 빛이 지나감. color = 평소 글자색, shine = 지나가는 빛 색.
//   색을 "var(--ink-soft)"처럼 사이트 색 이름으로 주면 밝은 화면·어두운 화면에 맞는 실제 색으로 바꿔서 넘깁니다
//   (원본 부품은 색 이름을 직접 읽지 못해서, 여기서 실제 색을 읽어 줍니다).
function useCssColor(value) {
  const [color, setColor] = useState(null);
  useEffect(() => {
    const m = /^var\((--[\w-]+)\)$/.exec(String(value || "").trim());
    if (!m) { setColor(value); return undefined; }
    const read = () => setColor(getComputedStyle(document.documentElement).getPropertyValue(m[1]).trim() || null);
    read();
    const obs = new MutationObserver(read); // 밝은 화면 ↔ 어두운 화면을 바꾸면 다시 읽음
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "class"] });
    return () => obs.disconnect();
  }, [value]);
  return color;
}

export function Shiny({ children, color, shine = "#ffffff", speed = 2.2, delay = 2.4, className = "" }) {
  const c = useCssColor(color);
  const sh = useCssColor(shine);
  if (!c || !sh) return <span className={className}>{children}</span>; // 색을 읽기 전(첫 순간)에는 그냥 글자
  return (
    <ShinyText color={c} shineColor={sh} speed={speed} delay={delay} shineWidth={46} className={className}>
      {children}
    </ShinyText>
  );
}

// 숫자가 바뀌면 이전 값에서 새 값으로 올라감(처음 뜰 때는 0에서)
export function Count({ value, className = "" }) {
  const n = Number(value);
  if (!Number.isFinite(n)) return <span className={className}>{value}</span>;
  return <CountUp to={n} from={0} duration={0.9} separator="," trigger="load" className={className} />;
}

// 맨 위 큰 속보 테두리의 빛 — 속보 색(빨강)에서 강조색(호박색)으로
export function LeadBeam() {
  return <BorderBeam size={150} duration={7} borderWidth={2} colorFrom="var(--breaking)" colorTo="var(--amber)" />;
}
