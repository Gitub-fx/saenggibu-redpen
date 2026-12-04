// AI 첨삭(의미 점검): 규칙으로는 못 잡는 '내용'을 Gemini에게 읽힌다.
// 브라우저(선생님 키로 바로 보낼 때)와 Vercel 서버 함수(api/semantic.js) 양쪽에서 같은 요청·해석 코드를 쓴다.
// 보내는 것은 개인정보를 가린 글 한 칸, 영역 이름, 그 영역의 기재요령 발췌뿐이다. 파일·이름·다른 칸은 보내지 않는다.

/** 무료 등급에서 쓸 수 있는 안정판 모델. 앞의 것이 없으면(404) 다음 것으로 */
export const MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite'];

export const LIMITS = { text: 2400, guide: 5, guideChars: 900 };

/** 서술형이라 AI 첨삭이 의미 있는 영역 */
export const SEMANTIC_AREAS = new Set([
  '창체_자율자치', '창체_동아리', '창체_진로', '세특_과목별', '세특_개인별', '행특', '일상생활활동',
  '자유학기_진로탐색', '자유학기_주제선택', '자유학기_예술체육', '자유학기_동아리',
]);

/** 영역마다 기재요령에서 함께 보낼 발췌를 찾는 말 */
export const GUIDE_QUERY = {
  창체_자율자치: '자율·자치활동 특기사항', 창체_동아리: '동아리활동 특기사항', 창체_진로: '진로활동 특기사항',
  세특_과목별: '세부능력 및 특기사항', 세특_개인별: '개인별 세부능력 및 특기사항', 행특: '행동특성 및 종합의견',
  일상생활활동: '일상생활 활동상황', 자유학기_진로탐색: '자유학기 진로탐색활동', 자유학기_주제선택: '자유학기 주제선택활동',
  자유학기_예술체육: '자유학기 예술·체육활동', 자유학기_동아리: '자유학기 동아리활동',
};

export const KINDS = ['개별성 부족', '근거 없는 평가', '영역 불일치', '기재요령 확인', '문장 다듬기'];

// 가리지 않은 개인정보가 남아 있으면 보내지 않는다 (mask.js와 같은 기준)
const UNMASKED = [
  { id: '주민등록번호', re: /\b\d{6}\s?-\s?[1-8]\d{6}\b/ },
  { id: '전화번호', re: /\b0\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}\b/ },
  { id: '이메일', re: /[\w.+-]+@[\w-]+\.[\w.]+/ },
];

/** @returns {string[]} 남아 있는 개인정보 종류 (없으면 빈 배열) */
export function unmaskedPersonal(text) {
  return UNMASKED.filter((u) => u.re.test(text)).map((u) => u.id);
}

/** 보낼 내용 검사. 문제가 있으면 선생님에게 보여 줄 문장을 돌려준다 */
export function validateInput({ text, areaLabel, guide = [] }) {
  if (typeof text !== 'string' || !text.trim()) return '첨삭할 글이 비어 있습니다.';
  if (text.length > LIMITS.text) return `한 번에 ${LIMITS.text}자까지 보낼 수 있습니다. 칸을 나눠 보내 주세요.`;
  if (typeof areaLabel !== 'string' || areaLabel.length > 60) return '영역 이름이 올바르지 않습니다.';
  if (!Array.isArray(guide) || guide.length > LIMITS.guide) return '기재요령 발췌가 너무 많습니다.';
  for (const g of guide) {
    if (!g || typeof g.text !== 'string' || g.text.length > LIMITS.guideChars + 200) return '기재요령 발췌가 너무 깁니다.';
    if (typeof g.id !== 'string' || String(g.title || '').length > 120 || String(g.doc || '').length > 120) return '기재요령 발췌 형식이 올바르지 않습니다.';
  }
  const left = unmaskedPersonal(text);
  if (left.length) return `가리지 않은 개인정보(${left.join(', ')})가 있어 보내지 않았습니다.`;
  return null;
}

/** 기재요령 검색 결과를 보낼 발췌 [{id:'G1', title, text}]로 줄인다 */
export function pickGuide(found) {
  const seen = new Set();
  const uniq = found.filter((x) => { const k = String(x.text || '').slice(0, 120); if (seen.has(k)) return false; seen.add(k); return true; });
  return uniq.slice(0, LIMITS.guide).map((x, i) => ({
    id: `G${i + 1}`,
    title: String(x.title || '').slice(0, 80),
    doc: String(x.doc || '').slice(0, 80),
    text: String(x.text || '').replace(/\s+\n/g, '\n').slice(0, LIMITS.guideChars),
  }));
}

const SYSTEM = `당신은 한국 초·중·고 학교생활기록부를 점검하는 경력 많은 교사입니다. 다른 교사가 쓴 기재 내용 한 칸을 읽고, 규칙 검사기(금지어·글자수·날짜 형식)가 잡지 못하는 '내용'의 문제만 짚습니다.

볼 것:
1. 개별성 부족: 어느 학생에게나 붙일 수 있는 상투적 문장(예: "성실하고 책임감이 강함")만 있고, 이 학생이 실제로 한 행동·과정·변화가 없는 곳.
2. 근거 없는 평가: 관찰한 행동 없이 "탁월함", "매우 뛰어남", "최고 수준" 같은 평가·과장만 있는 곳.
3. 영역 불일치: 이 영역이 아닌 다른 영역에 써야 할 내용(예: 행특 칸에 교과 수업 내용만, 동아리 칸에 진로 희망만).
4. 기재요령 확인: 함께 준 기재요령 발췌에 비추어 다시 확인해야 할 곳. 반드시 발췌 번호(G1 등)를 근거로 댄다.
5. 문장 다듬기: 뜻이 모호하거나 주어·서술어가 어긋난 문장.

지킬 것:
- '인용'에는 원문에서 고칠 부분을 한 글자도 바꾸지 말고 그대로, 짧게(40자 이내) 옮긴다. 원문에 없는 말은 인용하지 않는다.
- '●'는 개인정보를 가린 표시이니 지적하지 않는다.
- 금지어·날짜·특수문자·글자수는 다른 검사기가 보므로 지적하지 않는다.
- 기재요령 발췌에 없는 규정을 지어내지 않는다. 근거가 발췌에 없으면 '기재요령'은 빈칸으로 둔다.
- '고쳐쓰기'는 원문에 있는 사실만으로 다시 쓴다. 없는 활동·성과를 지어내지 않으며, 명사형 종결(~함, ~임)로 쓴다. 원문에 없는 꾸밈말(예: 매끄럽게, 꼼꼼히), 재료·도구·작품의 세부(예: 나무의 결, 부속품), 결과(예: 완성함, 향상됨)도 더하지 않는다. 문장 순서를 바꾸거나 군더더기를 덜어 내는 것은 괜찮다. 학생이 무엇을 했는지 원문에 없어서 고쳐 쓸 수 없으면 "(관찰한 구체적 행동을 넣어 주세요)"처럼 빈자리를 표시한다.
- 문제가 없으면 '지적'을 빈 배열로 두고 총평에 잘 된 점을 한 문장으로 쓴다.
- 지적은 중요한 것부터 많아야 5개.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: { type: 'STRING', description: '총평 한두 문장' },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: { type: 'STRING', enum: KINDS },
          quote: { type: 'STRING', description: '원문 그대로의 인용' },
          why: { type: 'STRING', description: '왜 고쳐야 하는지 한두 문장' },
          guideRef: { type: 'STRING', description: '근거가 된 기재요령 발췌 번호(G1 등), 없으면 빈 문자열' },
          rewrite: { type: 'STRING', description: '고쳐 쓴 문장, 없으면 빈 문자열' },
        },
        required: ['kind', 'quote', 'why'],
      },
    },
  },
  required: ['summary', 'items'],
};

/** Gemini generateContent 요청 본문 */
export function buildRequest({ text, areaLabel, level = '', guide = [] }) {
  const guideText = guide.length
    ? guide.map((g) => `[${g.id}] ${g.doc ? g.doc + ' - ' : ''}${g.title}\n${g.text}`).join('\n\n')
    : '(함께 보낸 발췌 없음)';
  const user = `학교급: ${level || '미상'}\n영역: ${areaLabel}\n\n<기재요령 발췌>\n${guideText}\n</기재요령 발췌>\n\n<기재 내용>\n${text}\n</기재 내용>\n\n위 기재 내용을 점검해 JSON으로 답하세요.`;
  return {
    systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: user }] }],
    generationConfig: { temperature: 0.2, maxOutputTokens: 4096, responseMimeType: 'application/json', responseSchema: SCHEMA },
  };
}

const squash = (s) => s.replace(/\s+/g, '');

/** 인용이 원문 어디에 있는지 (띄어쓰기 차이는 무시). 없으면 -1 */
export function locate(text, quote) {
  if (!quote) return { start: -1, end: -1 };
  const i = text.indexOf(quote);
  if (i !== -1) return { start: i, end: i + quote.length };
  const q = squash(quote);
  if (!q) return { start: -1, end: -1 };
  // 공백을 뺀 글에서 찾고 원래 위치로 되돌린다
  const map = [];
  let flat = '';
  for (let k = 0; k < text.length; k++) if (!/\s/.test(text[k])) { map.push(k); flat += text[k]; }
  const j = flat.indexOf(q);
  if (j === -1) return { start: -1, end: -1 };
  return { start: map[j], end: map[j + q.length - 1] + 1 };
}

/**
 * Gemini 응답(JSON 문자열 또는 객체)을 화면에 쓸 모양으로 바꾼다.
 * 원문에 없는 인용은 '인용 확인 안 됨'으로 표시하고, 없는 발췌 번호는 지운다.
 */
export function parseAnswer(raw, text, guide = []) {
  let data = raw;
  if (typeof raw === 'string') {
    const s = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
    try { data = JSON.parse(s); } catch (e) { throw new Error('AI 답을 읽지 못했습니다. 다시 시도해 주세요.'); }
  }
  if (!data || typeof data !== 'object') throw new Error('AI 답을 읽지 못했습니다. 다시 시도해 주세요.');
  const ids = new Map(guide.map((g) => [g.id, g]));
  const items = (Array.isArray(data.items) ? data.items : []).slice(0, 5).map((it) => {
    const quote = String(it.quote || '').trim();
    const pos = locate(text, quote);
    const ref = ids.get(String(it.guideRef || '').trim()) || null;
    return {
      kind: KINDS.includes(it.kind) ? it.kind : '문장 다듬기',
      quote,
      found: pos.start !== -1,
      start: pos.start,
      end: pos.end,
      why: String(it.why || '').trim(),
      guide: ref ? { id: ref.id, title: ref.title } : null,
      rewrite: String(it.rewrite || '').trim(),
      novel: novelWords(text, String(it.rewrite || '')),
    };
  }).filter((it) => it.why);
  return { summary: String(data.summary || '').trim(), items };
}

// 고쳐 쓴 문장에 원문에 없는 말이 들어갔는지 (AI가 사실을 덧붙이는 것을 잡으려고)
const ENDINGS = ['하였으며', '하였는데', '하였고', '하였음', '했으며', '하면서', '하여', '하고', '하며', '하는', '하게', '하기', '하다', '하였', '으로써', '으로', '에서', '에게', '까지', '부터', '처럼', '보다', '이며', '이고', '에는', '와의', '과의', '함', '임', '음', '을', '를', '이', '가', '은', '는', '에', '의', '도', '로', '과', '와', '고', '며', '게', '히', '한', '할', '된', '됨', '적', '인', '들'];
// 뜻을 더하지 않는 말(문장을 잇거나 다듬을 때 흔히 쓰는 말)은 새로 들어가도 표시하지 않음
const GLUE = new Set(['바탕', '통해', '통하', '과정', '모습', '태도', '보임', '있음', '위해', '대한', '관련', '함께', '또한', '스스로', '그리고', '이를', '이후', '자신', '학생', '활동', '수행', '참여', '부분', '내용', '방법', '경우', '때', '수', '것', '등', '및', '더', '잘', '따라', '맞게']);
const stemOf = (w) => {
  for (const e of ENDINGS) if (w.length > e.length && w.endsWith(e)) return w.slice(0, -e.length);
  return w;
};

/** @returns {string[]} 고쳐 쓴 문장에서 원문에 없는 말 (빈자리 표시 '(…)'는 빼고) */
export function novelWords(original, rewrite) {
  const src = String(original).replace(/\s+/g, '');
  const out = [];
  for (const w of String(rewrite).replace(/\([^)]*\)/g, ' ').match(/[가-힣]+/g) || []) {
    const stem = stemOf(w);
    if (GLUE.has(w) || GLUE.has(stem) || src.includes(w) || src.includes(stem)) continue;
    if (stem.length >= 3 && src.includes(stem.slice(0, 2))) continue; // 다듬어 ↔ 다듬을
    if (!out.includes(w)) out.push(w);
  }
  return out;
}

/** generateContent 응답에서 글 부분만 */
export function answerText(resp) {
  const c = resp && resp.candidates && resp.candidates[0];
  if (!c) {
    const why = resp && resp.promptFeedback && resp.promptFeedback.blockReason;
    throw new Error(why ? `AI가 답하지 않았습니다(${why}).` : 'AI가 답하지 않았습니다. 다시 시도해 주세요.');
  }
  const parts = (c.content && c.content.parts) || [];
  const t = parts.filter((p) => !p.thought && typeof p.text === 'string').map((p) => p.text).join('');
  if (!t) throw new Error(c.finishReason === 'MAX_TOKENS' ? 'AI 답이 너무 길어 끊겼습니다. 칸을 나눠 보내 주세요.' : 'AI가 빈 답을 보냈습니다. 다시 시도해 주세요.');
  return t;
}

export class SemanticError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}

/**
 * Gemini를 직접 부른다 (서버 함수, 또는 선생님 키로 브라우저에서).
 * @returns {Promise<{ model: string, raw: string }>}
 */
export async function callGemini(body, { apiKey, models = MODELS, fetchImpl = fetch }) {
  let last;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    const r = await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, body: JSON.stringify(body) });
    if (r.ok) return { model, raw: answerText(await r.json()) };
    last = r.status;
    if (r.status === 404) continue; // 이 모델이 없으면 다음 모델
    if (r.status === 400 || r.status === 401 || r.status === 403) {
      let msg = '';
      try { msg = ((await r.json()).error || {}).message || ''; } catch (e) { /* 본문 없음 */ }
      if (r.status !== 400 || /api.?key/i.test(msg)) throw new SemanticError('API 키가 올바르지 않거나 Gemini API를 쓸 수 없는 키입니다.', r.status);
      throw new SemanticError('Gemini가 요청을 받지 않았습니다. 잠시 뒤 다시 시도해 주세요.', 400);
    }
    if (r.status === 429) throw new SemanticError('무료 사용량을 다 썼습니다. 잠시 뒤(또는 내일) 다시 시도해 주세요.', 429);
    throw new SemanticError('Gemini 서버가 잠시 응답하지 않습니다. 조금 뒤 다시 시도해 주세요.', r.status);
  }
  throw new SemanticError('쓸 수 있는 Gemini 모델을 찾지 못했습니다.', last || 404);
}
