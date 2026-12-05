// 생기부 빨간펜 트레일러 (48초, 1920×1080, 30fps)
// 앞부분에 '누가 쓰는 앱인지, 무엇이 좋은지'를 먼저 보여 준다 (과제 안내 트레일러 요청 예).
import React from 'react';
import { AbsoluteFill, Img, Series, staticFile, interpolate, useCurrentFrame } from 'remotion';
import { C, F, FPS } from './theme';
import { Desk, Rise, Mark, Note, Caption, Shot, PenStroke, useProgress } from './parts';

const s = (sec: number) => Math.round(sec * FPS);

// 1. 문제 (0~5초): 학년말 학생부를 한 줄씩 다시 읽는 선생님
const Hook: React.FC = () => {
  const strike = useProgress(s(2.2), 12);
  return (
    <Desk>
      <div style={{ position: 'absolute', left: 160, top: 300, fontFamily: F.serif, fontWeight: 700, fontSize: 92, lineHeight: 1.35 }}>
        <Rise at={0}>학년말, 반 전체 학생부를</Rise>
        <Rise at={8}>
          <span style={{ position: 'relative' }}>
            한 줄씩 다시 읽고
            {/* 빨간 펜으로 긋는 취소선 */}
            <span style={{ position: 'absolute', left: -12, right: -12, top: '54%', height: 9, background: C.red, borderRadius: 6, transformOrigin: 'left', transform: `scaleX(${strike}) rotate(-1.2deg)` }} />
          </span>{' '}계신가요?
        </Rise>
      </div>
      <Note at={s(3)} size={88} style={{ position: 'absolute', left: 175, top: 590, transform: 'rotate(-3deg)' }}>파일째 넣으세요.</Note>
    </Desk>
  );
};

// 2. 누구에게, 무엇이 (5~12초)
const Who: React.FC = () => (
  <Desk>
    <div style={{ position: 'absolute', left: 160, top: 230 }}>
      <Rise at={0} style={{ position: 'relative', display: 'inline-block', fontFamily: F.sans, fontWeight: 800, fontSize: 132, letterSpacing: -2 }}>
        생기부 빨간펜
        <div style={{ position: 'absolute', left: 330, top: 160 }}><PenStroke at={10} width={460} thick={9} /></div>
      </Rise>
      <Rise at={s(1.4)} style={{ marginTop: 70, fontSize: 54, fontWeight: 600, lineHeight: 1.5 }}>
        학교생활기록부를 점검하는 <span style={{ color: C.red }}>초·중·고 선생님</span>을 위한 교정 도구
      </Rise>
      <Rise at={s(2.6)} style={{ marginTop: 26, fontSize: 40, color: C.inkSoft, lineHeight: 1.6 }}>
        나이스에서 저장한 PDF·한글 파일을 넣으면<br />2026 학교생활기록부 기재요령대로 고칠 곳을 표시합니다.
      </Rise>
    </div>
  </Desk>
);

// 3. 교정지 (12~25초): 금지는 취소선, 형식은 물결 밑줄, 확인은 형광펜
const Proof: React.FC = () => {
  const t0 = s(1.2);
  return (
    <Desk>
      <div style={{ position: 'absolute', left: 120, top: 120, width: 1680, height: 600, background: C.paper, border: '1px solid #d5dae0', display: 'grid', gridTemplateColumns: '300px 1fr 520px' }}>
        <div style={{ background: C.head, padding: '34px 28px', fontSize: 34, fontWeight: 700 }}>
          자율·자치활동
          <Rise at={s(9)} style={{ marginTop: 20, display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 26 }}>
            <span style={{ border: `2px solid ${C.red}`, color: C.red, padding: '2px 10px' }}>금지 1</span>
            <span style={{ border: `2px solid ${C.red}`, color: C.red, padding: '2px 10px' }}>형식 2</span>
            <span style={{ background: C.hl, padding: '2px 10px' }}>확인 1</span>
          </Rise>
        </div>
        <div style={{ padding: '30px 40px', fontFamily: F.serif, fontSize: 44, lineHeight: 2.05 }}>
          학교폭력예방교육(2026.03.04<Mark at={t0} kind="형식" n={1} widthEm={0.6}>~</Mark>2026.07.08.)에 참여함.
          교내 토론<Mark at={t0 + s(1.6)} kind="금지" n={2}>대회</Mark>에서 사회를 맡아 친구들의 의견을 정리하여 <Mark at={t0 + s(3.2)} kind="형식" n={3} widthEm={4}>진행하였다.</Mark>{' '}
          <Mark at={t0 + s(4.8)} kind="확인" n={4}>아버지가 의사</Mark>인 영향으로 생명과학에 관심을 가짐.
        </div>
        <div style={{ borderLeft: `2px dashed #f0a3a6`, padding: '26px 30px', display: 'flex', flexDirection: 'column', gap: 18 }}>
          <Note at={t0 + 8} size={46}>1 기간은 하이픈(-)으로</Note>
          <Note at={t0 + s(1.6) + 8} size={46}>2 대회 — 기재 불가</Note>
          <Note at={t0 + s(3.2) + 8} size={46}>3 끝은 ~함, ~임으로</Note>
          <Note at={t0 + s(4.8) + 8} size={46} color="#8a6d00">4 부모 직업 — 확인</Note>
          <Rise at={t0 + s(6.4)} style={{ fontSize: 24, color: C.inkSoft, lineHeight: 1.5, marginTop: 6 }}>메모마다 기재요령 근거와<br />‘기재요령에서 찾기’ 링크</Rise>
        </div>
      </div>
      <Caption at={s(0.4)}>금지는 취소선, 형식은 물결 밑줄, 확인은 형광펜. 선생님이 교정지처럼 읽습니다.</Caption>
    </Desk>
  );
};

// 4. 반 전체 (25~32초): 학생별로 나누고, 다른 학생과 같은 기재까지
const Class: React.FC = () => (
  <Desk>
    <Shot src={staticFile('class.png')} at={0} style={{ left: 120, top: 110, width: 900, padding: 24 }} />
    <Shot src={staticFile('same.png')} at={s(1.8)} style={{ left: 560, top: 500, width: 1240 }} />
    <Note at={s(3.2)} size={66} style={{ position: 'absolute', left: 1120, top: 190, transform: 'rotate(-3deg)' }}>7번 학생과<br />100% 같음!</Note>
    <Caption at={s(0.3)}>반 전체 파일도 학생별로 나눠 점검하고, 다른 학생·다른 학기와 같은 기재까지 찾아냅니다.</Caption>
  </Desk>
);

// 5. AI 첨삭과 개인정보 (32~40초)
const Ai: React.FC = () => (
  <Desk>
    <Shot src={staticFile('ai.png')} at={0} style={{ left: 120, top: 90, width: 1160 }} />
    <div style={{ position: 'absolute', left: 1340, top: 150, width: 470 }}>
      <Rise at={s(1)} style={{ fontFamily: F.hand, fontSize: 64, color: C.pencil, lineHeight: 1.1 }}>규칙으로 못 잡는 내용은<br />AI가 연필로</Rise>
      <Rise at={s(2.4)} style={{ marginTop: 30, fontSize: 32, lineHeight: 1.6 }}>어느 학생에게나 쓸 수 있는 문장, 관찰 없는 평가를 짚고 고쳐 쓸 문장을 제안합니다.</Rise>
      <Rise at={s(3.8)} style={{ marginTop: 26, fontSize: 30, lineHeight: 1.6, color: C.inkSoft }}>원문에 없는 말을 덧붙이면 형광 밑줄로 알려 줍니다.</Rise>
    </div>
    <Caption at={s(4.6)}>파일은 브라우저 밖으로 나가지 않습니다. AI 첨삭도 선생님이 누른 칸 하나만, 이름을 가린 채 보냅니다.</Caption>
  </Desk>
);

// 6. 마무리 (40~48초): 주소
const End: React.FC = () => {
  const f = useCurrentFrame();
  const phone = interpolate(f, [0, 20], [60, 0], { extrapolateRight: 'clamp' });
  return (
    <Desk>
      <Img src={staticFile('mobile.png')} style={{ position: 'absolute', right: 170, top: 90, height: 900, borderRadius: 36, border: `10px solid ${C.ink}`, transform: `translateY(${phone}px)`, opacity: interpolate(f, [0, 15], [0, 1], { extrapolateRight: 'clamp' }) }} />
      <div style={{ position: 'absolute', left: 160, top: 270 }}>
        <Rise at={4} style={{ position: 'relative', fontWeight: 800, fontSize: 120, letterSpacing: -2 }}>
          생기부 빨간펜
          <div style={{ position: 'absolute', left: 300, top: 150 }}><PenStroke at={14} width={420} thick={9} /></div>
        </Rise>
        <Rise at={s(1.2)} style={{ marginTop: 64, fontSize: 46, fontWeight: 600 }}>설치 없이, 휴대폰에서도</Rise>
        <Rise at={s(2)} style={{ marginTop: 26, fontSize: 44, color: C.red, fontWeight: 700 }}>gitub-fx.github.io/saenggibu-redpen</Rise>
        <Rise at={s(3)} style={{ marginTop: 40, fontSize: 30, color: C.inkSoft }}>2026 학교생활기록부 기재요령(초·중·고) 기준</Rise>
      </div>
    </Desk>
  );
};

export const TRAILER_SECONDS = [5, 7, 13, 7, 8, 8];
export const Trailer: React.FC = () => (
  <AbsoluteFill style={{ background: C.desk }}>
    <Series>
      {[Hook, Who, Proof, Class, Ai, End].map((Scene, i) => (
        <Series.Sequence key={i} durationInFrames={s(TRAILER_SECONDS[i])}>
          <Scene />
        </Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
