// 기재요령 찾아보기: data/guide/<학교급>.json(파싱자료에서 만든 조각 색인)을 브라우저 안에서 검색한다.

const cache = new Map();

export async function loadGuide(level, base = './data/guide/') {
  if (!cache.has(level)) {
    cache.set(level, fetch(`${base}${encodeURIComponent(level)}.json`).then((r) => {
      if (!r.ok) throw new Error('guide not found');
      return r.json();
    }).catch((e) => { cache.delete(level); throw e; }));
  }
  return cache.get(level);
}

const norm = (s) => s.replace(/[\s·ㆍ･]/g, '');

/** 검색어를 낱말로 나눔 (따옴표로 묶은 말은 하나로) */
export function terms(q) {
  const out = [];
  q.replace(/"([^"]+)"|(\S+)/g, (m, a, b) => { const t = norm(a || b); if (t) out.push(t); return m; });
  return out;
}

/**
 * @param {{items: object[]}} guide
 * @param {string} q 검색어
 * @param {{ area?: string, limit?: number }} opt
 */
export function searchGuide(guide, q, opt = {}) {
  const ts = terms(q);
  if (!ts.length) return [];
  const results = [];
  for (const it of guide.items) {
    if (opt.area && it.area !== opt.area) continue;
    const body = norm(it.text), title = norm(it.title + it.doc);
    let score = 0, hits = 0;
    for (const t of ts) {
      const inBody = body.split(t).length - 1;
      const inTitle = title.split(t).length - 1;
      if (inBody || inTitle) hits++;
      score += Math.min(inBody, 6) + inTitle * 6;
    }
    if (!hits) continue;
    if (hits === ts.length) score += 10 * ts.length;
    results.push({ it, score, hits });
  }
  results.sort((a, b) => b.hits - a.hits || b.score - a.score);
  return results.slice(0, opt.limit || 20).map(({ it, score }) => ({ ...it, score, snippet: snippet(it.text, ts) }));
}

/** 처음 걸린 낱말 앞뒤를 잘라 보여 줄 글 */
export function snippet(text, ts, width = 90) {
  let at = -1;
  for (const t of ts) {
    const re = new RegExp(t.split('').map((c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s·ㆍ･]*'));
    const m = text.match(re);
    if (m && (at === -1 || m.index < at)) at = m.index;
  }
  if (at === -1) return text.slice(0, width * 2);
  const s = Math.max(0, at - width), e = Math.min(text.length, at + width);
  return (s > 0 ? '…' : '') + text.slice(s, e) + (e < text.length ? '…' : '');
}

/** 점검 결과(규칙 id)에서 찾아볼 말 */
export const RULE_QUERY = {
  contest: '대회', 'lang-test': '공인어학시험', 'outside-award': '교외상', 'cert-test': '인증시험', 'mock-exam': '모의고사',
  paper: '논문', book: '도서출간', patent: '지식재산권', overseas: '해외 활동', parents: '부모 사회·경제적 지위', scholarship: '장학',
  university: '대학명', organization: '기관명 교육관련기관', lecturer: '강사명', license: '자격증', 'school-name': '학교명',
  'ai-refer': '생성형', 'ai-markdown': '생성형', 'ai-ending': '명사형', 'special-char': '특수문자', english: '영문',
  'date-format': '기간 입력', 'attend-days': '기타결석 사유', 'attend-sum': '기타결석 사유', 'attend-recognized': '출석인정결석',
  'attend-disease': '질병', 'officer-term': '임원 재임기간', 'officer-term-end': '임원 재임기간', 'officer-kind': '임원의 종류', 'cross-name': '학교교육계획', 'cross-unknown': '학교교육계획', 'officer-term-order': '임원 재임기간', 'officer-term-split': '재임 기간이 2개 학년', length: '최대 글자수',
  'dup-semester': '세부능력 및 특기사항', 'dup-student': '세부능력 및 특기사항', 'dup-sentence': '세부능력 및 특기사항', 'dup-semester-sentence': '세부능력 및 특기사항', 'dup-student-sentence': '세부능력 및 특기사항', 'dup-class-sentence': '세부능력 및 특기사항',
};
