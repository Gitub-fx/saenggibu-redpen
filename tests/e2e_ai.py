# AI 첨삭 화면 시험 (Playwright, Gemini 서버 응답은 가짜): python3 -m http.server 8765 실행 후
# python3 tests/e2e_ai.py [스크린샷 경로]
import asyncio, sys, json
from playwright.async_api import async_playwright

FAKE = {"model": "gemini-3.6-flash", "summary": "참여 사실은 분명하지만 학생만의 행동이 잘 드러나지 않습니다.", "items": []}

async def main(shot):
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        pg = await b.new_page(viewport={'width': 1280, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
        sent = []
        async def api(route):
            if route.request.method == 'GET':
                return await route.fulfill(status=200, content_type='application/json', body=json.dumps({"ok": True, "ready": True}), headers={'Access-Control-Allow-Origin': '*'})
            body = json.loads(route.request.post_data); sent.append(body)
            text = body['text']
            # 원문 첫 문장을 인용해 돌려준다
            first = text.split('.')[0][:30]
            fake = dict(FAKE, items=[
                {"kind": "개별성 부족", "quote": first, "why": "어느 학생에게나 쓸 수 있는 문장입니다. 이 학생이 맡은 역할과 행동을 적어 주세요.", "guide": {"id": "G1", "title": body['guide'][0]['title'] if body['guide'] else ''} if body['guide'] else None, "rewrite": "(관찰한 구체적 행동을 넣어 주세요) " + first + " 꼼꼼하게 마무리함."},
                {"kind": "근거 없는 평가", "quote": "지어낸 구절", "why": "관찰 근거 없이 평가만 있습니다.", "guide": None, "rewrite": ""},
            ])
            await route.fulfill(status=200, content_type='application/json', body=json.dumps(fake, ensure_ascii=False), headers={'Access-Control-Allow-Origin': '*'})
        await pg.route('**/api/semantic', api)
        await pg.goto('http://localhost:8765/'); await pg.wait_for_timeout(800)
        await pg.click('#sample')
        await pg.wait_for_function("document.querySelector('#fileResult h3')", timeout=60000)
        btns = await pg.locator('#fileResult .ai-btn').count()
        print('AI 첨삭 버튼 수', btns)
        print('설정 상태', await pg.inner_text('#aiStatus'))
        btn = pg.locator('#fileResult .ai-btn').first
        await btn.scroll_into_view_if_needed(); await btn.click()
        print('동의 화면', (await pg.inner_text('#fileResult .ai-panel'))[:200])
        await pg.click('#fileResult .ai-panel [data-ai-send]')
        await pg.wait_for_selector('#fileResult .ai-items', timeout=20000)
        print('결과', await pg.inner_text('#fileResult .ai-panel'))
        print('연필 표시', await pg.locator('#fileResult .m.AI').count(), '/ 보낸 글자수', len(sent[0]['text']), '/ 발췌', [g['title'] for g in sent[0]['guide']])
        print('보낸 글에 ● 아닌 이름 표시 없음', '성명' not in sent[0]['text'])
        print('errors', errs)
        if shot:
            row = pg.locator('#fileResult .proof-row', has=pg.locator('.ai-panel')).first
            await row.screenshot(path=shot)
            await pg.set_viewport_size({'width': 390, 'height': 900})
            await pg.wait_for_timeout(300)
            await row.screenshot(path=shot.replace('.png', '-mobile.png'))
        await b.close()

asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else None))
