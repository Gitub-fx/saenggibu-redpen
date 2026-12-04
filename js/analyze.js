// 파일 하나(한 학생 또는 반 전체)를 학생별로 나누고, 학생마다 영역·칸 단위로 점검한 결과를 만든다.
// 화면(index.html)은 이 결과를 그리기만 한다. 브라우저와 Node(시험) 양쪽에서 동작한다.

import { maskPersonal } from './mask.js';
import { splitSections } from './document.js';
import { splitRecord, extractItems, recordChecks } from './record.js';
import { similarity, sentenceSpans, sharedSentences } from './engine.js';

const FIRST_SECTION = /^\s*(?:#{1,6}\s*)?1\s*[.)]\s*인\s*적/;

/** 학생 경계: "1. 인적…" 제목이 다시 나오는 곳 (바로 앞 "학교생활기록부" 제목 줄부터) */
export function splitStudents(text) {
  const lines = text.split('\n');
  const starts = [];
  lines.forEach((l, i) => {
    if (!FIRST_SECTION.test(l)) return;
    let s = i;
    for (let k = i - 1; k >= Math.max(0, i - 12); k--) {
      if (/학\s*교\s*생\s*활\s*기\s*록\s*부/.test(lines[k])) { s = k; break; }
    }
    if (!starts.length || s > starts[starts.length - 1]) starts.push(s);
  });
  if (starts.length <= 1) return [text];
  const chunks = [];
  if (starts[0] > 0) starts[0] = 0; // 첫 학생 앞의 표지는 첫 학생에 붙임
  starts.forEach((s, i) => chunks.push(lines.slice(s, i + 1 < starts.length ? starts[i + 1] : lines.length).join('\n')));
  return chunks;
}

/** 쪽 아래 머리글에서 번호 찾기: "번호 / 5", "번호 4" */
export function studentNumber(raw) {
  const m = raw.match(/번\s*호\s*[\/:：]?\s*(\d{1,2})(?!\d)/);
  return m ? Number(m[1]) : null;
}

const norm = (s) => (s || '').replace(/\s/g, '');

/**
 * @param {{ name, kind, text, markdown?, rawText?, ocr?, pageCount? }} doc readFile 결과
 * @param {{ check: Function }} checker createChecker 결과
 * @param {{ level, grade, names: string[], school?: object }} opts
 */
export function analyzeDocument(doc, checker, opts = {}) {
  const { level = '고등학교', grade = 1, names = [], school = { names: [] } } = opts;
  const hasTables = !!doc.markdown && /<table|\|\s*---/.test(doc.markdown);
  const useRecord = opts.mode ? opts.mode === 'record' && hasTables : hasTables;
  const source = useRecord ? doc.markdown : doc.text;
  const rawChunks = splitStudents(source);
  const hidden = {};
  const addHidden = (hits) => hits.forEach((h) => (hidden[h.id] = (hidden[h.id] || 0) + h.count));

  // 스캔·텍스트 PDF는 바닥글을 지운 글을 쓰므로, 번호는 원문 바닥글에서 차례로 모은다
  const numbersInOrder = [];
  if (!useRecord && doc.rawText) {
    for (const m of doc.rawText.matchAll(/번\s*호\s*[\/:：]?\s*(\d{1,2})(?!\d)/g)) {
      const n = Number(m[1]);
      if (numbersInOrder[numbersInOrder.length - 1] !== n) numbersInOrder.push(n);
    }
  }

  const students = rawChunks.map((chunk, si) => {
    const no = useRecord ? studentNumber(chunk) : numbersInOrder[si] ?? null;
    const label = no != null ? `${no}번 학생` : rawChunks.length > 1 ? `${si + 1}번째 학생` : '학생';
    let units = [];
    if (useRecord) {
      const items = extractItems(splitRecord(chunk)).map((it) => {
        const m = maskPersonal(it.text, names);
        addHidden(m.hits);
        return { ...it, text: m.text };
      });
      units = items.map((it) => {
        const r = checker.check(it.text, { level, grade: Number(it.meta.학년) || grade, area: it.area, school });
        return { section: it.section, label: it.label, area: it.area, meta: it.meta, text: it.text, findings: r.findings, bytes: r.bytes, maxBytes: r.maxBytes };
      });
      recordChecks(units, similarity).forEach((f) => units[f.item].findings.push(f));
    } else {
      const m = maskPersonal(chunk, names);
      addHidden(m.hits);
      units = splitSections(m.text)
        .filter((sec) => sec.key !== '머리말' && !/인적/.test(sec.key))
        .map((sec) => {
          const r = checker.check(sec.text, { level, grade, area: sec.area, school, ocr: !!doc.ocr });
          const titleEnd = sec.text.indexOf('\n') === -1 ? sec.text.length : sec.text.indexOf('\n');
          const findings = r.findings.filter((f) => f.ruleId !== 'length' && !(f.ruleId === 'special-char' && f.end <= titleEnd));
          return { section: sec.key, label: sec.key, area: sec.area, meta: {}, text: sec.text.trim(), findings, bytes: null, maxBytes: null };
        });
    }
    return { label, no, units };
  });

  // 표가 있어도 나이스 학생부 표가 아니면(학교 계획서 등) 칸을 하나도 못 찾는다 → 영역 제목 방식으로 다시
  if (useRecord && !opts.mode && students.every((st) => st.units.length === 0)) {
    return analyzeDocument(doc, checker, { ...opts, mode: 'sections' });
  }

  // 학생 사이: 같은 과목 세특·행특이 같거나 거의 같은지 (칸 전체) + 어느 문장이 같은지 (문장 단위)
  if (students.length > 1) {
    const 근거 = '기재요령 교과학습발달상황·행동특성 및 종합의견, 2026 학생부 현장점검 결과 분석②';
    const pool = [];
    students.forEach((st, si) => st.units.forEach((u, ui) => {
      if (u.area === '세특_과목별' || u.area === '세특_개인별' || u.area === '행특') {
        pool.push({ si, ui, u, key: u.area === '세특_과목별' ? norm(u.meta.과목) : u.area });
      }
    }));
    const marked = new Set(); // 같은 문장에 표시를 두 번 하지 않음: "si:ui:start"
    const markSentence = (P, x, msg, ruleId = 'dup-student-sentence') => {
      const k = `${P.si}:${P.ui}:${x.start}`;
      if (marked.has(k)) return;
      marked.add(k);
      students[P.si].units[P.ui].findings.push({ start: x.start, end: x.end, match: x.s, ruleId, 항목: '다른 학생과 같은 문장', 심각도: '확인', 메시지: msg, 근거 });
    };
    for (let a = 0; a < pool.length; a++) {
      for (let b = a + 1; b < pool.length; b++) {
        const A = pool[a], B = pool[b];
        if (A.si === B.si || A.key !== B.key) continue;
        const sim = similarity(A.u.text, B.u.text);
        const longEnough = A.u.text.replace(/\s/g, '').length >= 30 && B.u.text.replace(/\s/g, '').length >= 30;
        if (longEnough && sim >= 0.7) {
          const pct = Math.round(sim * 100);
          const mk = (other, label) => ({ start: 0, end: 0, match: '', ruleId: 'dup-student', 항목: sim >= 0.95 ? '다른 학생과 동일 기재' : '다른 학생과 유사 기재', 심각도: '확인', 메시지: `${label}의 “${other.label}”과(와) ${pct}% 같습니다. 학생 개인의 특성이 드러나게 써야 합니다`, 근거 });
          students[B.si].units[B.ui].findings.push(mk(A.u, students[A.si].label));
          students[A.si].units[A.ui].findings.push(mk(B.u, students[B.si].label));
        }
        if (sim >= 0.95) continue; // 칸 전체가 같으면 문장 표시는 생략
        for (const x of sharedSentences(A.u.text, B.u.text, 0.9)) markSentence(B, x, `${students[A.si].label}의 “${A.u.label}”에 ${x.sim === 1 ? '똑같은' : '거의 같은'} 문장이 있습니다`);
        for (const x of sharedSentences(B.u.text, A.u.text, 0.9)) markSentence(A, x, `${students[B.si].label}의 “${B.u.label}”에 ${x.sim === 1 ? '똑같은' : '거의 같은'} 문장이 있습니다`);
      }
    }
    // 반 전체에서 같은 문장을 3명 이상이 쓴 경우: 칸 하나하나보다 '틀 문장'을 찾는 데 도움
    if (students.length >= 3) {
      const bySentence = new Map();
      for (const P of pool) {
        for (const x of sentenceSpans(P.u.text, 15)) {
          const k = P.key + '|' + x.key;
          if (!bySentence.has(k)) bySentence.set(k, []);
          bySentence.get(k).push({ P, x });
        }
      }
      const sameCell = (P) => students[P.si].units[P.ui].findings.some((g) => g.ruleId === 'dup-student' && g.항목.includes('동일'));
      for (const list of bySentence.values()) {
        const who = new Set(list.map((e) => e.P.si));
        if (who.size < 3) continue;
        for (const { P, x } of list) {
          if (sameCell(P)) continue; // 칸 전체가 다른 학생과 같으면 그 메모 하나로 충분
          const k = `${P.si}:${P.ui}:${x.start}`;
          // 두 학생 비교에서 이미 표시한 문장은 '여러 학생' 메시지로 바꿔 한 번만
          const f = students[P.si].units[P.ui].findings.find((g) => g.ruleId === 'dup-student-sentence' && g.start === x.start);
          const msg = `반에서 ${who.size}명의 같은 칸에 이 문장이 똑같이 있습니다. 공통 활동이라도 학생마다 다른 모습을 쓰는 것이 좋습니다`;
          if (f) { f.ruleId = 'dup-class-sentence'; f.항목 = '여러 학생에게 같은 문장'; f.메시지 = msg; }
          else if (!marked.has(k)) { marked.add(k); students[P.si].units[P.ui].findings.push({ start: x.start, end: x.end, match: x.s, ruleId: 'dup-class-sentence', 항목: '여러 학생에게 같은 문장', 심각도: '확인', 메시지: msg, 근거 }); }
        }
      }
    }
  }

  const count = (fs, s) => fs.filter((f) => f.심각도 === s).length;
  for (const st of students) {
    st.units.forEach((u) => u.findings.sort((a, b) => a.start - b.start));
    const all = st.units.flatMap((u) => u.findings);
    st.total = { 금지: count(all, '금지'), 형식: count(all, '형식'), 확인: count(all, '확인') };
  }
  const total = { 금지: 0, 형식: 0, 확인: 0 };
  students.forEach((st) => Object.keys(total).forEach((k) => (total[k] += st.total[k])));
  return {
    name: doc.name, kind: doc.kind, ocr: !!doc.ocr, pageCount: doc.pageCount || null,
    mode: useRecord ? 'record' : 'sections',
    students, total,
    hidden: Object.entries(hidden).map(([id, c]) => ({ id, count: c })),
  };
}
