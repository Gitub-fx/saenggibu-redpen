// 파일 읽기: PDF(pdf.js), HWP·HWPX(kordoc 브라우저 묶음)
// 파일은 선생님 브라우저 메모리 안에서만 읽고, 어디로도 보내지 않는다.

const VENDOR = new URL('../vendor/', import.meta.url);

export class ReadError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** 읽기 도구(pdf.js, kordoc, 글자 인식)를 불러오다 끊기면 '파일 손상'이 아니라 '연결 문제'로 알린다 */
export async function loadTool(url) {
  try {
    return await import(url);
  } catch (e) {
    throw new ReadError('network', '파일을 읽는 도구를 내려받지 못했습니다. 인터넷 연결을 확인한 뒤 다시 넣어 주세요.');
  }
}

/** 나이스 출력물의 쪽 머리글·바닥글 줄(출력일·쪽 번호·복합기 출력 기록)을 지운다 */
export function stripPageFurniture(text) {
  return text
    .split('\n')
    .filter((l) => !(
      /\d{4}\s*년\s*\d{1,2}\s*월\s*\d{1,2}\s*일.{0,6}\d{1,3}\s*\/\s*\d{1,3}/.test(l) || // 2026년11월26일 2 / 10
      /\d{1,3}\s*\/\s*\d{1,3}\s*(반|$)/.test(l) && /(반|번호|성명|이름)/.test(l) || // 쪽 번호 + 반·번호·성명
      /\d{4}[.\-]\d{2}[.\-]\d{2}\.?\s+\d{1,2}:\d{2}(:\d{2})?/.test(l) // 출력 시각 기록
    ))
    .join('\n');
}

export function detectKind(name, bytes) {
  const head = new Uint8Array(bytes.slice(0, 8));
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46) return 'pdf'; // %PDF
  if (head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0) return 'hwp'; // OLE2
  if (head[0] === 0x50 && head[1] === 0x4b) return ext === 'hwpx' ? 'hwpx' : 'zip';
  if (['pdf', 'hwp', 'hwpx'].includes(ext)) return ext;
  return 'unknown';
}

/** PDF → 줄 단위 텍스트 (같은 높이의 글자를 한 줄로 모음) */
async function readPdf(bytes, opts = {}) {
  const pdfjs = await loadTool(new URL('pdfjs/pdf.min.mjs', VENDOR).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs/pdf.worker.min.mjs', VENDOR).href;
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), isEvalSupported: false }).promise;
  } catch (e) {
    if (e && e.name === 'PasswordException') throw new ReadError('password', '암호가 걸린 PDF입니다. 암호를 푼 파일로 다시 넣어 주세요.');
    throw new ReadError('broken', 'PDF 파일을 열 수 없습니다. 파일이 손상되었는지 확인해 주세요.');
  }
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const rows = new Map();
    for (const it of tc.items) {
      if (!it.str) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push({ x: it.transform[4], s: it.str, w: it.width || 0 });
    }
    const lines = [...rows.entries()].sort((a, b) => b[0] - a[0]).map(([, items]) => {
      items.sort((a, b) => a.x - b.x);
      let line = '', lastEnd = null;
      for (const it of items) {
        if (lastEnd !== null && it.x - lastEnd > 12) line += '  ';
        else if (lastEnd !== null && it.x - lastEnd > 1.5 && !line.endsWith(' ')) line += ' ';
        line += it.s;
        lastEnd = it.x + it.w;
      }
      return line.trimEnd();
    });
    pages.push(lines.join('\n'));
  }
  const text = pages.join('\n');
  if (text.replace(/\s/g, '').length < 20 * doc.numPages) {
    // 스캔한 PDF: 브라우저 안에서 글자 인식(OCR)
    if (!opts.allowOcr) throw new ReadError('no-text', '글자 정보가 없는 PDF입니다(스캔본). 글자 인식으로 읽으려면 다시 넣어 주세요.');
    const { ocrPdf } = await loadTool(new URL('./ocr.js', import.meta.url).href);
    let ocrPages;
    try {
      ocrPages = await ocrPdf(doc, opts.onPage);
    } catch (e) {
      throw new ReadError('ocr-failed', '스캔본 글자 인식에 실패했습니다. 나이스에서 PDF나 한글 파일로 저장한 파일을 넣어 주세요.');
    }
    const raw = ocrPages.join('\n');
    return { text: stripPageFurniture(raw), rawText: raw, pageCount: doc.numPages, ocr: true };
  }
  return { text: stripPageFurniture(text), rawText: text, pageCount: doc.numPages };
}

/** kordoc 마크다운 → 점검용 평문 (표 칸은 줄로) */
function markdownToPlain(md) {
  return md
    .replace(/<\/(td|th)>/gi, '  ')
    .replace(/<\/tr>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/gm, '')
    .replace(/^[ \t]*\|[ \t]*|[ \t]*\|[ \t]*$/gm, '')
    .replace(/[ \t]*\|[ \t]*/g, '  ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\\([~*_|#\-.()[\]])/g, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

async function readHwp(bytes) {
  const K = await loadTool(new URL('kordoc-browser.mjs', VENDOR).href);
  let r;
  try {
    r = await K.parse(bytes);
  } catch (e) {
    throw new ReadError('broken', '한글 파일을 열 수 없습니다. 파일이 손상되었는지 확인해 주세요.');
  }
  if (!r || !r.success) {
    const msg = (r && r.error) || '';
    if (/암호|password|encrypt|DRM/i.test(msg)) throw new ReadError('password', '암호나 보안(DRM)이 걸린 한글 파일입니다. 보안을 푼 파일로 다시 넣어 주세요.');
    throw new ReadError('broken', '한글 파일을 읽지 못했습니다. 한글에서 다시 저장한 뒤 넣어 주세요.');
  }
  return { text: markdownToPlain(r.markdown || ''), markdown: r.markdown || '', pageCount: r.pageCount || null };
}

/**
 * @param {File} file
 * @returns {Promise<{ name: string, kind: string, text: string, pageCount: number|null }>}
 */
export async function readFile(file, opts = { allowOcr: true }) {
  const MAX = 30 * 1024 * 1024;
  if (file.size > MAX) throw new ReadError('too-big', '파일이 30MB보다 큽니다. 학급 단위로 나눠 출력해 주세요.');
  if (file.size === 0) throw new ReadError('empty', '내용이 없는 빈 파일입니다. 저장이 끝까지 되었는지 확인해 주세요.');
  const bytes = await file.arrayBuffer();
  const kind = detectKind(file.name, bytes);
  let doc;
  if (kind === 'pdf') doc = { name: file.name, kind, ...(await readPdf(bytes, opts)) };
  else if (kind === 'hwp' || kind === 'hwpx') doc = { name: file.name, kind, ...(await readHwp(bytes)) };
  else throw new ReadError('unsupported', 'PDF, 한글(.hwp, .hwpx) 파일만 점검할 수 있습니다.');
  if (!String(doc.text || '').replace(/\s/g, '') && !String(doc.markdown || '').replace(/[\s|<>/a-z="0-9-]/gi, '')) {
    throw new ReadError('no-content', '파일은 열었지만 읽을 글자가 없습니다. 학생부 내용이 들어 있는 파일인지 확인해 주세요.');
  }
  return doc;
}
