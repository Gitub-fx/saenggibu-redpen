// 범교과 학습주제·학교 창체 계획 대조 시험: node tests/cross.test.mjs
import { readFileSync } from 'fs';
import { crossCheck, buildNames, keyOf } from '../js/cross.js';
import { createChecker } from '../js/engine.js';

const data = JSON.parse(readFileSync(new URL('../data/cross_curricular.json', import.meta.url)));
const rules = JSON.parse(readFileSync(new URL('../data/rules.json', import.meta.url)));
const orgs = JSON.parse(readFileSync(new URL('../data/allowed_orgs.json', import.meta.url)));
let fail = 0;
const t = (n, c, d = '') => { if (!c) fail++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : d); };
const run = (text, level = '초등학교', area = '창체_자율자치') => crossCheck(text, { area, level }, data);
const ids = (r) => r.map((f) => f.ruleId);

t('자료: 범교과 주제 10개 이상, 세부 20개 이상', data.범교과.length >= 10 && data.범교과.reduce((n, x) => n + x.세부.length, 0) >= 20);
t('자료: 학교 창체 활동에 학교폭력 예방교육', data.학교.활동.some((a) => a.이름 === '학교폭력 예방교육'));
t('자료: 한 칸에 두 활동은 나눔, 성폭력 및 성매매는 하나', data.학교.활동.some((a) => a.이름 === '가정폭력 예방교육') && data.학교.활동.some((a) => a.이름 === '성폭력 및 성매매 예방교육'));
t('띄어쓰기 달라도 같은 이름', run('학교폭력예방교육에 참여함.').length === 0 && run('학교폭력 예방교육(2026.03.04.)에 참여함.').length === 0);
t('괄호 속 다른 이름도 인정(장애인식개선교육)', run('장애인식개선교육을 통해 친구를 돕는 방법을 앎.').length === 0);
t('학교 계획의 행사·훈련', run('지진·화재·민방공 대피 훈련에서 선생님 안내에 따라 이동함.').length === 0);
const sex = run('성교육 시간에 자신의 몸을 소중히 여기는 방법을 배움.');
t('다른 이름 → 학교교육과정 이름 안내', ids(sex)[0] === 'cross-name' && /양성평등교육/.test(sex[0].메시지) && sex[0].match === '성교육', JSON.stringify(sex));
const life = run('생명존중 교육에서 감사 편지를 씀.');
t('일부만 쓴 이름 → 전체 이름 안내', life.length === 1 && /생명존중 및 자살예방교육/.test(life[0].메시지), JSON.stringify(life));
const robot = run('교내 로봇코딩교육에 참여하여 블록을 조립함.');
t('초등: 계획에 없는 교육은 확인', ids(robot)[0] === 'cross-unknown' && robot[0].match === '로봇코딩교육', JSON.stringify(robot));
t('중·고는 점검하지 않음(자료가 초등 안내·초등 창체 계획)', run('교내 로봇코딩교육에 참여함.', '고등학교').length === 0 && run('성교육에 참여함.', '중학교').length === 0);
t('특수교육·교육 같은 말은 건너뜀', run('특수교육 대상 학생으로서 교육을 받음.').length === 0);
t('창체가 아닌 영역은 점검 안 함', run('성교육 시간에 참여함.', '초등학교', '행특').length === 0);
t('학교 계획은 초등에서만 사전에 넣음', buildNames(data, '초등학교').has(keyOf('성모 한마음 걷기')) && !buildNames(data, '고등학교').has(keyOf('성모 한마음 걷기')));
const checker = createChecker(rules, orgs, data);
t('엔진에서 함께 점검', checker.check('소방훈련에 참여함.', { level: '초등학교', area: '창체_자율자치', grade: 5 }).findings.some((f) => f.ruleId === 'cross-name'));
t('자료 없이 만든 엔진은 건너뜀', !createChecker(rules, orgs).check('소방훈련에 참여함.', { level: '초등학교', area: '창체_자율자치', grade: 5 }).findings.some((f) => f.ruleId.startsWith('cross')));
console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
