// AI 첨삭 보내기: ① 학교 서버(Vercel, 키는 서버에만) → 안 되면 ② 선생님 Gemini 키로 브라우저에서 바로.
// 보내기 전에 한 번 더 개인정보를 가리고, 남아 있으면 보내지 않는다.

import { buildRequest, callGemini, parseAnswer, validateInput, pickGuide, GUIDE_QUERY, SemanticError } from './semantic.js';
import { maskPersonal } from './mask.js';
import { loadGuide, searchGuide } from './guide.js';

export const SERVER = 'https://saenggibu-redpen.vercel.app/api/semantic';

/** 이 화면이 Vercel에서 열렸으면 같은 주소의 서버 함수를 쓴다 */
export function endpoint(loc = globalThis.location) {
  if (loc && /\.vercel\.app$/.test(loc.hostname)) return '/api/semantic';
  return SERVER;
}

const KEY = 'redpen.geminiKey';
const stores = () => [globalThis.sessionStorage, globalThis.localStorage].filter(Boolean);

export function getKey() {
  for (const s of stores()) { try { const k = s.getItem(KEY); if (k) return k; } catch (e) { /* 저장소 막힘 */ } }
  return '';
}
export function setKey(key, remember) {
  clearKey();
  const s = remember ? globalThis.localStorage : globalThis.sessionStorage;
  try { if (key && s) s.setItem(KEY, key.trim()); } catch (e) { /* 저장소 막힘: 이번 화면에서만 */ memoryKey = key.trim(); }
}
export function clearKey() {
  memoryKey = '';
  for (const s of stores()) { try { s.removeItem(KEY); } catch (e) { /* 무시 */ } }
}
let memoryKey = '';
export const currentKey = () => getKey() || memoryKey;

/** 서버가 키를 갖고 있는지 */
export async function serverReady(fetchImpl = fetch) {
  try {
    const r = await fetchImpl(endpoint(), { method: 'GET' });
    if (!r.ok) return false;
    return !!(await r.json()).ready;
  } catch (e) { return false; }
}

/** 보낼 글: 화면의 글을 한 번 더 가림 */
export function prepareText(text, names = []) {
  return maskPersonal(text, names).text.trim();
}

/** 영역에 맞는 기재요령 발췌 (불러오지 못하면 빈 배열) */
export async function guideFor(level, area) {
  const q = GUIDE_QUERY[area];
  if (!q) return [];
  try {
    const guide = await loadGuide(level);
    return pickGuide(searchGuide(guide, q, { limit: 3 }));
  } catch (e) { return []; }
}

/**
 * @param {{ text, areaLabel, level, guide }} input 가린 글
 * @param {{ apiKey?: string, fetchImpl?: Function }} opt apiKey가 있으면 선생님 키로 바로 보냄
 * @returns {Promise<{ via: 'server'|'key', model: string, summary: string, items: object[] }>}
 */
export async function requestReview(input, opt = {}) {
  const fetchImpl = opt.fetchImpl || fetch;
  const invalid = validateInput(input);
  if (invalid) throw new SemanticError(invalid, 400);

  if (opt.apiKey) {
    const { model, raw } = await callGemini(buildRequest(input), { apiKey: opt.apiKey, fetchImpl });
    return { via: 'key', model, ...parseAnswer(raw, input.text, input.guide) };
  }
  let r;
  try {
    r = await fetchImpl(endpoint(), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  } catch (e) {
    throw new SemanticError('학교 서버에 연결하지 못했습니다. 인터넷 연결을 확인하거나 ‘내 Gemini 키로 보내기’를 써 주세요.', 0);
  }
  let data = {};
  try { data = await r.json(); } catch (e) { /* 본문 없음 */ }
  if (!r.ok) throw new SemanticError(data.error || 'AI 첨삭 서버가 응답하지 않습니다.', r.status);
  return { via: 'server', model: data.model || '', summary: data.summary || '', items: Array.isArray(data.items) ? data.items : [] };
}
