// 빈 화면·읽는 중·오류 화면. 무엇이 일어났는지, 선생님이 무엇을 하면 되는지를 함께 보여 준다.
import { esc } from './render.js';

const ext = (name) => (String(name).match(/\.([a-z0-9]+)$/i) || [, ''])[1].toLowerCase();

const FORMAT_TIP = {
  doc: '워드 파일은 한글이나 PDF로 저장한 뒤 넣어 주세요. 가장 정확한 것은 나이스에서 바로 저장한 파일입니다.',
  docx: '워드 파일은 한글이나 PDF로 저장한 뒤 넣어 주세요. 가장 정확한 것은 나이스에서 바로 저장한 파일입니다.',
  xls: '엑셀 파일은 점검할 수 없습니다. 나이스 학교생활기록부 출력에서 PDF나 한글(HWP)로 저장해 주세요.',
  xlsx: '엑셀 파일은 점검할 수 없습니다. 나이스 학교생활기록부 출력에서 PDF나 한글(HWP)로 저장해 주세요.',
  jpg: '사진은 바로 읽지 못합니다. 스캔본이라면 PDF로 묶어 넣으면 글자 인식으로 읽습니다.',
  jpeg: '사진은 바로 읽지 못합니다. 스캔본이라면 PDF로 묶어 넣으면 글자 인식으로 읽습니다.',
  png: '사진은 바로 읽지 못합니다. 스캔본이라면 PDF로 묶어 넣으면 글자 인식으로 읽습니다.',
  zip: '압축 파일은 풀어서 PDF나 한글 파일을 하나씩 넣어 주세요.',
  txt: '글만 있는 파일이라면 ‘문장 점검’ 탭에 붙여넣어 점검할 수 있습니다.',
};
const NEIS_TIP = '나이스 [학생부 출력]에서 저장 형식을 PDF나 HWP로 골라 저장하면 됩니다.';

/**
 * 파일 읽기 오류를 화면에 쓸 말로 바꾼다.
 * @param {{code?: string, message?: string}} e ReadError 또는 다른 오류
 * @returns {{ title: string, detail: string, tips: string[], actions: string[] }}
 */
export function explainReadError(e, fileName = '') {
  const name = fileName ? `“${fileName}”` : '이 파일';
  const x = ext(fileName);
  switch (e && e.code) {
    case 'unsupported':
      return { title: '이 형식은 점검할 수 없습니다', detail: `${name}${x ? `은(는) .${x} 파일입니다` : '의 형식을 알 수 없습니다'}. PDF와 한글(.hwp, .hwpx) 파일만 점검합니다.`, tips: [FORMAT_TIP[x] || NEIS_TIP], actions: x === 'txt' ? ['pick', 'text'] : ['pick', 'sample'] };
    case 'too-big':
      return { title: '파일이 너무 큽니다', detail: `${name}이(가) 30MB보다 큽니다.`, tips: ['학년 전체 대신 반 단위로 나눠 출력해 주세요.', '스캔본이라면 해상도를 낮춰(200dpi 정도) 다시 스캔해 주세요.'], actions: ['pick'] };
    case 'empty':
      return { title: '빈 파일입니다', detail: `${name}의 크기가 0바이트입니다.`, tips: ['내려받기나 저장이 끝까지 되었는지 확인하고, 원래 파일을 다시 넣어 주세요.'], actions: ['pick'] };
    case 'password':
      return { title: '암호나 보안이 걸린 파일입니다', detail: e.message, tips: ['한글: [보안] 메뉴에서 문서 암호를 풀거나 [다른 이름으로 저장]으로 보안 없는 파일을 만들어 주세요.', 'PDF: 출력할 때 암호를 걸지 않고 다시 저장해 주세요.'], actions: ['pick'] };
    case 'broken':
      return { title: '파일을 열 수 없습니다', detail: e.message, tips: ['메일·메신저로 받은 파일이면 다시 내려받아 주세요.', '한글에서 열리는지 확인하고, 열리면 [다른 이름으로 저장]한 파일을 넣어 주세요.'], actions: ['pick', 'sample'] };
    case 'no-text':
    case 'ocr-failed':
      return { title: '글자를 읽지 못했습니다', detail: e.message, tips: ['스캔본은 글자가 흐리거나 기울면 읽기 어렵습니다. 바르게 놓고 다시 스캔해 주세요.', NEIS_TIP], actions: ['pick'] };
    case 'no-content':
      return { title: '읽을 글자가 없습니다', detail: e.message, tips: [NEIS_TIP], actions: ['pick', 'sample'] };
    case 'network':
      return { title: '인터넷 연결이 끊겼습니다', detail: e.message, tips: ['파일은 이 컴퓨터 안에서 읽지만, 처음 한 번은 읽기 도구를 내려받아야 합니다. 연결을 확인한 뒤 [다시 시도]를 눌러 주세요.'], actions: ['retry', 'pick'] };
    default:
      return { title: '파일을 읽는 중 문제가 생겼습니다', detail: '알 수 없는 문제로 읽기를 멈췄습니다.', tips: ['새로고침한 뒤 다시 넣어 주세요. 같은 문제가 계속되면 파일을 PDF로 저장해 넣어 보세요.'], actions: ['retry', 'pick'] };
  }
}

const ACTION_LABEL = { pick: '다른 파일 고르기', sample: '가상 학생 자료로 해 보기', retry: '다시 시도', text: '문장 점검으로 가기', reload: '새로고침', 'guide-retry': '다시 찾기' };

/** 오류 상자 (role=alert). actions는 data-state-act 버튼으로 그린다 */
export function errorView({ title, detail, tips = [], actions = [] }) {
  return `<div class="state error" role="alert">
    <p class="state-title">${esc(title)}</p>
    ${detail ? `<p>${esc(detail)}</p>` : ''}
    ${tips.length ? `<ul class="state-tips">${tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    ${actions.length ? `<div class="state-actions">${actions.map((a, i) => `<button type="button" class="${i ? 'ghost' : 'primary'} small" data-state-act="${a}">${ACTION_LABEL[a] || esc(a)}</button>`).join('')}</div>` : ''}
  </div>`;
}

/** 읽는 중 (aria-live) */
export function loadingView(text, sub = '') {
  return `<div class="state loading" role="status" aria-live="polite"><span class="pen-line" aria-hidden="true"></span><p>${esc(text)}</p>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
}

/** 아직 아무것도 없을 때 */
export function emptyView(text, sub = '') {
  return `<div class="state empty"><p>${esc(text)}</p>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
}

/** 교정할 곳이 없을 때 찍는 도장 */
export function cleanStamp(label = '교정 없음') {
  return `<span class="stamp" aria-label="${esc(label)}">${esc(label)}</span>`;
}
