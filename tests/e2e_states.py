# 휴대폰 화면·빈 화면·오류 상태 시험 (Playwright). python3 -m http.server 8765 실행 후
# python3 tests/e2e_states.py [스크린샷 접두어]
import asyncio, sys, os, tempfile
from playwright.async_api import async_playwright

P = sys.argv[1] if len(sys.argv) > 1 else None
tmp = tempfile.mkdtemp()
def f(name, data):
    p = os.path.join(tmp, name); open(p, 'wb').write(data); return p
TXT, BROKEN, EMPTY = f('메모.txt', b'hello'), f('깨진.pdf', b'%PDF-1.4\nbroken'), f('빈파일.hwp', b'')
fails = 0
def t(name, cond, d=''):
    global fails
    fails += 0 if cond else 1
    print(('OK  ' if cond else 'FAIL'), name, '' if cond else d)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        async def page(w, h=900, touch=False):
            ctx = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
            pg = await ctx.new_page()
            await pg.route('**/*vercel.app/**', lambda r: r.abort())
            await pg.goto('http://localhost:8765/'); await pg.wait_for_timeout(1000); return pg
        async def shot(pg, sel, name):
            if P: await pg.locator(sel).screenshot(path=f'{P}-{name}.png')

        # 휴대폰: 첫 화면에 파일 넣는 칸이 보이고, 가로로 넘치지 않음
        m = await page(390, 844, touch=True)
        if P: await m.screenshot(path=f'{P}-mobile-home.png')
        box = await m.locator('#drop').bounding_box()
        t('휴대폰 첫 화면에서 파일 칸이 보임', box and box['y'] < 844, box)
        t('휴대폰: 터치 문구', await m.locator('#drop .touch-only').is_visible())
        for tab in ('#tab-file', '#tab-text', '#tab-guide'):
            await m.click(tab); await m.wait_for_timeout(200)
            over = await m.evaluate('document.documentElement.scrollWidth - innerWidth')
            t(f'휴대폰 {tab} 가로 넘침 없음', over <= 0, over)
        await m.click('#tab-file')
        await m.click('#sampleClass'); await m.wait_for_selector('#fileResult h3', timeout=60000)
        over = await m.evaluate('document.documentElement.scrollWidth - innerWidth')
        t('휴대폰 결과 가로 넘침 없음', over <= 0, over)
        await shot(m, '#fileResult .result-head', 'mobile-result-head')

        d = await page(1280)
        t('처음 파일 결과 칸은 안내 문구', 'state empty' in await d.inner_html('#filecheck'))
        await shot(d, '#filecheck', 'empty-file')
        for path, title, name in ((TXT, '이 형식은 점검할 수 없습니다', 'error-unsupported'), (BROKEN, '파일을 열 수 없습니다', 'error-broken'), (EMPTY, '빈 파일입니다', 'error-empty')):
            await d.set_input_files('#file', path); await d.wait_for_selector('#fileResult .state.error', timeout=20000)
            txt = await d.inner_text('#fileResult')
            t(f'오류: {title}', title in txt, txt)
            if path == TXT: t('txt는 문장 점검으로 안내', await d.locator('[data-state-act="text"]').count() == 1)
            await shot(d, '#fileResult', name)
        # 연결 끊김: 샘플을 못 불러옴 → 다시 시도로 회복
        await d.route('**/samples/**', lambda r: r.abort())
        await d.click('#sample'); await d.wait_for_selector('#fileResult .state.error')
        t('오류: 샘플 연결 끊김', '불러오지 못했습니다' in await d.inner_text('#fileResult'))
        await shot(d, '#fileResult', 'error-network')
        await d.unroute('**/samples/**')
        await d.click('[data-state-act="retry"]'); await d.wait_for_selector('#fileResult h3', timeout=60000)
        t('다시 시도로 회복', await d.locator('#fileResult .proof-row').count() > 0)
        # 읽기 도구를 못 내려받음 → '연결' 오류
        d2 = await page(1280)
        await d2.route('**/vendor/kordoc-browser.mjs', lambda r: r.abort())
        await d2.click('#sample'); await d2.wait_for_selector('#fileResult .state.error', timeout=20000)
        t('오류: 읽기 도구 연결 끊김', '인터넷 연결이 끊겼습니다' in await d2.inner_text('#fileResult'), await d2.inner_text('#fileResult'))
        # 문장 점검: 빈 입력, 교정 없음 도장
        await d.click('#tab-text'); await d.click('#run')
        t('빈 문장 안내', '비어 있습니다' in await d.inner_text('#result'))
        await d.fill('#input', '모둠 활동에서 자료를 찾아 정리하고 발표 순서를 정함.'); await d.click('#run')
        t('교정 없음 도장', await d.locator('#result .stamp').count() == 1)
        await shot(d, '#result', 'clean')
        # 기재요령: 못 찾음, 자료 못 불러옴
        await d.click('#tab-guide'); await d.fill('#guideQuery', '우주정거장'); await d.press('#guideQuery', 'Enter'); await d.wait_for_timeout(1200)
        t('기재요령 못 찾음 안내', 'state empty' in await d.inner_html('#guideResult'))
        d3 = await page(1280)
        await d3.route('**/data/guide/**', lambda r: r.abort())
        await d3.click('#tab-guide'); await d3.fill('#guideQuery', '대회'); await d3.press('#guideQuery', 'Enter'); await d3.wait_for_selector('#guideResult .state.error')
        t('기재요령 자료 못 불러옴 → 다시 찾기', await d3.locator('[data-state-act="guide-retry"]').count() == 1)
        # 규칙을 못 불러옴
        d4 = await (await b.new_context(viewport={'width': 1280, 'height': 900})).new_page()
        await d4.route('**/data/rules.json', lambda r: r.abort())
        await d4.goto('http://localhost:8765/'); await d4.wait_for_timeout(1000)
        t('규칙 못 불러옴 → 새로고침 안내', '점검 규칙을 불러오지 못했습니다' in await d4.inner_text('#fileResult'))
        await b.close()
    print('\n모두 통과' if not fails else f'\n{fails}개 실패')
    sys.exit(1 if fails else 0)

asyncio.run(main())
