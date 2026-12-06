import React, { useEffect, useState } from 'react';
import { Composition, continueRender, delayRender } from 'remotion';
import { Trailer, TRAILER_SECONDS } from './Trailer';
import { Process, PROCESS_FRAMES } from './Process';
import { FPS } from './theme';

// 한글 글꼴(웹 글꼴)이 다 받아진 뒤에 그리도록 기다림
const WithFonts: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [handle] = useState(() => delayRender('글꼴 불러오기'));
  useEffect(() => {
    const sample = '학년말 생기부 빨간펜 교정합니다 가나다 0123 ~.';
    Promise.all([
      '700 40px "Noto Serif KR"', '400 40px "Noto Serif KR"', '400 40px "Nanum Pen Script"',
      '400 40px Pretendard', '600 40px Pretendard', '700 40px Pretendard', '800 40px Pretendard',
    ].map((f) => document.fonts.load(f, sample))).then(() => document.fonts.ready).then(() => continueRender(handle));
  }, [handle]);
  return <>{children}</>;
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Trailer"
      component={() => <WithFonts><Trailer /></WithFonts>}
      durationInFrames={TRAILER_SECONDS.reduce((a, b) => a + b, 0) * FPS}
      fps={FPS}
      width={1920}
      height={1080}
    />
    <Composition
      id="Process"
      component={() => <WithFonts><Process /></WithFonts>}
      durationInFrames={PROCESS_FRAMES}
      fps={FPS}
      width={1920}
      height={1080}
    />
  </>
);
