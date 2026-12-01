// Vercel 서버 함수: POST /api/semantic
// Gemini API 키(GEMINI_API_KEY)는 Vercel 환경변수에만 있고 브라우저로 내려가지 않는다.
// 받는 것: 개인정보를 가린 글 한 칸 + 영역 이름 + 기재요령 발췌. 받은 글은 저장하거나 기록(log)하지 않는다.

import { buildRequest, callGemini, parseAnswer, validateInput, SemanticError, MODELS } from '../js/semantic.js';

const ALLOWED = [
  /^https:\/\/gitub-fx\.github\.io$/,
  /^https:\/\/saenggibu-redpen(?:-[\w-]+)?\.vercel\.app$/,
  /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/,
];

// 요청 제한 (서버 인스턴스 메모리 기준, 최선 노력): 한 주소당 10분에 12번, 인스턴스당 하루 300번
const WINDOW = 10 * 60 * 1000, PER_IP = 12, PER_DAY = 300;
const hits = new Map();
let day = { date: '', count: 0 };

export function rateLimit(ip, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10);
  if (day.date !== today) day = { date: today, count: 0 };
  if (day.count >= PER_DAY) return '오늘 쓸 수 있는 AI 첨삭 횟수를 다 썼습니다. 내일 다시 쓰거나, 아래 ‘내 Gemini 키로 보내기’를 써 주세요.';
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  if (list.length >= PER_IP) return '잠시 많이 보냈습니다. 10분쯤 뒤에 다시 시도해 주세요.';
  list.push(now);
  hits.set(ip, list);
  day.count++;
  if (hits.size > 5000) hits.clear();
  return null;
}

function cors(req, res) {
  const origin = req.headers.origin || '';
  if (ALLOWED.some((re) => re.test(origin))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Access-Control-Max-Age', '86400');
    return true;
  }
  return !origin; // 같은 주소에서 부르면 Origin이 없을 수 있음
}

const send = (res, status, body) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
};

export default async function handler(req, res) {
  const okOrigin = cors(req, res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method === 'GET') return send(res, 200, { ok: true, ready: !!process.env.GEMINI_API_KEY });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST로 보내 주세요.' });
  if (!okOrigin) return send(res, 403, { error: '생기부 빨간펜 화면에서만 쓸 수 있습니다.' });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return send(res, 503, { error: '서버에 Gemini 키가 아직 없습니다. ‘내 Gemini 키로 보내기’를 써 주세요.', code: 'no-key' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = null; } }
  if (!body || typeof body !== 'object') return send(res, 400, { error: '보낸 내용을 읽지 못했습니다.' });
  const input = { text: body.text, areaLabel: body.areaLabel, level: String(body.level || '').slice(0, 10), guide: body.guide || [] };
  const invalid = validateInput(input);
  if (invalid) return send(res, 400, { error: invalid });

  const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
  const limited = rateLimit(ip);
  if (limited) return send(res, 429, { error: limited });

  try {
    const models = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL, ...MODELS] : MODELS;
    const { model, raw } = await callGemini(buildRequest(input), { apiKey: key, models });
    return send(res, 200, { model, ...parseAnswer(raw, input.text, input.guide) });
  } catch (e) {
    const status = e instanceof SemanticError ? (e.status === 429 ? 429 : 502) : 502;
    // 서버 키 문제는 선생님에게 키 내용을 알리지 않는다
    const msg = e instanceof SemanticError && (e.status === 401 || e.status === 403) ? '서버의 Gemini 키에 문제가 있습니다. 관리자에게 알려 주세요.' : e.message;
    return send(res, status, { error: msg });
  }
}
