// 나이스 출력물 칸 단위 분리 시험: node tests/record.test.mjs
// tests/fixtures/neis_hwp_가상.md 는 실제 나이스 한글 출력물(kordoc 변환)과 같은 표 구조로 만든 가상 자료
import fs from 'fs';
import { splitRecord, extractItems, recordChecks, tableToGrid } from '../js/record.js';
import { similarity } from '../js/engine.js';
import { maskPersonal } from '../js/mask.js';

let fail = 0;
const t = (name, cond, d = '') => { if (!cond) fail++; console.log(cond ? 'OK  ' : 'FAIL', name, cond ? '' : d); };
const md = fs.readFileSync(new URL('./fixtures/neis_hwp_가상.md', import.meta.url), 'utf8');

const g = tableToGrid('<table><tr><td rowspan="2">A</td><td>B</td></tr><tr><td>C</td></tr></table>');
t('rowspan 펼치기', g[1][0] === g[0][0] && g[1][1].text === 'C');

const secs = splitRecord(md);
t('영역 7개 찾기', secs.map((s) => s.key).join(',') === '인적사항,학적사항,출결상황,진로지도상황,교과학습발달상황,창의적 체험활동상황,행동특성 및 종합의견', secs.map((s) => s.key));
const items = extractItems(secs);
const labels = items.map((i) => i.label);
t('세특 4칸', items.filter((i) => i.area === '세특_과목별').length === 4, labels);
t('세특 이름: 1학년 2학기 목공예', labels.includes('1학년 2학기 목공예'), labels);
t('창체 영역 구분', items.some((i) => i.area === '창체_자율자치') && items.some((i) => i.area === '창체_동아리'), labels);
t('진로지도 머리줄 제외', items.filter((i) => i.section === '진로지도상황').length === 1, labels);
const att = items.find((i) => i.area === '출결_특기사항');
t('출결: 기타결석 3', att && att.meta.기타결석 === 3, JSON.stringify(att));
t('행특 1칸', items.filter((i) => i.area === '행특').length === 1);

const rec = recordChecks(items, similarity);
const ids = rec.map((r) => r.ruleId);
t('학기 간 동일 세특', rec.some((r) => r.ruleId === 'dup-semester' && items[r.item].label === '1학년 2학기 목공예'), ids);
t('학년도와 맞지 않는 날짜(2019)', rec.some((r) => r.ruleId === 'year-mismatch' && r.match === '2019.12.20.'), ids);
t('문장 반복', ids.includes('dup-sentence'), ids);
t('기타결석 3일 ≠ 특기사항 1일', ids.includes('attend-sum'), ids);

// 같은 과목 학기 간: 칸은 달라도 옮겨 쓴 문장은 문장 단위로 (12/2)
const sem = [
  { section: '교과학습발달상황', label: '1학년 1학기 국어', area: '세특_과목별', meta: { 과목: '국어', 학년: 1 }, text: '시를 읽고 떠오르는 장면을 그림으로 표현함. 모둠 낭독에서 친구의 발표를 끝까지 듣고 칭찬하는 말을 건넴.' },
  { section: '교과학습발달상황', label: '1학년 2학기 국어', area: '세특_과목별', meta: { 과목: '국어', 학년: 1 }, text: '짧은 설명문을 읽고 중심 낱말에 밑줄을 그어 요약함. 모둠 낭독에서 친구의 발표를 끝까지 듣고 칭찬하는 말을 건넴.' },
  { section: '교과학습발달상황', label: '1학년 1학기 수학', area: '세특_과목별', meta: { 과목: '수학', 학년: 1 }, text: '참여함.' },
  { section: '교과학습발달상황', label: '1학년 2학기 과학', area: '세특_과목별', meta: { 과목: '과학', 학년: 1 }, text: '참여함.' },
  { section: '교과학습발달상황', label: '1학년 2학기 수학', area: '세특_과목별', meta: { 과목: '수학', 학년: 1 }, text: '참여함.' },
];
const sr = recordChecks(sem, similarity);
const ss = sr.find((r) => r.ruleId === 'dup-semester-sentence');
t('학기 간 옮겨 쓴 문장 표시', ss && sem[ss.item].label === '1학년 2학기 국어' && sem[1].text.slice(ss.start, ss.end).startsWith('모둠 낭독'), JSON.stringify(sr));
t('짧은 칸은 다른 과목끼리 비교하지 않음', !sr.some((r) => r.ruleId === 'dup-semester' && sem[r.item].label.includes('과학')), JSON.stringify(sr));
t('같은 과목의 똑같은 짧은 칸은 동일 기재', sr.some((r) => r.ruleId === 'dup-semester' && sem[r.item].label === '1학년 2학기 수학'), JSON.stringify(sr));

const m = maskPersonal(md);
t('쪽 아래 "이름 / 가상인" 가리기', !/이름 \/ 가상인/.test(m.text), m.text.split('\n').slice(-1)[0]);
console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
