// 학생별 분리·학생 간 동일 기재 시험: node tests/analyze.test.mjs
import fs from 'fs';
import { analyzeDocument, splitStudents, studentNumber } from '../js/analyze.js';
import { createChecker } from '../js/engine.js';
const rules = JSON.parse(fs.readFileSync(new URL('../data/rules.json', import.meta.url), 'utf8'));
const orgs = JSON.parse(fs.readFileSync(new URL('../data/allowed_orgs.json', import.meta.url), 'utf8'));
const checker = createChecker(rules, orgs);
let fail = 0;
const t = (name, cond, d = '') => { if (!cond) fail++; console.log(cond ? 'OK  ' : 'FAIL', name, cond ? '' : d); };

const md = fs.readFileSync(new URL('./fixtures/neis_hwp_반전체_가상.md', import.meta.url), 'utf8');
const chunks = splitStudents(md);
t('3명으로 나누기', chunks.length === 3, chunks.length);
t('번호 읽기', chunks.map(studentNumber).join(',') === '5,6,7', chunks.map(studentNumber));

const r = analyzeDocument({ name: '반전체.hwpx', kind: 'hwpx', markdown: md, text: '' }, checker, { names: [] });
t('칸 단위 모드', r.mode === 'record', r.mode);
t('학생 이름표', r.students.map((s) => s.label).join(',') === '5번 학생,6번 학생,7번 학생', r.students.map((s) => s.label));
const dup = r.students[1].units.find((u) => u.label === '1학년 1학기 목공예').findings.find((f) => f.ruleId === 'dup-student');
t('6번 목공예 = 5번 목공예 (학생 간 동일)', dup && /5번 학생/.test(dup.메시지), JSON.stringify(dup));
const s3 = r.students[2].units.find((u) => u.label === '1학년 1학기 목공예');
t('7번 목공예는 다름', !s3.findings.some((f) => f.ruleId === 'dup-student'), JSON.stringify(s3.findings));
const att6 = r.students[1].units.find((u) => u.area === '출결_특기사항');
t('6번 출결 3일=3일 통과', !att6.findings.some((f) => f.ruleId === 'attend-sum'), JSON.stringify(att6.findings));
const att5 = r.students[0].units.find((u) => u.area === '출결_특기사항');
t('5번 출결 3일≠1일', att5.findings.some((f) => f.ruleId === 'attend-sum'));
const json = JSON.stringify(r);
t('결과에 이름이 없음', !/가상인|나상인|다상인/.test(json));

// 한 학생 PDF(섹션 모드)
const one = analyzeDocument({ name: 'a.pdf', kind: 'pdf', text: '1. 인적·학적사항\n성명 김가상\n6. 창의적 체험활동상황\n교내 토론대회에 참여함.', rawText: '' }, checker, {});
t('한 학생 PDF', one.students.length === 1 && one.mode === 'sections' && one.total.금지 === 1, JSON.stringify(one.total));
// 문장 단위 비교 (12/2): 칸 전체는 달라도 같은 문장이 있는 곳 표시
const 학생 = (no, 행특) => `학교생활기록부\n1. 인적·학적사항\n학적 사항 없음\n8. 행동특성 및 종합의견\n${행특}\n번호 / ${no}`;
const common = '학급 행사 준비에 적극적으로 참여하며 친구들과 협력하는 태도를 보임.';
const cls = [
  학생(1, `${common} 쉬는 시간마다 교실 화분에 물을 주고 잎의 변화를 관찰해 기록장에 적음.`),
  학생(2, `${common} 도서 정리 당번을 맡아 반납된 책을 분류 번호 순서대로 꽂아 둠.`),
  학생(3, `${common} 체육 시간에 줄넘기 횟수를 매일 세어 그래프로 나타내고 목표를 세움.`),
  학생(4, `점심시간에 혼자 있는 친구에게 먼저 말을 걸고 함께 보드게임을 하자고 제안함. 쉬는 시간마다 교실 화분에 물을 주고 잎의 변화를 관찰해 기록장에 적음.`),
].join('\n');
const rc = analyzeDocument({ name: 'cls.pdf', kind: 'pdf', text: cls, rawText: cls }, checker, {});
const hf = (i) => rc.students[i].units.find((u) => u.area === '행특').findings;
t('4명으로 나눔', rc.students.length === 4, rc.students.length);
t('3명 이상 같은 문장은 반 전체 표시', [0, 1, 2].every((i) => hf(i).some((f) => f.ruleId === 'dup-class-sentence' && f.match.startsWith('학급 행사'))), JSON.stringify(hf(0)));
t('칸 전체는 달라서 동일 기재는 아님', !hf(1).some((f) => f.ruleId === 'dup-student'), JSON.stringify(hf(1)));
const pair = hf(3).find((f) => f.ruleId === 'dup-student-sentence');
t('두 학생만 같은 문장은 문장 단위로', pair && pair.match.startsWith('쉬는 시간마다') && /1번 학생/.test(pair.메시지), JSON.stringify(hf(3)));
t('같은 문장 표시는 한 번만', hf(0).filter((f) => f.start === hf(0).find((g) => g.match.startsWith('쉬는'))?.start).length === 1, JSON.stringify(hf(0)));
console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
