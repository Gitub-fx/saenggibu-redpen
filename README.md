# 생기부 빨간펜

학년말에 나이스에서 출력한 학교생활기록부(PDF·한글)를 넣으면, 2026 학교생활기록부 기재요령(초등학교·중학교·고등학교)에 따라 기재 금지어·일자 표기·글자수·AI 흔적 등을 점검해 주는 선생님용 웹앱입니다.

- 학생부 파일은 브라우저 안에서만 읽고 점검합니다. 서버로 보내거나 저장하지 않습니다.
- AI 첨삭(선택)은 선생님이 누른 칸 하나만, 개인정보를 가린 글로 Google Gemini에 보냅니다.
- 2026-2 「AI 에이전트 개발」 기말과제로 개발 중입니다.
- 배포 주소: https://gitub-fx.github.io/saenggibu-redpen/

## 폴더
- `screenshots/` 고치기 전/후 화면
- `PROMPTS.md` AI에게 한 요청 기록
- `CHECKLIST.md` 고친 항목 정리
- 화면 상태 시험: `python3 tests/e2e_states.py` (휴대폰, 빈 화면, 오류·연결 끊김)
- 범교과·학교 창체 계획 대조(초등): `data/cross_curricular.json` (`python3 tools/build_cross.py <파싱자료>`)
- CHECKLIST 줄마다 화면 확인: `python3 tests/e2e_checklist.py <주소> docs/CHECKLIST_검증.md` (결과: [docs/CHECKLIST_검증.md](docs/CHECKLIST_검증.md))
- 제출 전 확인: `python3 tools/check_submission.py` (커밋한 날, CHECKLIST, 영상 길이, 공개 여부)

## 점검 엔진
- `js/engine.js`: 규칙표(`data/rules.json`)로 문장을 점검하는 엔진. 브라우저 안에서만 동작
- 시험: `node tests/rules.test.mjs`, `node tests/engine.test.mjs`

## 파일 점검 (PDF · 한글)
- 나이스 출력 PDF, 한글(.hwp, .hwpx) 파일을 넣으면 브라우저 안에서 글자를 꺼내 영역별로 점검
- 주민등록번호·성명·주소·연락처·이메일은 자동으로 가려서 화면에 보여 줌 (`js/mask.js`)
- 종이 출력물을 스캔한 PDF는 브라우저 안에서 글자 인식(OCR, `js/ocr.js`) 후 점검. 인식 잡음에 약한 규칙은 끄고 형식 오류는 '확인'으로 낮춤
- 나이스 한글 출력물은 표를 칸 단위로 펼쳐 과목별 세특·창체 영역·출결·행특을 따로 점검 (`js/record.js`)
- 기록 전체 점검: 학기 간 동일 세특, 칸 안 문장 반복, 학년도와 맞지 않는 날짜, 기타결석 일수 불일치
- 가상 학생 샘플: `samples/가상학생_전공과_학생부.hwpx`, `samples/가상학생_학생부_샘플.pdf`, `samples/가상학생_학생부_샘플.hwpx` (실제 학생 아님)
- 사용한 오픈소스: `THIRD_PARTY_NOTICES.md`

## 기재요령 찾아보기
- 파싱자료(2026 기재요령 초·중·고)를 `tools/build_guide.py`로 조각 색인(`data/guide/`)으로 만들어 브라우저 안에서 검색
- 점검 결과 메모의 '기재요령에서 찾기'로 해당 조항 바로 열기

## AI 첨삭 (Gemini, 선택)
- 서술형 칸(세특·창체·행특 등)의 [AI 첨삭]: 규칙으로 못 잡는 개별성 부족, 근거 없는 평가, 영역 불일치를 짚고 고쳐 쓴 문장을 제안. 원문에 연필 점선과 가·나·다 번호로 표시
- 보내는 것: 그 칸의 가린 글 + 영역 이름 + 관련 기재요령 발췌(최대 5개). 보내기 전에 보낼 글을 보여 주고, 가리지 않은 주민번호·전화·이메일이 있으면 보내지 않음
- ① 학교 서버: `api/semantic.js`(Vercel 서버 함수). 키는 Vercel 환경변수 `GEMINI_API_KEY`에만 둠. 빨간펜 화면 주소에서만 받고(CORS), 한 주소당 10분 12번·하루 300번으로 제한, 받은 글은 저장·기록하지 않음
- ② 선생님 키: 서버가 준비 전이거나 횟수를 다 쓰면 'AI 첨삭 설정'에 본인 Gemini 키를 넣어 브라우저에서 바로 보냄(키는 그 브라우저에만)
- 요청·응답 형식은 `js/semantic.js` 한 곳에서 서버와 브라우저가 함께 씀. 모델: `gemini-3.6-flash` → 없으면 `gemini-3.5-flash-lite` (환경변수 `GEMINI_MODEL`로 바꿀 수 있음)
- 시험: `node tests/semantic.test.mjs`(가짜 응답 42건), 화면 시험 `python3 tests/e2e_ai.py`
- 배포: Vercel에서 이 저장소를 가져온 뒤 Settings → Environment Variables에 `GEMINI_API_KEY` 추가
