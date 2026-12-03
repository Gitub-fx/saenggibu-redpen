// 빈 화면·오류 문구 시험: node tests/states.test.mjs
import { explainReadError, errorView, emptyView, cleanStamp } from '../js/states.js';
let fail = 0;
const t = (n, c, d = '') => { if (!c) fail++; console.log(c ? 'OK  ' : 'FAIL', n, c ? '' : d); };
const codes = ['unsupported', 'too-big', 'empty', 'password', 'broken', 'no-text', 'ocr-failed', 'no-content', 'network', undefined];
for (const code of codes) {
  const x = explainReadError({ code, message: '메시지' }, '파일.pdf');
  t(`${code || '알 수 없음'}: 제목·할 일·버튼`, x.title && x.tips.length && x.actions.length, JSON.stringify(x));
}
t('워드 파일 안내', /워드/.test(explainReadError({ code: 'unsupported' }, '보고서.docx').tips[0]));
t('txt → 문장 점검 버튼', explainReadError({ code: 'unsupported' }, 'a.txt').actions.includes('text'));
t('연결 끊김은 다시 시도가 먼저', explainReadError({ code: 'network' }).actions[0] === 'retry');
const v = errorView({ title: '<b>제목</b>', detail: '설명', tips: ['하나'], actions: ['pick', 'retry'] });
t('오류 상자는 role=alert, 글자는 이스케이프', /role="alert"/.test(v) && !/<b>제목/.test(v) && /data-state-act="retry"/.test(v));
t('첫 버튼만 진하게', /class="primary small" data-state-act="pick"/.test(v) && /class="ghost small" data-state-act="retry"/.test(v));
t('빈 화면', /state empty/.test(emptyView('a', 'b')));
t('도장', /stamp/.test(cleanStamp()));
console.log(fail ? `${fail} FAIL` : 'ALL PASS'); process.exit(fail ? 1 : 0);
