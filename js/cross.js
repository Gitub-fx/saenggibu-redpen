// 창체에 쓴 교육·훈련 이름을 범교과 학습주제(충청북도교육청)와 학교 창체 계획(충주성모학교 2026, 초등)에 대 본다.
// 근거: 초등 기재요령 창체 ➍-나 '정규교육과정 또는 학교교육계획에 의해 실시한 … 활동은 자율·자치활동 특기사항에 입력',
//       ➌-다 '학교교육계획에 따라 학교가 주최하고 주관한 체험활동'만 입력 가능.
// 자료: data/cross_curricular.json (tools/build_cross.py가 파싱자료에서 만듦)

export const CROSS_AREAS = new Set(['창체_자율자치', '창체_진로']);
const 근거 = '초등 기재요령 창체 ➍-나·➌-다(학교교육계획에 의한 활동), 범교과 학습주제별 학교교육과정 편성·운영(충북), 충주성모학교 2026 창체 시간 배당';

export const keyOf = (s) => String(s).replace(/[\s·ㆍ‧･()（）/,\-]/g, '');

// 자주 쓰는 다른 이름 → 학교교육과정의 이름
const ALIAS = {
  성교육: '양성평등교육', 성폭력예방교육: '성폭력 및 성매매 예방교육', 성매매예방교육: '성폭력 및 성매매 예방교육',
  장애인식개선교육: '장애이해교육', 장애인권교육: '장애인 인권교육', 자살예방교육: '생명존중 및 자살예방교육', 생명존중교육: '생명존중 및 자살예방교육',
  응급처치교육: '심폐소생술 등 응급처치교육', 심폐소생술교육: '심폐소생술 등 응급처치교육', 영양교육: '건강한 식생활 및 영양교육', 식생활교육: '건강한 식생활 및 영양교육',
  금연교육: '흡연예방 교육', 흡연예방교육: '흡연예방 교육', 환경교육: '기후위기 대응 및 환경교육', 기후위기교육: '기후위기 대응 및 환경교육',
  정보윤리교육: '정보통신윤리교육', 사이버윤리교육: '정보통신윤리교육', 스마트폰중독예방교육: '지능정보서비스 과의존 예방교육', 인터넷중독예방교육: '지능정보서비스 과의존 예방교육',
  학폭예방교육: '학교폭력 예방교육', 도박예방교육: '학생도박 예방교육', 교권침해예방교육: '교육활동 침해행위 예방교육', 화재대피훈련: '지진·화재·민방공 대피 훈련',
  소방훈련: '지진·화재·민방공 대피 훈련', 지진대피훈련: '지진·화재·민방공 대피 훈련', 민방공훈련: '지진·화재·민방공 대피 훈련', 생존수영교육: '기초수영 및 생존수영',
  진로교육: '진로이해 및 탐색교육', 경제교육: '경제·금융 교육', 금융교육: '경제·금융 교육',
};
// 이름처럼 보여도 활동명이 아닌 말
const STOP = new Set(['교육', '특수교육', '정규교육', '학교교육', '교과교육', '방과후교육', '가정교육', '기초교육', '훈련', '사전교육', '안전교육을통해']);

/**
 * 점검에 쓸 이름 사전
 * @param {object} data cross_curricular.json
 * @param {string} level 학교급. 학교 창체 계획은 초등학교일 때만 씀
 */
export function buildNames(data, level) {
  const names = new Map(); // key → { name, from }
  const add = (name, from, official = name) => { const k = keyOf(name); if (k && !names.has(k)) names.set(k, { name: official, from }); };
  for (const t of data.범교과 || []) {
    add(t.주제, '범교과 학습주제');
    for (const s of t.세부) {
      const base = s.이름.replace(/\s*\(.*?\)\s*/g, '').trim();
      add(base, `범교과 ‘${t.주제}’`);
      for (const inner of s.이름.match(/\(([^)]+)\)/g) || []) add(inner.slice(1, -1), `범교과 ‘${t.주제}’`, base);
    }
  }
  if (level === '초등학교' && data.학교) {
    for (const a of data.학교.활동) {
      if (a.영역 === '동아리활동' || a.영역 === '봉사활동') continue;
      add(a.이름, `${data.학교.이름} ${data.학교.학년도} 창체 계획(${a.영역})`);
      add(a.이름.replace(/\(.*?\)/g, ''), `${data.학교.이름} ${data.학교.학년도} 창체 계획(${a.영역})`, a.이름);
    }
  }
  for (const [alias, official] of Object.entries(ALIAS)) {
    const hit = names.get(keyOf(official));
    if (hit && !names.has(keyOf(alias))) names.set(keyOf(alias), { ...hit, alias: true });
  }
  return names;
}

const JOSA = /(에서는|에서|으로|에게|에는|과|와|을|를|이|가|은|는|에|의|도|로|을통해|를통해)$/;

/** 글에서 '…교육', '…훈련'으로 끝나는 활동 이름 후보와 위치 */
export function candidates(text) {
  const tokens = [...text.matchAll(/[^\s]+/g)].map((m) => ({ raw: m[0], start: m.index }));
  const out = [];
  tokens.forEach((tk, i) => {
    let core = tk.raw.replace(/[(\[（].*$/, '').replace(/[.,;:!?”"’'」』]+$/, '');
    if (!/(교육|훈련)/.test(core)) return;
    core = core.replace(JOSA, '');
    if (!/(교육|훈련)$/.test(core)) return;
    const lead = core.match(/^[‘“'"「『(]*/)[0].length;
    // 앞의 낱말 최대 3개까지 붙여 본 이름들 (긴 것부터)
    const phrases = [];
    for (let k = Math.min(3, i); k >= 0; k--) {
      const first = tokens[i - k];
      if (k && /[.,]$/.test(tokens[i - 1].raw)) continue;
      const start = k ? first.start : tk.start + lead;
      phrases.push({ start, end: tk.start + core.length, text: text.slice(start, tk.start + core.length).replace(/^[‘“'"「『(]+/, '') });
    }
    out.push({ phrases });
  });
  return out;
}

/**
 * @returns {object[]} 점검 결과(엔진의 findings 모양)
 */
export function crossCheck(text, { area, level }, data) {
  // 자료가 충북 '초등학교' 범교과 안내와 우리 학교 초등 창체 계획이라 초등에서만 점검한다
  if (!data || !CROSS_AREAS.has(area) || level !== '초등학교') return [];
  const names = buildNames(data, level);
  const keys = [...names.keys()];
  const out = [];
  const schoolPlan = !!data.학교;
  for (const c of candidates(text)) {
    // 1) 사전에 그대로 있는 이름이면 통과 (긴 이름부터)
    const exact = c.phrases.find((p) => names.has(keyOf(p.text)) && !names.get(keyOf(p.text)).alias);
    if (exact) continue;
    // 2) 다른 이름으로 쓴 경우 → 학교교육과정의 이름 안내
    const alias = c.phrases.find((p) => names.has(keyOf(p.text)));
    const single = c.phrases[c.phrases.length - 1];
    const pick = (p, hit) => out.push({ start: p.start, end: p.end, match: text.slice(p.start, p.end), ruleId: 'cross-name', 항목: '학교 계획의 활동명', 심각도: '확인', 메시지: `${hit.from}의 이름은 ‘${hit.name}’입니다. 학교교육계획에 있는 이름으로 쓰면 확인하기 쉽습니다`, 근거 });
    if (alias) { pick(alias, names.get(keyOf(alias.text))); continue; }
    // 3) 일부가 겹치는 이름 (예: '생명존중 교육' ↔ '생명존중 및 자살예방교육')
    const k = keyOf(single.text);
    if (STOP.has(k) || k.length < 4) continue;
    const near = keys.find((x) => x.length >= 4 && (x.includes(k) || (k.includes(x) && x.length >= k.length - 2)));
    if (near) { pick(single, names.get(near)); continue; }
    // 4) 초등: 범교과 주제에도 학교 창체 계획에도 없는 교육·훈련
    if (schoolPlan) {
      const p = single;
      out.push({ start: p.start, end: p.end, match: text.slice(p.start, p.end), ruleId: 'cross-unknown', 항목: '학교 계획에서 찾지 못한 교육', 심각도: '확인', 메시지: '범교과 학습주제와 학교 창체 계획에서 찾지 못한 교육·훈련입니다. 학교교육계획에 따라 학교가 주최·주관한 활동인지 확인하세요', 근거 });
    }
  }
  return out;
}
