// 만든 과정 소개 영상 (약 2분 50초, 1920×1080, 30fps, 자막만)
// 재료: screenshots/의 고치기 전/후 화면, CHECKLIST.md의 '바꾼 이유', PROMPTS.md의 '선생님이 AI에게 한 말'
import React from 'react';
import { AbsoluteFill, Img, Series, staticFile, interpolate, useCurrentFrame } from 'remotion';
import { C, F, FPS } from './theme';
import { Desk, Rise, Note, PenStroke, useProgress } from './parts';

const s = (sec: number) => Math.round(sec * FPS);

/** 장면 위 머리: 단계 이름과 날짜 */
const Head: React.FC<{ step: string; title: string; date: string }> = ({ step, title, date }) => (
  <div style={{ position: 'absolute', left: 100, top: 52, right: 100, display: 'flex', alignItems: 'baseline', gap: 26 }}>
    <Rise at={0} style={{ fontFamily: F.hand, fontSize: 54, color: C.red }}>{step}</Rise>
    <Rise at={3} style={{ fontSize: 46, fontWeight: 800, letterSpacing: -1 }}>{title}</Rise>
    <Rise at={6} style={{ marginLeft: 'auto', fontSize: 28, color: C.inkSoft }}>{date}</Rise>
  </div>
);

/** AI에게 한 말 (PROMPTS.md 그대로) */
const Prompt: React.FC<{ at: number; who?: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, who = '선생님이 AI에게 한 말', children, style }) => (
  <Rise at={at} style={{ position: 'absolute', background: C.paper, border: '1px solid #d5dae0', borderLeft: `6px solid ${C.ink}`, padding: '18px 26px', ...style }}>
    <div style={{ fontSize: 22, fontWeight: 700, color: C.inkSoft, marginBottom: 6 }}>{who}</div>
    <div style={{ fontFamily: F.serif, fontSize: 29, lineHeight: 1.55 }}>“{children}”</div>
  </Rise>
);

/** 바꾼 이유 (CHECKLIST.md) */
const Reason: React.FC<{ at: number; items: string[]; style?: React.CSSProperties }> = ({ at, items, style }) => (
  <div style={{ position: 'absolute', ...style }}>
    <Rise at={at} style={{ fontFamily: F.hand, fontSize: 46, color: C.red, marginBottom: 6 }}>바꾼 이유</Rise>
    {items.map((t, i) => (
      <Rise key={i} at={at + 10 + i * 14} style={{ fontSize: 30, lineHeight: 1.5, marginBottom: 8, paddingLeft: 26, textIndent: -26 }}>
        <span style={{ color: C.red, fontWeight: 800 }}>— </span>{t}
      </Rise>
    ))}
  </div>
);

/** 화면 캡처 액자 */
const Frame: React.FC<{ at: number; src: string; label: string; tone: 'before' | 'after'; style: React.CSSProperties; fit?: 'contain' | 'cover'; pos?: string }> = ({ at, src, label, tone, style, fit = 'contain', pos = 'top' }) => (
  <Rise at={at} style={{ position: 'absolute', ...style }}>
    <div style={{ fontSize: 26, fontWeight: 700, marginBottom: 10, color: tone === 'before' ? C.inkSoft : C.red }}>{label}</div>
    <div style={{ width: '100%', height: 'calc(100% - 46px)', background: C.paper, border: `${tone === 'after' ? 3 : 1}px solid ${tone === 'after' ? C.red : '#c6ccd3'}`, overflow: 'hidden' }}>
      <Img src={staticFile(src)} style={{ width: '100%', height: '100%', objectFit: fit, objectPosition: pos, filter: tone === 'before' ? 'saturate(.85)' : 'none' }} />
    </div>
  </Rise>
);

/** 고치기 전/후 장면 (가로 두 칸 + 아래 요청·이유) */
const Compare: React.FC<{
  step: string; title: string; date: string;
  before: { src: string; label: string; fit?: 'contain' | 'cover' }; after: { src: string; label: string; fit?: 'contain' | 'cover' };
  prompt: React.ReactNode; promptWho?: string; reasons: string[];
}> = ({ step, title, date, before, after, prompt, promptWho, reasons }) => {
  const arrow = useProgress(s(1.6), 14);
  return (
    <Desk>
      <Head step={step} title={title} date={date} />
      <Frame at={s(0.4)} src={before.src} label={before.label} tone="before" fit={before.fit} style={{ left: 100, top: 150, width: 800, height: 500 }} />
      <svg width={120} height={60} style={{ position: 'absolute', left: 900, top: 370, overflow: 'visible' }}>
        <path d="M 10 30 C 40 18, 70 40, 104 28 M 88 14 L 106 28 L 88 44" fill="none" stroke={C.red} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - arrow} />
      </svg>
      <Frame at={s(1.6)} src={after.src} label={after.label} tone="after" fit={after.fit} style={{ left: 1020, top: 150, width: 800, height: 500 }} />
      <Prompt at={s(3)} who={promptWho} style={{ left: 100, top: 700, width: 800 }}>{prompt}</Prompt>
      <Reason at={s(5)} items={reasons} style={{ left: 1020, top: 680, width: 800 }} />
    </Desk>
  );
};

// ---------- 장면들 ----------

const Title: React.FC = () => (
  <Desk>
    <div style={{ position: 'absolute', left: 160, top: 260 }}>
      <Rise at={0} style={{ fontFamily: F.hand, fontSize: 64, color: C.red }}>만든 과정</Rise>
      <Rise at={6} style={{ position: 'relative', fontSize: 128, fontWeight: 800, letterSpacing: -2, marginTop: 10 }}>
        생기부 빨간펜
        <div style={{ position: 'absolute', left: 320, top: 150 }}><PenStroke at={18} width={440} thick={9} /></div>
      </Rise>
      <Rise at={s(1.6)} style={{ marginTop: 70, fontSize: 40, lineHeight: 1.6, color: C.inkSoft }}>
        AI가 처음 만들어 준 화면에서 멈추지 않고 3주 동안 고친 기록<br />
        2026.11.19 ~ 12.06 · 커밋한 날 15일 · 고친 항목 32줄(CHECKLIST.md)
      </Rise>
    </div>
  </Desk>
);

const Start: React.FC = () => (
  <Desk>
    <Head step="출발" title="선생님의 첫 요청" date="11/19 ~ 11/22" />
    <Prompt at={s(0.5)} style={{ left: 100, top: 170, width: 860 }}>파싱자료 폴더안의 자료를 바탕으로 우리학교 선생님들이 작성한 학교생활기록부를 점검하는 앱을 … 바로 만들지 말고 계획부터 해보자</Prompt>
    <Prompt at={s(3)} style={{ left: 100, top: 430, width: 860 }}>학기말 나이스 시스템에서 작성하면 pdf 또는 한글 파일로 생기부가 출력되. 이파일을 첨부하면 점검해주는 앱이면 좋겠어</Prompt>
    <Rise at={s(6)} style={{ position: 'absolute', left: 100, top: 690, width: 860, fontSize: 32, lineHeight: 1.6 }}>
      먼저 2026 기재요령(초·중·고)과 학교 유의사항을 영역별로 나눠 <b>파싱자료</b>로 만들고, 그 규칙으로 점검 엔진을 만들었습니다.
    </Rise>
    <Frame at={s(1.5)} src="p-v0.png" label="AI가 처음 준 화면 (11/22, v0)" tone="before" fit="cover" style={{ left: 1040, top: 150, width: 780, height: 760 }} />
  </Desk>
);

const Scan: React.FC = () => {
  const f = useCurrentFrame();
  const n = Math.round(interpolate(f, [s(4), s(7)], [57, 5], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }));
  return (
    <Desk>
      <Head step="실제 파일" title="선생님이 넣어 준 진짜 학생부로 고치기" date="11/25 ~ 12/4" />
      <Prompt at={s(0.4)} style={{ left: 100, top: 170, width: 860 }}>붙여넣기해서 점검도 되지만 개인정보를 가린 한글이나 pdf파일을 점검했으면 좋겠어</Prompt>
      <Rise at={s(2)} style={{ position: 'absolute', left: 100, top: 420, width: 860, fontSize: 31, lineHeight: 1.65 }}>
        나이스 한글 출력물(전공과)과 스캔한 초5 PDF를 넣어 보니, 표 칸·쪽 머리글·출력 날짜를 잘못 읽어 거짓 경고가 쏟아졌습니다. 실제 파일은 분석에만 쓰고 저장소에는 올리지 않았습니다.
      </Rise>
      <div style={{ position: 'absolute', left: 1060, top: 170, width: 760 }}>
        <Rise at={s(3)} style={{ fontSize: 30, color: C.inkSoft }}>스캔 PDF 거짓 경고</Rise>
        <div style={{ fontSize: 230, fontWeight: 800, color: n > 5 ? C.ink : C.red, lineHeight: 1, marginTop: 10, fontVariantNumeric: 'tabular-nums' }}>{f >= s(3) ? `${n}건` : ''}</div>
        <Reason at={s(7.5)} style={{ position: 'relative', marginTop: 30 }} items={[
          '쪽마다 찍힌 출력일·쪽 번호를 지움',
          '줄이 바뀐 자리를 문장 끝으로 보지 않음',
          '표를 칸 단위로 펼쳐 과목별 세특을 따로 점검',
          '학생부가 아닌 한글 파일에 “교정 없음” 도장 → 안내로',
        ]} />
      </div>
    </Desk>
  );
};

const Asks: React.FC = () => (
  <Desk>
    <Head step="요청" title="그 밖에 선생님이 AI에게 한 말" date="PROMPTS.md" />
    {[
      ['바른한글(구 한국어 맞춤법/문법 검사기)를 활용해서 맞춤법 검사를 하고 싶어', '→ 문장 복사 + 검사기 새 창'],
      ['초등학교 기재요령 저장했어. 파싱해서 파싱자료 폴더에도 넣어주고 앱개발에 참고해줘', '→ 초등 지원, 기재요령 찾아보기'],
      ['범교과 학습 주제 … 파일을 파싱자료에 넣어 앱에 사용해', '→ 창체 교육 이름을 학교 계획과 대조'],
      ['교수님이 기말 과제 안내 페이지에 … 추가 내용 업로드 해줬어 이것도 반영해줘', '→ 제출 전 확인 도구, 감점 기준'],
      ['직접 니가 해줘', '→ Vercel 연결(로그인·인증·키는 선생님이 직접)'],
    ].map(([q, a], i) => (
      <Rise key={i} at={s(0.4) + i * s(1.6)} style={{ position: 'absolute', left: 100, top: 170 + i * 160, width: 1720, display: 'grid', gridTemplateColumns: '1100px 1fr', gap: 40, alignItems: 'center' }}>
        <div style={{ background: C.paper, border: '1px solid #d5dae0', borderLeft: `6px solid ${C.ink}`, padding: '16px 24px', fontFamily: F.serif, fontSize: 28, lineHeight: 1.5 }}>“{q}”</div>
        <div style={{ fontFamily: F.hand, fontSize: 44, color: C.red }}>{a}</div>
      </Rise>
    ))}
  </Desk>
);

const AiRewrite: React.FC = () => {
  const hl = useProgress(s(3.6), 14);
  const words = ['결을', '매끄럽게', '부속품을', '완성함'];
  const before = '(제작한 작품명을 넣어 주세요) 나무 재료의 결을 따라 사포로 표면을 매끄럽게 다듬고, 정해진 순서에 맞게 부속품을 조립하여 완성함.';
  const parts = before.split(new RegExp(`(${words.join('|')})`));
  return (
    <Desk>
      <Head step="비교 6" title="AI 첨삭이 없는 사실을 덧붙임" date="12/2 → 12/4" />
      <Rise at={s(0.4)} style={{ position: 'absolute', left: 100, top: 160, width: 1720, fontSize: 30, color: C.inkSoft }}>원문: 교사의 빈번한 촉진을 통해 나무 재료를 사포로 다듬을 수 있음. 다듬은 재료를 순서에 맞게 조립함.</Rise>
      <div style={{ position: 'absolute', left: 100, top: 240, width: 1720, background: C.paper, border: '1px solid #d5dae0', padding: '26px 34px' }}>
        <Rise at={s(1)} style={{ fontSize: 24, fontWeight: 700, color: C.inkSoft }}>Gemini가 고쳐 쓴 문장 (배포 사이트 실제 응답)</Rise>
        <Rise at={s(1.4)} style={{ fontFamily: F.serif, fontSize: 38, lineHeight: 1.8, marginTop: 6 }}>
          {parts.map((p, i) => words.includes(p)
            ? <span key={i} style={{ backgroundImage: `linear-gradient(${C.hl}, ${C.hl})`, backgroundSize: `${hl * 100}% 45%`, backgroundPosition: '0 85%', backgroundRepeat: 'no-repeat' }}>{p}</span>
            : <span key={i}>{p}</span>)}
        </Rise>
        <Rise at={s(4.4)} style={{ fontSize: 28, color: '#6b5600', marginTop: 4 }}>고친 뒤: 원문에 없는 말: 결을, 매끄럽게, 부속품을, 완성함. 학생이 실제로 그랬는지 확인한 뒤 쓰세요.</Rise>
      </div>
      <Prompt at={s(5.5)} style={{ left: 100, top: 640, width: 800 }}>Gemini API 키를 발급 받았어. ①과 ② 중 어느 방식으로 할게, 원래대로 12/1에 진행하자</Prompt>
      <Reason at={s(7)} style={{ left: 1020, top: 620, width: 800 }} items={[
        '하지 않은 활동이 학생부에 들어가면 안 됨',
        '지시문에 “꾸밈말·세부·결과를 더하지 않는다” 추가',
        '고친 문장을 원문과 대 보고 없는 말에 형광 밑줄',
      ]} />
    </Desk>
  );
};

const End: React.FC = () => (
  <Desk>
    <div style={{ position: 'absolute', left: 160, top: 220 }}>
      <Rise at={0} style={{ fontFamily: F.hand, fontSize: 60, color: C.red }}>정리</Rise>
      {[
        '고친 항목 32줄: 디자인 · 기능 · API(Gemini, 배포 사이트에서 작동)',
        '시험 200건 넘게: 규칙·표 읽기·개인정보 가리기·화면 상태',
        '실제 학생 파일은 분석에만, 저장소에는 가상 학생 자료만',
        '영상 두 편도 Remotion 코드로 (video/ 폴더)',
      ].map((t, i) => (
        <Rise key={i} at={s(0.6) + i * 12} style={{ fontSize: 42, lineHeight: 1.5, marginTop: 14 }}>
          <span style={{ color: C.red, fontWeight: 800 }}>— </span>{t}
        </Rise>
      ))}
      <Rise at={s(3)} style={{ marginTop: 60, fontSize: 46, fontWeight: 700, color: C.red }}>gitub-fx.github.io/saenggibu-redpen</Rise>
      <Rise at={s(3.4)} style={{ marginTop: 14, fontSize: 30, color: C.inkSoft }}>github.com/Gitub-fx/saenggibu-redpen</Rise>
    </div>
  </Desk>
);

const MobileCompare: React.FC = () => {
  const arrow = useProgress(s(1.6), 14);
  const phone = (src: string, at: number, left: number, label: string, tone: 'before' | 'after') => (
    <Rise at={at} style={{ position: 'absolute', left, top: 150 }}>
      <div style={{ fontSize: 26, fontWeight: 700, marginBottom: 10, color: tone === 'before' ? C.inkSoft : C.red }}>{label}</div>
      <Img src={staticFile(src)} style={{ height: 820, borderRadius: 30, border: `8px solid ${tone === 'after' ? C.red : '#9aa3ad'}` }} />
    </Rise>
  );
  return (
    <Desk>
      <Head step="비교 4" title="휴대폰 첫 화면" date="12/3" />
      {phone('p-before-mobile.png', s(0.4), 100, '고치기 전', 'before')}
      <svg width={120} height={60} style={{ position: 'absolute', left: 520, top: 520, overflow: 'visible' }}>
        <path d="M 10 30 C 40 18, 70 40, 104 28 M 88 14 L 106 28 L 88 44" fill="none" stroke={C.red} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - arrow} />
      </svg>
      {phone('p-after-mobile.png', s(1.6), 660, '고친 뒤', 'after')}
      <Note at={s(2.6)} size={54} style={{ position: 'absolute', left: 1080, top: 360, transform: 'rotate(-3deg)' }}>파일 칸이 첫 화면에!</Note>
      <Prompt at={s(3.4)} who="AI에게 맡긴 작업" style={{ left: 1080, top: 470, width: 740 }}>모바일 화면, 빈 화면, 오류 상태(읽을 수 없는 PDF, 네트워크 오류 등). 전/후 캡처 (12/3 예약 작업)</Prompt>
      <Reason at={s(5.4)} style={{ left: 1080, top: 720, width: 740 }} items={['휴대폰으로 열면 바로 파일을 넣어야 함', '휴대폰엔 끌어다 놓기가 없음 → ‘눌러서 학생부 파일 고르기’']} />
    </Desk>
  );
};

// ---------- 순서와 길이(초) ----------
const SCENES: [React.FC, number][] = [
  [Title, 7],
  [Start, 14],
  [() => (
    <Compare step="비교 1" title="첫 화면: AI 기본 디자인 → 교정지" date="11/22 → 11/29"
      before={{ src: 'p-before-home.png', label: '고치기 전 · AI가 처음 준 모양' }}
      after={{ src: 'p-after-home.png', label: '고친 뒤 · 빨간펜 교정지' }}
      prompt="학년말 학생부 점검이니 나이스 출력물 위에 빨간 펜으로 교정하는 장면으로, 보라 그라데이션·가운데 제목·이모지 카드 3장은 빼자 (11/28 디자인 전면 수정 계획)"
      promptWho="선생님과 정한 디자인 요청"
      reasons={['보라 그라데이션 → 흰 종이·먹색, 빨강은 교정 표시에만', '가운데 제목+시작하기 → 왼쪽 설명 + 교정 예시', '이모지 카드 3장 삭제, 명조·Pretendard·손글씨']} />
  ), 22],
  [() => (
    <Compare step="비교 2" title="점검 결과: 목록 → 원문 위 교정 부호" date="11/24 → 11/29"
      before={{ src: 'p-before-marks.png', label: '고치기 전 · 문장 전체 표시가 안쪽을 덮음' }}
      after={{ src: 'p-after-marks.png', label: '고친 뒤 · 번호 달린 교정 부호 + 여백 메모' }}
      prompt="점검 결과를 원문 밑줄 + 여백 메모로, 문장 전체 표시가 안쪽 표시를 덮는 문제 해결 (11/29 예약 작업)"
      promptWho="AI에게 맡긴 작업"
      reasons={['‘대회’·‘반장’ 표시가 문장 전체 형광펜에 가려 보이지 않음', '선생님은 교정지처럼 원문에서 바로 고칠 곳을 봄', '금지 취소선 · 형식 물결 밑줄 · 확인 형광펜으로 구분']} />
  ), 20],
  [() => (
    <Compare step="비교 3" title="반 전체 결과: 요약 → 학생별 교정지" date="11/27 → 11/29"
      before={{ src: 'p-before-class.png', label: '고치기 전 · 건수만 보임' }}
      after={{ src: 'p-after-class.png', label: '고친 뒤 · 칸마다 원문과 근거', fit: 'cover' }}
      prompt="반 전체 파일을 학생별로 나누고, 다른 학생과 같은 세특까지 (11/27 예약 작업)"
      promptWho="AI에게 맡긴 작업"
      reasons={['현장점검에서 가장 많이 지적된 것이 ‘동일 기재’', '건수만으로는 어느 칸을 고칠지 모름', '고칠 곳 없는 칸은 접어 두어 긴 파일도 빨리 훑음']} />
  ), 18],
  [Scan, 18],
  [MobileCompare, 16],
  [() => (
    <Compare step="비교 5" title="오류 상태: 빨간 글자 한 줄 → 할 일 안내" date="12/3"
      before={{ src: 'p-before-error.png', label: '고치기 전 · 무엇을 할지 모름' }}
      after={{ src: 'p-after-error.png', label: '고친 뒤 · 형식별 안내와 버튼' }}
      prompt="읽을 수 없는 파일, 연결이 끊겼을 때도 선생님이 다음에 할 일을 알 수 있게"
      promptWho="선생님과 정한 요청"
      reasons={['워드·엑셀·사진·txt마다 다른 안내', '연결 끊김을 ‘파일 손상’으로 오해하지 않게 구분', '[다시 시도] [다른 파일 고르기]로 바로 회복']} />
  ), 15],
  [AiRewrite, 17],
  [Asks, 12],
  [End, 10],
];

export const PROCESS_FRAMES = SCENES.reduce((n, [, sec]) => n + s(sec), 0);
export const Process: React.FC = () => (
  <AbsoluteFill style={{ background: C.desk }}>
    <Series>
      {SCENES.map(([Scene, sec], i) => (
        <Series.Sequence key={i} durationInFrames={s(sec)}><Scene /></Series.Sequence>
      ))}
    </Series>
  </AbsoluteFill>
);
