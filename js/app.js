// 화면 동작: 문장 점검, 파일 점검, 결과 그리기
import { createChecker, neisBytes, similarity } from './engine.js';
import { readFile, ReadError } from './reader.js';
import { analyzeDocument } from './analyze.js';
import { esc, unitRow, unitsSheet, tally, markText } from './render.js';
import { loadGuide, searchGuide, terms } from './guide.js';
import { SEMANTIC_AREAS, unmaskedPersonal, locate, SemanticError, novelWords } from './semantic.js';
let novel = () => [];
import { requestReview, prepareText, guideFor, currentKey, setKey, clearKey, serverReady } from './ai.js';
import { explainReadError, errorView, loadingView, emptyView, cleanStamp } from './states.js';

const $ = (id) => document.getElementById(id);
let checker;
const fileOut = $('fileResult');

// 화면에 그린 칸들: AI 첨삭 버튼이 원문·영역을 찾을 수 있게 보관 (패널마다 새로 그릴 때 비움)
const kept = new Map();
let seq = 0;
function keep(u, ctx) {
  u.key = `u${++seq}`;
  u.ai = SEMANTIC_AREAS.has(u.area) && u.text.replace(/\s/g, '').length >= 30;
  kept.set(u.key, { u, ...ctx });
  return u;
}
function forget(panel) { for (const [k, v] of kept) if (v.panel === panel) kept.delete(k); }

async function load() {
  try {
    const [rules, orgs, cross] = await Promise.all([
      fetch('./data/rules.json').then((r) => r.json()),
      fetch('./data/allowed_orgs.json').then((r) => r.json()),
      fetch('./data/cross_curricular.json').then((r) => r.json()).catch(() => null), // 없어도 다른 점검은 함
    ]);
    checker = createChecker(rules, orgs, cross);
    fillAreas();
  } catch (e) {
    const v = errorView({ title: '점검 규칙을 불러오지 못했습니다', detail: '인터넷 연결이 끊겼거나 사이트에 잠시 문제가 있습니다. 규칙이 없으면 점검을 시작할 수 없습니다.', tips: ['연결을 확인한 뒤 새로고침해 주세요.'], actions: ['reload'] });
    $('result').innerHTML = v;
    fileOut.innerHTML = v;
  }
}
const EMPTY_FILE = emptyView('아직 점검한 파일이 없습니다.', '위 칸에 학생부 파일을 넣으면 학생별 교정지가 여기에 나옵니다. 파일이 없으면 가상 학생 자료로 먼저 해 보세요.');
const EMPTY_TEXT = emptyView('붙여넣은 문장의 교정 결과가 여기에 나옵니다.', '나이스에 입력하기 전 문장을 한 칸씩 점검할 때 쓰세요.');

function fillAreas() {
  const areas = checker.areas($('level').value);
  $('area').innerHTML = areas.map((a) => `<option value="${a.id}" data-max="${a.maxBytes || ''}">${a.label} (${a.maxChars ? a.maxChars + '자' : '글자수 제한 없음'})</option>`).join('');
  fillGrades('grade', $('level').value);
  updateCounter();
}

function fillGrades(id, level) {
  const n = level === '초등학교' ? 6 : 3, sel = $(id), cur = sel.value;
  sel.innerHTML = Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}학년</option>`).join('');
  if (Number(cur) <= n) sel.value = cur;
}

function updateCounter() {
  const opt = $('area').selectedOptions[0];
  const max = opt && opt.dataset.max ? Number(opt.dataset.max) : 0;
  const b = neisBytes($('input').value);
  $('counter').textContent = max ? `${b} / ${max} byte` : `${b} byte (글자수 제한 없음)`;
  $('counter').className = 'counter' + (max && b > max ? ' over' : '');
}

function run() {
  if (!checker) return;
  const text = $('input').value;
  if (!text.trim()) { $('result').innerHTML = emptyView('점검할 문장이 비어 있습니다.', '입력칸에 문장을 붙여넣은 뒤 [점검하기]를 눌러 주세요.'); $('input').focus(); return; }
  const area = $('area').value;
  const { findings, bytes, maxBytes } = checker.check(text, { level: $('level').value, area, grade: Number($('grade').value) });
  const label = $('area').selectedOptions[0] ? $('area').selectedOptions[0].textContent.replace(/\s*\(.*\)$/, '') : '붙여넣은 문장';
  forget('text');
  const unit = keep({ label, area, text, findings, bytes, maxBytes }, { panel: 'text', level: $('level').value, names: [] });
  let html = `<div class="result-head"><h3>교정 결과</h3><div class="tally">${findings.length ? tally(findings) : cleanStamp()}</div></div>`;
  html += `<div class="proof">${unitRow(unit)}</div>`;
  if (!findings.length) html += '<p class="note">교정할 곳을 찾지 못했습니다. 내용이 사실과 맞는지, 학생의 특성이 드러나는지는 직접 확인해 주세요.</p>';
  $('result').innerHTML = html;
}

$('level').addEventListener('change', fillAreas);
$('fileLevel').addEventListener('change', () => fillGrades('fileGrade', $('fileLevel').value));
$('area').addEventListener('change', updateCounter);
$('input').addEventListener('input', updateCounter);
$('run').addEventListener('click', run);
$('speller').addEventListener('click', async () => {
  const text = $('input').value.trim();
  if (!text) { $('spellerNote').textContent = '먼저 검사할 문장을 입력해 주세요.'; return; }
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch (e) { /* 복사 권한이 없으면 안내만 */ }
  window.open('https://nara-speller.co.kr/speller/', '_blank', 'noopener');
  $('spellerNote').textContent = copied
    ? '문장을 복사했습니다. 새로 열린 바른한글 창의 입력칸에 붙여넣기(Ctrl+V) 후 [검사하기]를 누르세요.'
    : '복사하지 못했습니다. 입력칸의 문장을 직접 복사(Ctrl+A, Ctrl+C)해 바른한글 창에 붙여넣어 주세요.';
});
// ---- 파일 점검 ----
let lastFile = null, lastSample = null;
async function checkFile(file) {
  lastFile = file;
  if (!checker) { fileOut.innerHTML = errorView({ title: '점검 규칙을 아직 불러오지 못했습니다', detail: '잠시 뒤 다시 시도해 주세요. 계속되면 새로고침해 주세요.', actions: ['retry', 'reload'] }); return; }
  fileOut.innerHTML = loadingView(`“${file.name}” 읽는 중…`, '파일은 이 컴퓨터의 브라우저 안에서만 읽습니다.');
  let doc;
  try {
    doc = await readFile(file, {
      allowOcr: true,
      onPage: ({ page, total }) => { fileOut.innerHTML = loadingView(`스캔한 PDF라서 글자를 인식하는 중… (${page}/${total}쪽)`, '한 쪽에 몇 초씩 걸립니다. 파일은 이 컴퓨터 안에서만 처리합니다.'); },
    });
  } catch (e) {
    fileOut.innerHTML = errorView(explainReadError(e instanceof ReadError ? e : {}, file.name));
    fileOut.querySelector('[data-state-act]')?.focus();
    return;
  }
  const names = $('names').value.split(',').map((x) => x.trim()).filter(Boolean);
  const level = $('fileLevel').value;
  const result = analyzeDocument(doc, checker, { level, grade: Number($('fileGrade').value), names });
  forget('file');
  result.students.forEach((st) => st.units.forEach((u) => keep(u, { panel: 'file', level, names })));
  renderResult(result);
}

function renderResult(r) {
  const all = r.students.flatMap((st) => st.units.flatMap((u) => u.findings));
  const hidden = r.hidden.map((h) => `${h.id} ${h.count}건`).join(', ') || '없음';
  const kind = `${r.kind.toUpperCase()}${r.ocr ? ' (스캔본, 글자 인식)' : ''}${r.pageCount ? `, ${r.pageCount}쪽` : ''}`;
  // 학생부 영역 제목을 하나도 못 찾았으면(다른 문서) 알려 준다
  const noUnits = r.students.every((st) => st.units.length === 0);
  if (noUnits) {
    fileOut.innerHTML = errorView({ title: '학생부 내용을 찾지 못했습니다', detail: `“${r.name}”을(를) 읽었지만 학생부 영역(교과학습발달상황, 창의적 체험활동상황, 행동특성 및 종합의견 등)이 보이지 않습니다.`, tips: ['나이스 [학생부 출력]에서 저장한 파일인지 확인해 주세요.', '문장만 점검하려면 ‘문장 점검’ 탭에 붙여넣으세요.'], actions: ['pick', 'text'] });
    return;
  }
  const unknown = r.mode === 'sections' && r.students.length === 1 && r.students[0].units.length === 1 && r.students[0].units[0].label === '전체';
  let html = `<div class="result-head"><h3>${esc(r.name)}</h3><div class="tally">${all.length ? tally(all) : cleanStamp()}</div></div>
    <p class="meta">${esc(kind)}, 학생 ${r.students.length}명${r.mode === 'record' ? ', 표의 칸마다 따로 점검' : ''}. 가린 개인정보: ${esc(hidden)}</p>
    ${unknown ? '<p class="warn">학생부 영역 제목(1. 인적·학적사항, 6. 창의적 체험활동상황 등)을 찾지 못해 글 전체를 한 칸으로 점검했습니다. 나이스 학생부 출력물이 맞는지 확인해 주세요. 영역별 글자수 점검은 하지 않았습니다.</p>' : ''}
    ${r.ocr ? '<p class="warn">스캔한 PDF라서 글자 인식으로 읽었습니다. 인식 오류(예: 실천→실친)가 섞일 수 있으니 표시된 곳은 원본과 대조해 주세요. 가장 정확한 점검은 나이스에서 PDF·한글로 저장한 파일로 할 수 있습니다.</p>' : ''}`;
  if (r.students.length > 1) {
    html += '<table class="summary"><thead><tr><th>학생</th><th>금지</th><th>형식</th><th>확인</th></tr></thead><tbody>';
    r.students.forEach((st, i) => {
      html += `<tr><td><a href="#st-${i}">${esc(st.label)}</a></td><td class="n">${st.total.금지}</td><td class="n">${st.total.형식}</td><td class="n">${st.total.확인}</td></tr>`;
    });
    html += '</tbody></table>';
    r.students.forEach((st, i) => {
      html += `<details class="student" id="st-${i}" ${i === 0 ? 'open' : ''}><summary><b>${esc(st.label)}</b>${tally(st.units.flatMap((u) => u.findings))}</summary>${unitsSheet(st.units)}</details>`;
    });
  } else {
    html += unitsSheet(r.students[0].units);
  }
  fileOut.innerHTML = html;
  fileOut.querySelectorAll('.summary a').forEach((a) => a.addEventListener('click', () => {
    const d = document.querySelector(a.getAttribute('href'));
    if (d) d.open = true;
  }));
}

// 같은 파일을 다시 골라도 점검하도록 고른 뒤 비워 둠
$('file').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) checkFile(f); });
// 학교급·학년·가릴 이름을 바꾸면 방금 넣은 파일을 그 기준으로 다시 점검
let recheckTimer;
const recheck = () => { clearTimeout(recheckTimer); recheckTimer = setTimeout(() => { if (lastFile && fileOut.querySelector('.result-head')) checkFile(lastFile); }, 300); };
['fileGrade', 'names'].forEach((id) => $(id).addEventListener('change', recheck));
$('fileLevel').addEventListener('change', recheck);
const drop = $('drop');
['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', (e) => { const f = e.dataTransfer.files[0]; if (f) checkFile(f); });
async function loadSample(name) {
  lastSample = name; lastFile = null;
  fileOut.innerHTML = loadingView('가상 학생 자료를 불러오는 중…');
  try {
    const blob = await fetch('./samples/' + encodeURIComponent(name)).then((r) => { if (!r.ok) throw new Error(); return r.blob(); });
    checkFile(new File([blob], name));
  } catch (e) {
    fileOut.innerHTML = errorView({ title: '가상 학생 자료를 불러오지 못했습니다', detail: '인터넷 연결이 끊겼거나 사이트에 잠시 문제가 있습니다.', tips: ['연결을 확인한 뒤 [다시 시도]를 눌러 주세요. 가지고 있는 학생부 파일은 연결 없이도 점검할 수 있습니다(처음 한 번 읽기 도구를 내려받은 뒤).'], actions: ['retry', 'pick'] });
  }
}
$('sample').addEventListener('click', () => loadSample('가상학생_전공과_학생부.hwpx'));
$('samplePdf').addEventListener('click', () => loadSample('가상학생_학생부_샘플.pdf'));
$('sampleClass').addEventListener('click', () => loadSample('가상_반전체_학생부.hwpx'));

// 탭: 파일 점검 / 문장 점검
const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
function selectTab(tab) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  t.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    selectTab(next); next.focus();
  });
});

// ---- 기재요령 찾아보기 ----
const guideOut = $('guideResult');
const SUGGEST = ['대회', '공인어학시험', '임원 재임기간', '기타결석 사유', '봉사활동 실적', '최대 글자수', '명사형', '기관명 교육관련기관'];
$('guideSuggest').innerHTML = '<span>자주 찾는 말</span>' + SUGGEST.map((q) => `<button type="button" class="ghost small" data-q="${esc(q)}">${esc(q)}</button>`).join('');
$('guideSuggest').addEventListener('click', (e) => { const b = e.target.closest('[data-q]'); if (b) { $('guideQuery').value = b.dataset.q; runGuide(); } });

function markTerms(text, ts) {
  let html = esc(text);
  for (const t of ts) {
    const re = new RegExp(t.split('').map((c) => esc(c).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s·ㆍ･]*'), 'g');
    html = html.replace(re, (m) => `<mark class="find">${m}</mark>`);
  }
  return html;
}

async function runGuide() {
  const q = $('guideQuery').value.trim();
  if (!q) { guideOut.innerHTML = emptyView('찾을 말이 비어 있습니다.', '찾을 말을 입력하거나 자주 찾는 말을 눌러 보세요.'); $('guideQuery').focus(); return; }
  guideOut.innerHTML = loadingView('찾는 중…');
  let guide;
  try { guide = await loadGuide($('guideLevel').value); }
  catch (e) { guideOut.innerHTML = errorView({ title: '기재요령 자료를 불러오지 못했습니다', detail: '인터넷 연결이 끊겼거나 사이트에 잠시 문제가 있습니다.', actions: ['guide-retry'] }); return; }
  const area = $('guideArea').value;
  const found = searchGuide(guide, q, { area });
  const ts = terms(q);
  if (!found.length) {
    guideOut.innerHTML = emptyView(`“${q}”이(가) 들어간 내용을 찾지 못했습니다.`, `${area ? '영역을 ‘전체’로 바꾸거나 ' : ''}더 짧은 말로 찾아보세요. 띄어쓰기는 상관없습니다. 위의 ‘자주 찾는 말’도 눌러 보세요.`);
    return;
  }
  guideOut.innerHTML = `<p class="meta">${esc(guide.source)}에서 ${found.length}곳</p><ol class="guide-list">` + found.map((x) => `
    <li><details><summary><b>${markTerms(x.title, ts)}</b><span class="where">${esc(x.area)}, ${esc(x.doc)}</span><span class="snip serif">${markTerms(x.snippet, ts)}</span></summary>
    <div class="full serif">${markTerms(x.text, ts)}</div></details></li>`).join('') + '</ol>';
}
$('guideForm').addEventListener('submit', (e) => { e.preventDefault(); runGuide(); });
$('guideLevel').addEventListener('change', () => { if ($('guideQuery').value.trim()) runGuide(); });
$('guideArea').addEventListener('change', () => { if ($('guideQuery').value.trim()) runGuide(); });

// 점검 결과 메모의 '기재요령에서 찾기'
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-guide]');
  if (!b) return;
  const fromFile = !!b.closest('#filecheck');
  $('guideLevel').value = (fromFile ? $('fileLevel') : $('level')).value;
  $('guideArea').value = '';
  $('guideQuery').value = b.dataset.guide;
  selectTab($('tab-guide'));
  runGuide();
  $('guide').scrollIntoView({ block: 'start' });
});

// ---- AI 첨삭 (Gemini) ----
// 칸마다 [AI 첨삭] → 보낼 글을 보여 주고 동의를 받은 뒤 보냄 → 연필 메모(가·나·다)로 표시
const LETTERS = '가나다라마바사아자차';

function aiShell(entry) {
  const text = prepareText(entry.u.text, entry.names);
  const left = unmaskedPersonal(text);
  const viaKey = !!currentKey();
  const route = viaKey ? '선생님 Gemini 키로 Google에 바로 보냅니다.' : '학교 서버를 거쳐 Google Gemini로 보냅니다.';
  const nameTip = entry.panel === 'text' ? ' 문장 점검 칸은 이름을 자동으로 가리지 못하니 학생 이름은 지우고 보내세요.' : '';
  return `<div class="ai-head"><b>AI 첨삭</b><span>규칙으로 못 잡는 내용(개별성, 근거 없는 평가, 영역에 맞는지)을 AI가 연필로 짚어 줍니다. 참고용입니다.</span></div>
    ${left.length
      ? `<p class="bad">가리지 않은 개인정보(${esc(left.join(', '))})가 있어 보낼 수 없습니다.</p>`
      : `<p class="ai-consent">보내는 것은 이 칸의 글(개인정보 가림), 영역 이름, 관련 기재요령 발췌뿐입니다. ${route} 무료 사용분은 Google이 서비스 개선에 쓸 수 있습니다.${nameTip}</p>
    <details class="ai-preview"><summary>보낼 글 확인 (${text.length}자)</summary><div class="serif">${esc(text)}</div></details>`}
    <div class="ai-actions">${left.length ? '' : '<button type="button" class="primary small" data-ai-send>보내기</button>'}<button type="button" class="ghost small" data-ai-close>닫기</button></div>`;
}

// 고쳐 쓴 문장에서 원문에 없는 말에 형광 밑줄 (서버가 이미 계산했으면 그것을, 아니면 여기서)
const novelCache = new WeakMap();
function markNovel(text, words) {
  if (!words.length) return esc(text);
  const re = new RegExp(words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).sort((a, b) => b.length - a.length).join('|'), 'g');
  let out = '', last = 0;
  for (const m of text.matchAll(re)) { out += esc(text.slice(last, m.index)) + `<mark class="novel">${esc(m[0])}</mark>`; last = m.index + m[0].length; }
  return out + esc(text.slice(last));
}

function aiResult(entry, res) {
  novel = (x) => {
    if (!novelCache.has(x)) novelCache.set(x, Array.isArray(x.novel) ? x.novel : novelWords(entry.u.text, x.rewrite || ''));
    return novelCache.get(x);
  };
  const { u } = entry;
  const items = res.items.map((it, i) => {
    const p = locate(u.text, it.quote || '');
    return { ...it, i, label: LETTERS[i], start: p.start, end: p.end, found: p.start !== -1 };
  });
  // 원문에 연필 밑줄 (규칙 교정 부호는 그대로)
  const marks = items.filter((x) => x.found).map((x) => ({ start: x.start, end: x.end, match: x.quote, 심각도: 'AI', 항목: x.kind, 메시지: x.why, label: x.label }));
  const row = document.querySelector(`.proof-row[data-key="${u.key}"] .proof-text`);
  if (row) row.innerHTML = markText(u.text, [...u.findings, ...marks]).html;
  const via = res.via === 'key' ? '내 키' : '학교 서버';
  const list = items.map((x) => `<li>
      <b class="ai-n">${x.label}</b><span class="ai-kind">${esc(x.kind)}</span>
      ${x.quote ? `<q class="serif">${esc(x.quote)}</q>${x.found ? '' : '<small class="ai-miss">원문에서 이 구절을 찾지 못했습니다</small>'}` : ''}
      <p>${esc(x.why)}</p>
      ${x.rewrite ? `<div class="ai-rewrite"><span>고쳐 쓰면</span><p class="serif">${markNovel(x.rewrite, novel(x))}</p>${novel(x).length ? `<p class="ai-novel">원문에 없는 말: ${novel(x).map(esc).join(', ')}. 학생이 실제로 그랬는지 확인한 뒤 쓰세요.</p>` : ''}<button type="button" class="link" data-copy="${esc(x.rewrite)}">고친 문장 복사</button></div>` : ''}
      ${x.guide ? `<button type="button" class="link" data-guide="${esc(x.guide.title.replace(/^[^가-힣\w]+/, ''))}">근거: 기재요령 ‘${esc(x.guide.title)}’ 보기</button>` : ''}
    </li>`).join('');
  return `<div class="ai-head"><b>AI 첨삭</b><span>${esc(res.model || 'Gemini')}, ${via}, 참고용</span></div>
    ${res.summary ? `<p class="ai-summary">${esc(res.summary)}</p>` : ''}
    ${items.length ? `<ol class="ai-items">${list}</ol>` : '<p class="note">AI가 짚을 곳을 찾지 못했습니다.</p>'}
    <p class="note">AI 판단은 틀릴 수 있습니다. 고쳐 쓴 문장은 원문에 있는 사실만 담았는지 확인한 뒤 나이스에 옮기세요.</p>
    <div class="ai-actions"><button type="button" class="ghost small" data-ai-send>다시 받기</button><button type="button" class="ghost small" data-ai-close>닫기</button></div>`;
}

async function aiSend(panel, entry) {
  const text = prepareText(entry.u.text, entry.names);
  const areaLabel = entry.u.label.slice(0, 60);
  panel.innerHTML = '<p class="ai-wait">AI가 읽는 중입니다… (10초 안팎)</p>';
  try {
    const guide = await guideFor(entry.level, entry.u.area);
    const res = await requestReview({ text, areaLabel, level: entry.level, guide }, { apiKey: currentKey() });
    panel.innerHTML = aiResult(entry, res);
  } catch (e) {
    const msg = e instanceof SemanticError ? e.message : 'AI 첨삭 중 문제가 생겼습니다. 다시 시도해 주세요.';
    const offerKey = !currentKey() && (e.status === 0 || e.status === 503 || e.status === 429 || e.status === 404 || e.status >= 500);
    panel.innerHTML = `<div class="ai-head"><b>AI 첨삭</b></div><p class="bad">${esc(msg)}</p>
      <div class="ai-actions"><button type="button" class="ghost small" data-ai-send>다시 시도</button>${offerKey ? '<button type="button" class="ghost small" data-ai-settings>내 Gemini 키로 보내기</button>' : ''}<button type="button" class="ghost small" data-ai-close>닫기</button></div>`;
  }
}

document.addEventListener('click', async (e) => {
  const open = e.target.closest('[data-ai]');
  const t = e.target.closest('[data-ai-send], [data-ai-close], [data-copy], [data-ai-settings]');
  if (open) {
    const entry = kept.get(open.dataset.ai);
    const row = open.closest('.proof-row');
    if (!entry || !row) return;
    const had = row.querySelector('.ai-panel');
    if (had) { had.remove(); open.setAttribute('aria-expanded', 'false'); return; }
    const panel = document.createElement('div');
    panel.className = 'ai-panel';
    panel.innerHTML = aiShell(entry);
    row.appendChild(panel);
    open.setAttribute('aria-expanded', 'true');
    const send = panel.querySelector('[data-ai-send]');
    (send || panel.querySelector('[data-ai-close]')).focus();
    return;
  }
  if (!t) return;
  if (t.hasAttribute('data-copy')) {
    try { await navigator.clipboard.writeText(t.dataset.copy); t.textContent = '복사했습니다'; } catch (err) { t.textContent = '복사하지 못했습니다. 직접 선택해 복사해 주세요'; }
    return;
  }
  if (t.hasAttribute('data-ai-settings')) {
    $('aiSettings').open = true; $('aiSettings').scrollIntoView({ block: 'center' }); $('aiKey').focus(); return;
  }
  const panel = t.closest('.ai-panel');
  const row = panel && panel.closest('.proof-row');
  const entry = row && kept.get(row.dataset.key);
  if (!entry) return;
  if (t.hasAttribute('data-ai-close')) {
    const b = row.querySelector('[data-ai]');
    panel.remove();
    if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
    return;
  }
  aiSend(panel, entry);
});

// AI 첨삭 설정: 학교 서버 상태, 선생님 키
function showAiStatus(ready) {
  const key = currentKey();
  $('aiStatus').textContent = key ? '내 키로 보냄' : ready ? '학교 서버 사용' : '학교 서버 준비 전, 내 키 필요';
  $('aiKeyState').textContent = key ? `저장된 키: …${key.slice(-4)}` : '저장된 키 없음';
}
let ready = false;
$('aiKeySave').addEventListener('click', () => {
  const k = $('aiKey').value.trim();
  if (!/^[\w-]{20,}$/.test(k)) { $('aiKeyState').textContent = '키 모양이 올바르지 않습니다. Google AI Studio에서 복사한 키를 붙여넣어 주세요.'; return; }
  setKey(k, $('aiRemember').checked);
  $('aiKey').value = '';
  showAiStatus(ready);
});
$('aiKeyClear').addEventListener('click', () => { clearKey(); $('aiKey').value = ''; showAiStatus(ready); });
showAiStatus(false);
serverReady().then((r) => { ready = r; showAiStatus(r); });

// 빈 화면·오류 상자의 버튼
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-state-act]');
  if (!b) return;
  const act = b.dataset.stateAct;
  if (act === 'pick') $('file').click();
  else if (act === 'sample') loadSample('가상학생_전공과_학생부.hwpx');
  else if (act === 'retry') { if (lastFile) checkFile(lastFile); else if (lastSample) loadSample(lastSample); else location.reload(); }
  else if (act === 'text') { selectTab($('tab-text')); $('input').focus(); }
  else if (act === 'reload') location.reload();
  else if (act === 'guide-retry') runGuide();
});
fileOut.innerHTML = EMPTY_FILE;
$('result').innerHTML = EMPTY_TEXT;

load();
  
