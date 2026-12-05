// 트레일러·과정 영상이 함께 쓰는 조각: 종이, 빨간 펜 줄, 손글씨 메모, 자막
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { C, F } from './theme';

/** 0→1 진행값 (from 프레임부터 dur 프레임 동안) */
export const useProgress = (from: number, dur: number) => {
  const f = useCurrentFrame();
  return interpolate(f, [from, from + dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
};

/** 나타나기: 아래에서 살짝 올라오며 */
export const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties; dy?: number }> = ({ at, children, style, dy = 18 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - at, fps, config: { damping: 200 } });
  return <div style={{ opacity: s, transform: `translateY(${(1 - s) * dy}px)`, ...style }}>{children}</div>;
};

export const Desk: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill style={{ background: C.desk, fontFamily: F.sans, color: C.ink }}>{children}</AbsoluteFill>
);

/** 빨간 펜으로 긋는 손그림 밑줄 (글자 아래) */
export const PenStroke: React.FC<{ at: number; dur?: number; width: number; y?: number; thick?: number }> = ({ at, dur = 12, width, y = 0, thick = 5 }) => {
  const p = useProgress(at, dur);
  return (
    <svg width={width + 10} height={24} style={{ position: 'absolute', left: -2, top: y - 12, overflow: 'visible' }}>
      <path d={`M 2 14 C ${width * 0.3} 8, ${width * 0.7} 16, ${width} 9`} fill="none" stroke={C.red} strokeWidth={thick} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  );
};

/** 교정 부호가 붙는 낱말: kind에 따라 취소선·물결 밑줄·형광펜 */
export const Mark: React.FC<{ at: number; kind: '금지' | '형식' | '확인'; children: string; n?: number | string; widthEm?: number }> = ({ at, kind, children, n, widthEm }) => {
  const p = useProgress(at, 10);
  const w = (widthEm ?? children.length) * 1;
  return (
    <span style={{ position: 'relative', display: 'inline-block', whiteSpace: 'nowrap' }}>
      {kind === '확인' && (
        <span style={{ position: 'absolute', left: -2, right: -2, top: '18%', bottom: '8%', background: C.hl, transformOrigin: 'left', transform: `scaleX(${p})`, zIndex: 0 }} />
      )}
      <span style={{ position: 'relative', zIndex: 1 }}>{children}</span>
      {kind === '금지' && <span style={{ position: 'absolute', left: 0, top: '55%', width: '100%' }}><MeasuredStroke at={at} em={w} /></span>}
      {kind === '형식' && <span style={{ position: 'absolute', left: 0, top: '100%', width: '100%' }}><MeasuredStroke at={at} em={w} wavy /></span>}
      {n !== undefined && <sup style={{ color: C.red, fontFamily: F.sans, fontWeight: 700, fontSize: '0.5em', marginLeft: 2, opacity: p }}>{n}</sup>}
    </span>
  );
};

// 글자 크기(em)를 픽셀로 바꿔 펜 줄 길이를 맞춤 (부모 글자 크기 기준)
const MeasuredStroke: React.FC<{ at: number; em: number; wavy?: boolean }> = ({ at, em, wavy }) => (
  <span style={{ position: 'absolute', left: 0, top: 0, width: `${em}em`, height: 1 }}>
    <svg viewBox={`0 -10 100 20`} preserveAspectRatio="none" style={{ position: 'absolute', left: 0, top: -10, width: '100%', height: 20, overflow: 'visible' }}>
      <StrokePath at={at} wavy={wavy} />
    </svg>
  </span>
);
const StrokePath: React.FC<{ at: number; wavy?: boolean }> = ({ at, wavy }) => {
  const p = useProgress(at, 10);
  const d = wavy ? 'M0 2 ' + Array.from({ length: 12 }, (_, i) => `Q ${i * 8.33 + 4.16} ${i % 2 ? 7 : -3} ${(i + 1) * 8.33} 2`).join(' ') : 'M0 0 C 30 -2, 70 2, 100 -1';
  return <path d={d} fill="none" stroke={C.red} strokeWidth={wavy ? 2.2 : 3.2} vectorEffect="non-scaling-stroke" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />;
};

/** 여백 손글씨 메모 */
export const Note: React.FC<{ at: number; children: React.ReactNode; color?: string; size?: number; style?: React.CSSProperties }> = ({ at, children, color = C.red, size = 48, style }) => {
  const p = useProgress(at, 14);
  return (
    <div style={{ fontFamily: F.hand, fontSize: size, color, lineHeight: 1.15, clipPath: `inset(0 ${100 - p * 100}% 0 0)`, ...style }}>{children}</div>
  );
};

/** 화면 아래 자막 띠 */
export const Caption: React.FC<{ at: number; children: React.ReactNode; until?: number }> = ({ at, children, until }) => {
  const f = useCurrentFrame();
  const inP = useProgress(at, 10);
  const out = until ? interpolate(f, [until - 8, until], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
  return (
    <div style={{ position: 'absolute', left: 120, right: 120, bottom: 64, opacity: inP * out, fontFamily: F.sans, fontSize: 40, fontWeight: 600, color: C.ink, lineHeight: 1.45 }}>
      <span style={{ borderLeft: `6px solid ${C.red}`, paddingLeft: 24, display: 'block' }}>{children}</span>
    </div>
  );
};

/** 앱 화면 캡처를 종이처럼 띄움 */
export const Shot: React.FC<{ src: string; at: number; style?: React.CSSProperties; scaleFrom?: number }> = ({ src, at, style, scaleFrom = 1.04 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: f - at, fps, config: { damping: 200 } });
  return (
    <img src={src} style={{ position: 'absolute', opacity: s, transform: `scale(${scaleFrom - (scaleFrom - 1) * s})`, boxShadow: '0 1px 0 rgba(0,0,0,.08), 0 18px 40px rgba(29,35,43,.10)', border: `1px solid #d5dae0`, background: C.paper, ...style }} />
  );
};
