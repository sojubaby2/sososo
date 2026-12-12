"use client";
// components/magicui/BorderBeam.js
//
// [2026-12-12 추가] Magic UI(magicui.design)의 "Border Beam" — 카드 테두리를 따라 빛이 도는 효과.
//   재성님이 보내 준 영상(감각적인 웹사이트 레퍼런스 10곳)에 나온 곳에서 가져왔습니다.
//   원본(apps/www/registry/magicui/border-beam.tsx)은 TypeScript + Tailwind로 쓰여 있는데,
//   이 사이트는 Tailwind를 그래프(components/bklit)에만 켜 두었기 때문에
//   동작(움직임 계산)은 원본 그대로 두고 꾸밈말만 일반 CSS(border-beam.css)로 옮겼습니다.
//   사용 조건: MIT(자유 이용, 저작권 표시 유지) — 전문은 같은 폴더의 LICENSE.md.
//   Copyright (c) Magic UI

import { motion } from "motion/react";
import "./border-beam.css";

export const BorderBeam = ({
  className = "",
  size = 50,
  delay = 0,
  duration = 6,
  colorFrom = "#ffaa40",
  colorTo = "#9c40ff",
  transition,
  style,
  reverse = false,
  initialOffset = 0,
  borderWidth = 1,
}) => {
  return (
    <div className="border-beam" style={{ "--border-beam-width": `${borderWidth}px` }} aria-hidden="true">
      <motion.div
        className={`border-beam__light${className ? ` ${className}` : ""}`}
        style={{
          width: size,
          offsetPath: `rect(0 auto auto 0 round ${size}px)`,
          "--color-from": colorFrom,
          "--color-to": colorTo,
          ...style,
        }}
        initial={{ offsetDistance: `${initialOffset}%` }}
        animate={{
          offsetDistance: reverse
            ? [`${100 - initialOffset}%`, `${-initialOffset}%`]
            : [`${initialOffset}%`, `${100 + initialOffset}%`],
        }}
        transition={{
          repeat: Infinity,
          ease: "linear",
          duration,
          delay: -delay,
          ...transition,
        }}
      />
    </div>
  );
};

export default BorderBeam;
