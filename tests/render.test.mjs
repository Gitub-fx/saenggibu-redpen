// 교정지 그리기 시험: node tests/render.test.mjs
import { markText, unitRow } from '../js/render.js';
let fail = 0;
const t = (name, cond, d = '') => { if (!cond) fail++; console.log(cond ? 'OK  ' : 'FAIL', name, cond ? '' : d); };

const text = '위 학생은 교내 토론대회에서 진행하였다.';
const fs = [
  { start: 0, end: 5, match: '위 학생은', 심각도: '확인', 항목: '학생 지칭 표현', 메시지: 'm', 근거: 'g' },
  { start: 9, end: 13, match: '토론대회', 심각도: '금지', 항목: '대회', 메시지: 'm', 근거: 'g' },
  { start: 11, end: 13, match: '대회', 심각도: '금지', 항목: '대회', 메시지: 'm', 근거: 'g' },
  { start: 0, end: 0, match: '', 심각도: '형식', 항목: '글자수 초과', 메시지: 'm', 근거: 'g' },
];
const r = markText(text, fs);
t('겹친 표시도 글자가 사라지지 않음', r.html.replace(/<[^>]+>|\d/g, '') === text, r.html);
t('번호 3개(범위 있는 지적)', (r.html.match(/class="ref"/g) || []).length === 3, r.html);
t('칸 전체 지적은 메모 맨 앞', r.notes[0].ns.length === 0 && r.notes[0].f.항목 === '글자수 초과');
t('같은 지적은 한 메모로 (대회 2곳 → 번호 2, 3)', r.notes.length === 3 && r.notes[2].ns.join(',') === '2,3', JSON.stringify(r.notes.map((x) => x.ns)));
t('겹친 조각에 금지 표시', /class="m 금지"[^>]*>대회</.test(r.html), r.html);
t('HTML 특수문자 처리', markText('<b>&', []).html === '&lt;b&gt;&amp;');
const row = unitRow({ label: '행특', text, findings: fs, bytes: 900, maxBytes: 900 });
t('칸 줄에 이름·건수·바이트', row.includes('행특') && row.includes('금지 2') && row.includes('900/900 byte'), row.slice(0, 200));
console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
