"""파싱자료의 범교과 학습주제 표와 학교 창체 시간 배당 표를 앱이 쓰는 이름 목록으로 만든다.

사용법: python3 tools/build_cross.py <파싱자료 폴더>
결과: data/cross_curricular.json
- 범교과: 충청북도교육청 범교과 학습주제 10개와 세부 활동주제(시수, 필수·권장, 근거)
- 학교: 충주성모학교 2026 초등 창체 시간 배당의 활동명(괄호 속 담당 부서는 뺌)
"""
import json, os, re, sys

def strip(s):
    s = re.sub(r'<br\s*/?>', ' ', s)
    s = re.sub(r'<[^>]+>', '', s)
    return re.sub(r'\s+', ' ', s.replace('․', '·').replace('ㆍ', '·').replace('‧', '·')).strip()

def rows(html):
    # 칸 안의 작은 표(안전교육 7대 영역)는 글로 바꿔 둔다
    depth, out, i = 0, '', 0
    for m in re.finditer(r'<table>|</table>', html):
        if m.group() == '<table>':
            depth += 1
            if depth == 1: out += html[i:m.end()]
            elif depth == 2: out += html[i:m.start()]
        else:
            if depth == 2: pass
            elif depth == 1: out += html[i:m.end()]
            depth -= 1
        i = m.end()
    out += html[i:]
    for tr in re.findall(r'<tr>(.*?)</tr>', out, re.S):
        yield [(int((re.search(r'rowspan="(\d+)"', a) or [0, 1])[1]), strip(c)) for a, c in re.findall(r'<t[dh]([^>]*)>(.*?)</t[dh]>', tr, re.S)]

def cross(md):
    table = re.search(r'<table>.*?</table>\s*\n\s*\n', md, re.S).group(0)
    topics, cur, left = [], None, 0
    for cells in list(rows(table))[1:]:
        if left == 0:
            span, name = cells[0]
            cur = {'주제': name.replace(' ', '').replace('*', ''), '세부': []}
            topics.append(cur); left = span; cells = cells[1:]
        left -= 1
        if len(cells) < 3: continue
        item = {'이름': cells[0][1].replace('*', ''), '시수': cells[1][1], '구분': cells[2][1]}
        if len(cells) > 3: item['근거'] = cells[3][1][:160]
        cur['세부'].append(item)
    return topics

def school(md):
    table = re.search(r'<table>.*?</table>', md, re.S).group(0)
    acts, area, sub = [], '', ''
    grades = ['초1', '초2', '초3', '초4', '초5', '초6']
    for cells in rows(table):
        texts = [c for _, c in cells]
        if not texts or texts[0] in ('구 분', '활동내용(부서)', '초1') or '소계' in texts or '계' in texts[:1]: continue
        nums = [t for t in texts if re.fullmatch(r'\d*', t)]
        words = [t for t in texts if not re.fullmatch(r'\d*', t)]
        if len(words) == 3: area, sub, name = words
        elif len(words) == 2: sub, name = words
        elif len(words) == 1: name = words[0]
        else: continue
        name = re.sub(r'\((교무|학생생활|유초등|정보부|진로전공|연구부)\??\)', '', name).strip()
        hours = dict(zip(grades, texts[-6:]))
        for one in re.split(r'(?<=교육)\s+(?=[가-힣]+ ?예방교육)', name):  # 한 칸에 두 활동
            acts.append({'영역': area.replace(' ', ''), '구분': sub.replace(' ', ''), '이름': one.strip(), '시수': {g: h for g, h in hours.items() if h}})
    return acts

if __name__ == '__main__':
    root = sys.argv[1]
    d = os.path.join(root, '07_창의적체험활동')
    data = {
        '출처': '초등학교 범교과 학습 주제별 학교교육과정 편성 운영 사항 및 창체 시수 편성.hwp',
        '범교과': cross(open(os.path.join(d, '초등_범교과학습주제_편성운영(충북).md'), encoding='utf-8').read()),
        '학교': {'이름': '충주성모학교', '학년도': 2026, '학교급': '초등학교', '활동': school(open(os.path.join(d, '초등_창체시간배당(충주성모학교_2026).md'), encoding='utf-8').read())},
    }
    json.dump(data, open('data/cross_curricular.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print(len(data['범교과']), '주제', sum(len(t['세부']) for t in data['범교과']), '세부', len(data['학교']['활동']), '학교 활동')
