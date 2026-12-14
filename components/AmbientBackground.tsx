"use client";

import { useEffect, useRef } from "react";
import { subscribeScreenLoading } from "@/lib/screen-loading";
import { startAmbientAnimation } from "@/lib/ambient-animation";

export default function AmbientBackground() {
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (rootRef.current) return startAmbientAnimation(rootRef.current, subscribeScreenLoading);
  }, []);
  return <div ref={rootRef} className="ambient-background" aria-hidden="true">
    <svg className="ambient-silhouettes" viewBox="0 0 1440 1000" preserveAspectRatio="xMidYMid slice" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1">
        <path d="M1030 230V110h170v120m30-30V70h130v130"/>
        <path d="M-160 1040a530 530 0 0 1 660-360M-140 1060a530 530 0 0 1 660-360"/>
        <path d="m1210 700 20 8-66 202-136-47Z" fill="currentColor" stroke="none"/>
        <rect x="1207" y="684" width="32" height="20" rx="8" transform="rotate(22 1223 694)" fill="currentColor" stroke="none"/>
      </g>
    </svg>
    <div className="ambient-spots">
      {[0, 1, 2, 3, 4].map(index => <span key={index}><i /></span>)}
    </div>
  </div>;
}
