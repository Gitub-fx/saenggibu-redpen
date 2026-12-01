// 점검 결과를 '교정지'로 그린다: 원문(명조) 위에 교정 부호, 오른쪽 여백에 번호 붙은 빨간 메모.
// 표시가 겹쳐도 덮어쓰지 않도록, 글을 경계마다 잘라 조각마다 걸린 심각도를 모두 붙인다.

import { RULE_QUERY } from './guide.js';

export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const ORDER = { 금지: 0, 형식: 1, 확인: 2, AI: 3 };
const LETTERS = '가나다라마바사아자차';

/**
 * @returns {{ html: string, notes: { ns: number[], f: object, quotes: string[] }[] }}
 *   html: 교정 부호가 들어간 원문, notes: 여백 메모 (범위 없는 지적은 ns=[]로 맨 앞, 같은 지적은 묶음)
 */
export function markText(text, findings) {
  // AI 첨삭 표시(심각도 'AI')는 연필 밑줄과 가·나·다 번호를 쓰고, 규칙 메모 번호(1, 2, 3)에는 끼지 않는다
  const all = findings.filter((f) => f.end > f.start).sort((a, b) => a.start - b.start || ORDER[a.심각도] - ORDER[b.심각도]);
  const ranged = all.filter((f) => f.심각도 !== 'AI');
  const pencil = all.filter((f) => f.심각도 === 'AI');
  const whole = findings.filter((f) => !(f.end > f.start) && f.심각도 !== 'AI');
  ranged.forEach((f, i) => (f._n = i + 1));
  pencil.forEach((f) => (f._n = f.label || LETTERS[f.i] || '•'));

  const cuts = new Set([0, text.length]);
  all.forEach((f) => { cuts.add(f.start); cuts.add(f.end); });
  const pts = [...cuts].sort((a, b) => a - b);
  const endsAt = new Map();
  all.forEach((f) => { if (!endsAt.has(f.end)) endsAt.set(f.end, []); endsAt.get(f.end).push(f); });

  let html = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const seg = esc(text.slice(a, b));
    const on = all.filter((f) => f.start <= a && b <= f.end);
    if (on.length) {
      const kinds = [...new Set(on.map((f) => f.심각도))].sort((x, y) => ORDER[x] - ORDER[y]);
      html += `<span class="m ${kinds.join(' ')}" title="${esc(on.map((f) => f.항목).join(', '))}">${seg}</span>`;
    } else html += seg;
    if (endsAt.has(b)) html += endsAt.get(b).map((f) => `<sup class="ref${f.심각도 === 'AI' ? ' ai' : ''}">${f._n}</sup>`).join('');
  }
  // 같은 지적(항목·설명이 같음)은 한 메모로 묶는다: "5, 6 AI 서식 기호"
  const groups = new Map();
  for (const f of ranged) {
    const k = f.항목 + '|' + f.메시지;
    if (!groups.has(k)) groups.set(k, { ns: [], f, quotes: [] });
    const g = groups.get(k);
    g.ns.push(f._n);
    if (f.match && f.match.length > 1 && !g.quotes.includes(f.match)) g.quotes.push(f.match);
  }
  const notes = whole.map((f) => ({ ns: [], f, quotes: [] })).concat([...groups.values()]);
  return { html, notes };
}

const count = (fs, s) => fs.filter((f) => f.심각도 === s).length;

export function tally(findings) {
  const parts = ['금지', '형식', '확인'].filter((s) => count(findings, s)).map((s) => `<span class="tag ${s}">${s} ${count(findings, s)}</span>`);
  return parts.join('') || '<span class="tag none">교정할 곳 없음</span>';
}

function noteHtml({ ns, f, quotes }) {
  const where = ns.length ? `<b class="num">${ns.join(', ')}</b>` : '<b class="num all">칸</b>';
  const cut = (q) => (q.length > 40 ? q.slice(0, 40) + '…' : q);
  const quote = quotes.length ? quotes.slice(0, 3).map((q) => `<q>${esc(cut(q))}</q>`).join('') : '';
  const q = RULE_QUERY[f.ruleId];
  const find = q ? `<button type="button" class="link" data-guide="${esc(q)}">기재요령에서 찾기</button>` : '';
  return `<li class="${f.심각도}">${where}<span class="note-hand ${f.심각도}">${esc(f.항목)}</span>${quote}<p>${esc(f.메시지)}</p><cite>${esc(f.근거 || '')}</cite>${find}</li>`;
}

/** 칸 하나(과목 세특, 창체 영역, 붙여넣은 문장 등)를 교정지 한 줄로 */
export function unitRow(u) {
  const { html, notes } = markText(u.text, u.findings);
  const bytes = u.maxBytes
    ? `<span class="bytes${u.bytes > u.maxBytes ? ' over' : ''}">${u.bytes}/${u.maxBytes} byte</span>`
    : u.bytes != null ? `<span class="bytes">${u.bytes} byte</span>` : '';
  const ai = u.key && u.ai ? `<button type="button" class="ai-btn" data-ai="${esc(u.key)}" aria-expanded="false">AI 첨삭</button>` : '';
  return `<div class="proof-row"${u.key ? ` data-key="${esc(u.key)}"` : ''}>
    <div class="proof-head"><b>${esc(u.label)}</b>${tally(u.findings)}${bytes}${ai}</div>
    <div class="proof-text serif">${html}</div>
    <ol class="proof-notes">${notes.map(noteHtml).join('')}</ol>
  </div>`;
}

/** 여러 칸: 영역 제목으로 묶고, 교정할 곳 없는 칸은 접어 둔다 */
export function unitsSheet(units) {
  const groups = [];
  for (const u of units) {
    const key = u.section || '';
    if (!groups.length || groups[groups.length - 1].key !== key) groups.push({ key, items: [] });
    groups[groups.length - 1].items.push(u);
  }
  return groups.map((g) => {
    const flagged = g.items.filter((u) => u.findings.length);
    const clean = g.items.filter((u) => !u.findings.length);
    const head = g.items.length > 1 || (g.items[0] && g.items[0].label !== g.key) ? `<h4 class="sec-title">${esc(g.key)}</h4>` : '';
    const rows = flagged.map(unitRow).join('');
    const rest = clean.length
      ? `<details class="clean"><summary>교정할 곳이 없는 칸 ${clean.length}개 보기</summary>${clean.map(unitRow).join('')}</details>`
      : '';
    return `<section class="proof-group">${head}<div class="proof">${rows}${rest}</div></section>`;
  }).join('');
}
