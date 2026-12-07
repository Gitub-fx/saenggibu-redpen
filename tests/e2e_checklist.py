# CHECKLIST.md의 줄마다 화면에서 정말 그렇게 보이는지 확인한다 (Playwright).
# python3 -m http.server 8765 실행 후: python3 tests/e2e_checklist.py [주소] [결과 md 경로]
# 결과는 줄 번호·항목·확인 방법·통과 여부를 표로 남긴다 (docs/CHECKLIST_검증.md).
import asyncio, json, os, re, sys, tempfile, datetime
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765/'
OUT = sys.argv[2] if len(sys.argv) > 2 else None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rows = [l for l in open(os.path.join(ROOT, 'CHECKLIST.md'), encoding='utf-8') if l.startswith('| ') and not l.startswith('| 축')]
items = [[c.strip() for c in r.strip().strip('|').split('|')][:2] for r in rows]
results = {}

def rec(i, ok, how):
    results[i] = (ok, how)
    print(('OK  ' if ok else 'FAIL'), i + 1, items[i][1], '—', how)

SENT = '위 학생은 1학기 학급 반장으로 활동하며 교내 토론대회에서 최우수상을 받았다. **리더십**이 뛰어나며 학교폭력예방교육(2026.03.04~2026.07.08)에 참여함.'

async def fake_api(route):
    if route.request.method == 'GET':
        return await route.fulfill(status=200, content_type='application/json', body='{"ok":true,"ready":true}', headers={'Access-Control-Allow-Origin': '*'})
    body = json.loads(route.request.post_data); first = body['text'].split('.')[0][:20].strip()
    fake = {'model': 'gemini-3.6-flash', 'summary': '시험 응답', 'items': [{'kind': '개별성 부족', 'quote': first, 'why': '시험', 'rewrite': first + ' 매끄럽게 완성함.'}]}
    await route.fulfill(status=200, content_type='application/json', body=json.dumps(fake, ensure_ascii=False), headers={'Access-Control-Allow-Origin': '*'})

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        async def page(w=1280, h=900, touch=False):
            ctx = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
            pg = await ctx.new_page()
            await pg.route('**/api/semantic', fake_api)
            await pg.goto(BASE); await pg.wait_for_timeout(1200)
            return pg
        d = await page()
        css = lambda sel, prop: d.evaluate(f"getComputedStyle(document.querySelector({json.dumps(sel)})).{prop}")

        bg = await css('body', 'backgroundImage'); bgc = await css('body', 'backgroundColor')
        rec(0, bg == 'none' and 'rgb(238, 240, 242)' in bgc, f'배경 그라데이션 없음, 책상 회색 {bgc}')
        txt = await d.inner_text('body')
        rec(1, '시작하기' not in txt and await d.locator('.specimen').count() == 1, "'시작하기' 버튼 없음, 교정 예시(.specimen) 있음")
        rec(2, not re.search('[🚫📏🤖]', txt), '이모지 카드 없음')

        await d.click('#tab-text'); await d.select_option('#area', '창체_자율자치') if await d.locator('#area option[value="창체_자율자치"]').count() else None
        await d.fill('#input', SENT); await d.click('#run'); await d.wait_for_timeout(300)
        deco = await d.evaluate("[...document.querySelectorAll('#result .m')].map(e => [e.className, getComputedStyle(e).textDecorationLine, getComputedStyle(e).textDecorationStyle, getComputedStyle(e).backgroundImage])")
        has = lambda k, f: any(k in c and f(c, l, s, g) for c, l, s, g in deco)
        rec(4, has('금지', lambda c, l, s, g: 'line-through' in l) and has('형식', lambda c, l, s, g: s == 'wavy') and has('확인', lambda c, l, s, g: 'gradient' in g), '금지 취소선·형식 물결·확인 형광 확인')
        fonts = await d.evaluate("[getComputedStyle(document.querySelector('#result .proof-text')).fontFamily, getComputedStyle(document.body).fontFamily, [...document.querySelectorAll('*')].some(e => getComputedStyle(e).fontFamily.includes('Nanum Pen'))]")
        rec(3, 'Noto Serif KR' in fonts[0] and 'Pretendard' in fonts[1] and fonts[2], f'원문 {fonts[0].split(",")[0]}, 화면 {fonts[1].split(",")[0]}, 손글씨 {fonts[2]}')
        tabs = await d.evaluate("[...document.querySelectorAll('[role=tab]')].map(t => t.id)")
        rec(5, tabs[:2] == ['tab-file', 'tab-text'], f'탭 순서 {tabs}')
        rad = await css('#run', 'borderRadius'); sh = await css('#input', 'boxShadow')
        rec(6, float(rad.replace('px', '') or 0) <= 4 and sh in ('none', ''), f'버튼 모서리 {rad}, 입력칸 그림자 {sh}')
        rec(7, await css('h1', 'wordBreak') == 'keep-all', '제목 word-break: keep-all')
        cols = await d.evaluate("getComputedStyle(document.querySelector('#result .proof-row')).gridTemplateColumns.split(' ').length")
        rec(8, cols == 3, f'교정지 칸 수 {cols}')
        marked = await d.evaluate("[...document.querySelectorAll('#result .m')].map(e => e.textContent)")
        rec(9, any('대회' in m for m in marked) and any('반장' in m for m in marked), "'대회'·'반장' 표시가 모두 보임")
        refs = await d.locator('#result sup.ref').count(); nums = await d.evaluate("[...document.querySelectorAll('#result .num')].map(e => e.textContent)")
        rec(10, refs > 3 and any(',' in n for n in nums), f'번호 {refs}개, 묶은 번호 {[n for n in nums if "," in n]}')
        tags = await d.evaluate("[...document.querySelectorAll('#result .proof-head .tag')].map(e => [e.textContent, getComputedStyle(e).borderTopColor])")
        rec(11, all(not t.endswith(' 0') for t, _ in tags) and any('215, 25, 31' in c for t, c in tags if '금지' in t), f'꼬리표 {[t for t, _ in tags]}')

        await d.click('#tab-file'); await d.click('#sampleClass'); await d.wait_for_selector('#fileResult h3', timeout=60000)
        rec(12, await d.locator('#fileResult details.clean').count() > 0, '문제없는 칸 접기(details.clean)')
        rec(21, await d.locator('#fileResult .proof-notes', has_text='다른 학생과').count() > 0, '반 전체 샘플에서 다른 학생과 같은 기재 표시')
        # 근거 → 기재요령 탭
        link = d.locator('#fileResult [data-guide]').first
        await link.evaluate("e => e.closest('details') && (e.closest('details').open = true)"); await link.click(); await d.wait_for_timeout(1500)
        rec(14, await d.get_attribute('#tab-guide', 'aria-selected') == 'true' and await d.locator('#guideResult mark.find').count() > 0, '근거 링크 → 기재요령 탭에서 형광펜 표시')

        # AI 첨삭 (가짜 서버 응답)
        await d.click('#tab-file')
        btn = d.locator('#fileResult .ai-btn').first
        await btn.evaluate("e => e.closest('details') && (e.closest('details').open = true)"); await btn.click()
        consent = await d.inner_text('#fileResult .ai-panel')
        rec(15, '학교 서버' in consent or '내 키' in consent, '키는 서버에(학교 서버로 보냄 안내), 선생님 키 설정 있음' if await d.locator('#aiKey').count() else '선생님 키 설정 없음')
        rec(16, '보낼 글 확인' in consent and '보내기' in consent, '보내기 전 보낼 글 확인')
        await d.click('#fileResult .ai-panel [data-ai-send]'); await d.wait_for_selector('#fileResult .ai-items', timeout=20000)
        src = open(os.path.join(ROOT, 'js', 'semantic.js'), encoding='utf-8').read()
        rec(17, '개별성 부족' in src and '금지어·날짜·특수문자·글자수는 다른 검사기가 보므로' in src, '지시문: 규칙이 잡는 것은 빼고 내용만')
        rec(18, 'G1' in src and '원문에서 이 구절을 찾지 못했습니다' in open(os.path.join(ROOT, 'js', 'app.js'), encoding='utf-8').read(), '발췌 번호(G1)로 근거, 못 찾은 인용 표시')
        rec(19, '관찰한 구체적 행동을 넣어 주세요' in src, '빈자리 표시 지시')
        pencil = await d.evaluate("(() => { const m = document.querySelector('#fileResult .m.AI'); return m && getComputedStyle(m).borderBottomStyle; })()")
        rec(20, pencil == 'dotted' and await d.locator('#fileResult sup.ref.ai').count() > 0, f'연필 점선({pencil}), 가·나·다 번호')
        rec(29, await d.locator('#fileResult .ai-rewrite mark.novel').count() > 0, '원문에 없는 말 형광 밑줄')

        # 임원
        await d.click('#tab-text')
        await d.fill('#input', '1학기 전교 학생자치회 부회장(2026.03.01.-2026.08.18.)으로 활동함. 방송부장으로 장비를 관리함.'); await d.click('#run'); await d.wait_for_timeout(300)
        rec(22, '임원' not in await d.inner_text('#result'), '기재요령 예시(1학기 임원)·방송부장에 임원 메모 없음')
        # 빈 화면·도장
        await d.fill('#input', '모둠 활동에서 자료를 찾아 정리하고 발표 순서를 정함.'); await d.click('#run')
        fresh = await page()
        rec(25, await fresh.locator('#fileResult .state.empty').count() == 1 and await d.locator('#result .stamp').count() == 1, '처음 안내 문구, 교정 없음 도장')
        # 창체 교육 이름 대조(초등)
        await d.select_option('#level', '초등학교'); await d.wait_for_timeout(200)
        if await d.locator('#area option[value="창체_자율자치"]').count(): await d.select_option('#area', '창체_자율자치')
        await d.fill('#input', '소방훈련에 참여함.'); await d.click('#run'); await d.wait_for_timeout(300)
        rec(30, '지진·화재·민방공 대피 훈련' in await d.inner_text('#result'), "초등 '소방훈련' → 학교 계획 이름 안내")

        # 오류·연결 끊김·읽는 중
        tmp = tempfile.mkdtemp(); txtf = os.path.join(tmp, '메모.txt'); open(txtf, 'w').write('x')
        e = await page()
        await e.set_input_files('#file', txtf); await e.wait_for_selector('#fileResult .state.error')
        et = await e.inner_text('#fileResult')
        rec(26, '이 형식은 점검할 수 없습니다' in et and await e.locator('[data-state-act]').count() >= 2, '형식별 안내와 버튼')
        e2 = await page()
        await e2.route('**/vendor/kordoc-browser.mjs', lambda r: r.abort())
        await e2.click('#sample'); await e2.wait_for_selector('#fileResult .state.error', timeout=20000)
        rec(27, '인터넷 연결이 끊겼습니다' in await e2.inner_text('#fileResult') and await e2.locator('[data-state-act="retry"]').count() == 1, '연결 끊김 구분과 다시 시도')
        e3 = await page()
        await e3.route('**/samples/**', lambda r: asyncio.sleep(1.5))
        await e3.evaluate("document.getElementById('sample').click()"); await e3.wait_for_timeout(300)
        anim = await e3.evaluate("(() => { const p = document.querySelector('.pen-line'); return p && getComputedStyle(p).animationName; })()")
        rec(28, anim == 'pen', f'진행 표시 애니메이션 {anim}')
        # 같은 파일 다시 점검
        f = await page()
        sample = os.path.join(ROOT, 'samples', '가상학생_전공과_학생부.hwpx')
        await f.set_input_files('#file', sample); await f.wait_for_selector('#fileResult h3', timeout=60000)
        await f.evaluate("document.getElementById('fileResult').innerHTML = ''")
        await f.set_input_files('#file', sample)
        again = True
        try: await f.wait_for_selector('#fileResult h3', timeout=20000)
        except Exception: again = False
        await f.evaluate("document.querySelector('#fileResult h3').textContent = '바꾸기 전'")
        await f.select_option('#fileLevel', '중학교'); await f.wait_for_timeout(2500)
        rechecked = await f.inner_text('#fileResult h3') != '바꾸기 전'
        rec(31, again and rechecked, f'같은 파일 다시 고르기 {again}, 학교급 바꾸면 다시 점검 {rechecked}')

        # 휴대폰
        m = await page(390, 844, touch=True)
        box = await m.locator('#drop').bounding_box()
        rec(23, box['y'] < 844, f'휴대폰 첫 화면에 파일 칸(y={int(box["y"])})')
        rec(24, await m.locator('#drop .touch-only').is_visible() and (await m.inner_text('#tab-guide')).strip() == '기재요령', "'눌러서 학생부 파일 고르기', 탭 '기재요령'")
        await m.click('#sampleClass'); await m.wait_for_selector('#fileResult .proof-row', timeout=60000)
        mcols = await m.evaluate("getComputedStyle(document.querySelector('#fileResult .proof-row')).gridTemplateColumns.split(' ').length")
        over = await m.evaluate('document.documentElement.scrollWidth - innerWidth')
        rec(13, mcols == 1 and over <= 0, f'휴대폰 결과 세로 쌓기(칸 {mcols}), 가로 넘침 {over}')
        await b.close()

    fails = [i for i in range(len(items)) if not results.get(i, (False,))[0]]
    print(f'\n{len(items) - len(fails)}/{len(items)} 줄 확인', '' if not fails else f'실패: {[i + 1 for i in fails]}')
    if OUT:
        now = datetime.datetime.now().strftime('%Y-%m-%d %H:%M')
        lines = [f'# CHECKLIST 검증 ({now})', '', f'`tests/e2e_checklist.py`로 CHECKLIST.md의 줄마다 화면에서 확인한 결과입니다. 주소: {BASE}', '',
                 '| # | 축 | 항목 | 확인 방법 | 결과 |', '|---|---|---|---|---|']
        for i, (axis, item) in enumerate(items):
            ok, how = results.get(i, (False, '확인 못 함'))
            lines.append(f'| {i + 1} | {axis} | {item} | {how.replace("|", "/")} | {"통과" if ok else "실패"} |')
        open(OUT, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    sys.exit(1 if fails else 0)

asyncio.run(main())
