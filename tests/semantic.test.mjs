// AI 첨삭 시험 (네트워크 없이, Gemini 응답은 가짜로): node tests/semantic.test.mjs
import { validateInput, unmaskedPersonal, locate, parseAnswer, buildRequest, callGemini, answerText, pickGuide, SemanticError, novelWords } from '../js/semantic.js';
import handler, { rateLimit } from '../api/semantic.js';
import { markText, unitRow } from '../js/render.js';
import { requestReview, endpoint, prepareText } from '../js/ai.js';

let fail = 0;
const t = (name, cond, d = '') => { if (!cond) fail++; console.log(cond ? 'OK  ' : 'FAIL', name, cond ? '' : d); };

const text = '성실하고 책임감이 강함. 수업 시간에 매우 탁월한 모습을 보임.\n모둠 발표에서 자료를 정리함.';

// 보내기 전 검사
t('정상 입력은 통과', validateInput({ text, areaLabel: '행특', guide: [] }) === null);
t('빈 글 거절', !!validateInput({ text: '  ', areaLabel: '행특' }));
t('너무 긴 글 거절', !!validateInput({ text: '가'.repeat(2401), areaLabel: '행특' }));
t('전화번호 남으면 거절', /전화번호/.test(validateInput({ text: '연락처 010-1234-5678 로', areaLabel: '행특' }) || ''));
t('가린 전화번호는 통과', unmaskedPersonal('010-●●●●-5678').length === 0);
t('주민번호 남으면 감지', unmaskedPersonal('080101-3123456').includes('주민등록번호'));
t('발췌 6개 이상 거절', !!validateInput({ text, areaLabel: '행특', guide: Array.from({ length: 6 }, (_, i) => ({ id: 'G' + i, text: 'x' })) }));
t('보낼 글은 한 번 더 가림', prepareText('성명 김하늘 학생은 010-1234-5678', []).includes('●●●') && !/1234/.test(prepareText('010-1234-5678')));

// 인용 위치
t('인용 그대로 찾기', locate(text, '매우 탁월한').start === text.indexOf('매우 탁월한'));
const sp = locate(text, '매우탁월한 모습');
t('띄어쓰기 달라도 찾기', text.slice(sp.start, sp.end) === '매우 탁월한 모습', JSON.stringify(sp));
t('없는 인용은 -1', locate(text, '지어낸 말').start === -1);

// 응답 해석
const guide = pickGuide([{ title: '행동특성 및 종합의견', doc: '고등학교 기재요령', text: '학생의 행동특성을 구체적으로 기록' }]);
t('발췌 번호 G1', guide[0].id === 'G1' && guide[0].title === '행동특성 및 종합의견');
const answer = JSON.stringify({
  summary: '상투적 평가가 많습니다.',
  items: [
    { kind: '개별성 부족', quote: '성실하고 책임감이 강함', why: '누구에게나 쓸 수 있음', guideRef: 'G1', rewrite: '(관찰한 구체적 행동을 넣어 주세요)' },
    { kind: '근거 없는 평가', quote: '매우 탁월한 모습', why: '관찰 근거 없음', guideRef: 'G9', rewrite: '' },
    { kind: '이상한 종류', quote: '원문에 없는 문장', why: '모호', rewrite: '' },
    { kind: '문장 다듬기', quote: 'x', why: '' },
  ],
});
const parsed = parseAnswer(answer, text, guide);
t('설명 없는 지적은 버림', parsed.items.length === 3, parsed.items.length);
t('인용 위치 계산', parsed.items[0].found && parsed.items[0].start === 0);
t('발췌 번호를 제목으로', parsed.items[0].guide && parsed.items[0].guide.title === '행동특성 및 종합의견');
t('없는 발췌 번호는 지움', parsed.items[1].guide === null);
t('모르는 종류는 문장 다듬기로', parsed.items[2].kind === '문장 다듬기' && parsed.items[2].found === false);
t('코드펜스로 감싼 JSON도 읽음', parseAnswer('```json\n{"summary":"좋음","items":[]}\n```', text).summary === '좋음');
let threw = false; try { parseAnswer('not json', text); } catch (e) { threw = true; }
t('JSON 아니면 오류', threw);

// 요청 본문
const body = buildRequest({ text, areaLabel: '행동특성 및 종합의견', level: '고등학교', guide });
t('JSON 응답 형식 지정', body.generationConfig.responseMimeType === 'application/json' && body.generationConfig.responseSchema.required.includes('items'));
t('발췌와 원문을 함께 보냄', /\[G1\] 고등학교 기재요령 - 행동특성/.test(body.contents[0].parts[0].text) && body.contents[0].parts[0].text.includes('모둠 발표'));
t('지시문에 지어내지 말 것', /지어내지 않는다/.test(body.systemInstruction.parts[0].text));

// 응답 글 꺼내기
t('생각(thought) 부분은 빼고 글만', answerText({ candidates: [{ content: { parts: [{ text: '생각', thought: true }, { text: '{"a":1}' }] } }] }) === '{"a":1}');

// Gemini 호출 (가짜 fetch)
const ok = (obj, status = 200) => ({ ok: status < 300, status, json: async () => obj });
const gem = (s) => ({ candidates: [{ content: { parts: [{ text: s }] } }] });
const calls = [];
const fake404 = async (url) => { calls.push(url); return calls.length === 1 ? ok({}, 404) : ok(gem(answer)); };
const g = await callGemini(body, { apiKey: 'k', fetchImpl: fake404 });
t('첫 모델이 없으면 다음 모델', calls.length === 2 && /gemini-3\.5-flash-lite/.test(calls[1]) && g.model === 'gemini-3.5-flash-lite');
let e429; try { await callGemini(body, { apiKey: 'k', fetchImpl: async () => ok({}, 429) }); } catch (e) { e429 = e; }
t('429는 사용량 안내', e429 instanceof SemanticError && e429.status === 429 && /사용량/.test(e429.message));
let eKey; try { await callGemini(body, { apiKey: 'bad', fetchImpl: async () => ok({ error: { message: 'API key not valid' } }, 400) }); } catch (e) { eKey = e; }
t('잘못된 키 안내', eKey && /API 키/.test(eKey.message));

// 브라우저: 선생님 키로 바로 / 서버로
const viaKey = await requestReview({ text, areaLabel: '행특', level: '고등학교', guide }, { apiKey: 'k', fetchImpl: async () => ok(gem(answer)) });
t('내 키로 보내면 via=key', viaKey.via === 'key' && viaKey.items.length === 3);
let sent;
const viaServer = await requestReview({ text, areaLabel: '행특', level: '고등학교', guide: [] }, { fetchImpl: async (url, o) => { sent = { url, o }; return ok({ model: 'm', summary: 's', items: [] }); } });
t('서버로 보내면 via=server', viaServer.via === 'server' && sent.url === endpoint() && JSON.parse(sent.o.body).text === text);
let eSrv; try { await requestReview({ text, areaLabel: '행특' }, { fetchImpl: async () => ok({ error: '서버에 Gemini 키가 아직 없습니다.' }, 503) }); } catch (e) { eSrv = e; }
t('서버 503은 그대로 안내', eSrv && eSrv.status === 503 && /키가 아직/.test(eSrv.message));
t('vercel에서 열면 같은 주소', endpoint({ hostname: 'saenggibu-redpen.vercel.app' }) === '/api/semantic' && /^https:/.test(endpoint({ hostname: 'gitub-fx.github.io' })));

// 서버 함수
function mockRes() {
  const r = { code: 0, headers: {}, body: null };
  r.setHeader = (k, v) => (r.headers[k] = v);
  r.status = (c) => { r.code = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.end = () => r;
  return r;
}
const req = (o) => ({ method: 'POST', headers: { origin: 'https://gitub-fx.github.io', 'x-forwarded-for': '1.2.3.' + (o.ip || 1) }, body: o.body, socket: {} });

delete process.env.GEMINI_API_KEY;
let res = mockRes(); await handler(req({ body: { text, areaLabel: '행특' } }), res);
t('키 없으면 503', res.code === 503 && res.body.code === 'no-key');
res = mockRes(); await handler({ method: 'GET', headers: {} }, res);
t('GET은 준비 상태', res.code === 200 && res.body.ready === false);

process.env.GEMINI_API_KEY = 'server-key';
res = mockRes(); await handler({ ...req({ body: {} }), headers: { origin: 'https://evil.example' } }, res);
t('다른 사이트에서 부르면 403', res.code === 403);
res = mockRes(); await handler(req({ body: { text: '010-1234-5678 연락', areaLabel: '행특' }, ip: 2 }), res);
t('개인정보 남은 글은 400', res.code === 400 && /개인정보/.test(res.body.error));
res = mockRes(); await handler({ method: 'OPTIONS', headers: { origin: 'https://gitub-fx.github.io' } }, mockRes());
const realFetch = globalThis.fetch;
let toGoogle;
globalThis.fetch = async (url, o) => { toGoogle = { url, o }; return ok(gem(answer)); };
res = mockRes(); await handler(req({ body: { text, areaLabel: '행특', level: '고등학교', guide }, ip: 3 }), res);
globalThis.fetch = realFetch;
t('서버가 Gemini 답을 돌려줌', res.code === 200 && res.body.items.length === 3 && res.body.model, JSON.stringify(res.body));
t('서버 키는 헤더로만', toGoogle.o.headers['x-goog-api-key'] === 'server-key' && !toGoogle.url.includes('server-key'));
t('CORS 허용 주소', res.headers['Access-Control-Allow-Origin'] === 'https://gitub-fx.github.io');

// 요청 제한
let blocked = null;
for (let i = 0; i < 13; i++) blocked = rateLimit('9.9.9.9', 1_000_000 + i);
t('10분에 12번 넘으면 막음', !!blocked);
t('10분 지나면 다시 됨', rateLimit('9.9.9.9', 1_000_000 + 11 * 60 * 1000) === null);

// 고쳐 쓴 문장에 원문에 없는 말 (12/4: 실제 응답에서 '결을 따라', '매끄럽게'를 덧붙인 사례)
const wood = '교사의 빈번한 촉진을 통해 나무 재료를 사포로 다듬을 수 있음. 다듬은 재료를 순서에 맞게 조립함.';
const nw = novelWords(wood, '(제작한 작품명을 넣어 주세요) 나무 재료의 결을 따라 사포로 표면을 매끄럽게 다듬고, 순서에 맞게 부속품을 조립하여 완성함.');
t('덧붙인 말을 찾음', ['결을', '매끄럽게', '부속품을', '완성함'].every((w) => nw.includes(w)), nw);
t('원문에 있는 말·빈자리 표시는 제외', !nw.some((w) => /나무|재료|사포|다듬|순서|조립|작품명|따라/.test(w)), nw);
t('원문 사실만 쓴 문장은 없음', novelWords(wood, '나무 재료를 사포로 다듬고, 순서에 맞게 조립함.').length === 0);
t('응답 해석에 덧붙인 말 포함', parseAnswer(JSON.stringify({ summary: '', items: [{ kind: '문장 다듬기', quote: '나무 재료', why: 'x', rewrite: '나무 재료를 매끄럽게 다듬음.' }] }), wood).items[0].novel.includes('매끄럽게'));
t('지시문: 꾸밈말·세부·결과를 더하지 않음', /꾸밈말/.test(buildRequest({ text: wood, areaLabel: 'x' }).systemInstruction.parts[0].text));

// 교정지: 연필 표시는 규칙 번호를 바꾸지 않음
const rule = [{ start: 14, end: 16, match: '수업', 심각도: '확인', 항목: 'x', 메시지: 'm', 근거: '' }];
const pencil = [{ start: 0, end: 12, match: '성실하고 책임감이 강함', 심각도: 'AI', 항목: '개별성 부족', 메시지: 'm', label: '가' }];
const mk = markText(text, [...rule, ...pencil]);
t('연필 표시 + 가 번호', /class="m AI"/.test(mk.html) && /class="ref ai">가</.test(mk.html), mk.html);
t('규칙 번호는 1 그대로', /class="ref">1</.test(mk.html) && mk.notes.length === 1);
t('AI 첨삭 버튼은 key·ai 있을 때만', /data-ai="u1"/.test(unitRow({ key: 'u1', ai: true, label: '행특', text, findings: [] })) && !/data-ai=/.test(unitRow({ label: '행특', text, findings: [] })));

console.log(fail ? `\n${fail}개 실패` : '\n모두 통과');
process.exit(fail ? 1 : 0);
