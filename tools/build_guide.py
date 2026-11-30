"""파싱자료(기재요령 Markdown, 항목별 폴더)를 '기재요령 찾아보기'용 조각 색인으로 만든다.

사용법: python3 tools/build_guide.py <파싱자료 폴더> [<파싱자료 폴더> ...]
결과: data/guide/고등학교.json, 중학교.json, 초등학교.json

- 교육부(중·고), 충청북도교육청 배포(초등) 기재요령만 넣는다. 학교 내부 자료(교무기획부·현장점검 결과)는 넣지 않는다.
- 제목(#, ##, ###)마다 조각을 나누고, 표는 칸을 ' | '로 이은 줄 글로 바꾼다. 조각이 길면 1,500자 안팎으로 다시 나눈다.
"""
import json, os, re, sys

FOLDER_AREA = {
    '01_공통_작성원칙': '공통', '02_인적학적사항': '인적·학적사항', '03_출결상황': '출결상황', '04_수상경력': '수상경력',
    '05_자격증_국가직무능력표준(고)': '자격증', '06_학교폭력조치상황': '학교폭력 조치상황', '07_창의적체험활동': '창의적 체험활동',
    '08_일상생활활동(특수교육)': '일상생활 활동', '09_교과학습발달상황': '교과학습발달상황', '10_자유학기활동(중)': '자유학기활동',
    '11_독서활동': '독서활동', '12_행동특성및종합의견': '행동특성 및 종합의견', '13_기타사항': '기타사항',
    '14_자료보존_정정_제공': '보존·정정·제공', '15_참고자료': '참고자료',
}
LEVEL_PREFIX = {'고등_': '고등학교', '중학교_': '중학교', '초등_': '초등학교'}
SKIP = re.compile(r'교무기획부|현장점검|나이스_학년말|^README|^index')


def table_to_text(html):
    rows = []
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', html, re.S | re.I):
        cells = [re.sub(r'<[^>]+>', ' ', c).strip() for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', tr, re.S | re.I)]
        cells = [re.sub(r'\s+', ' ', c.replace('<br>', ' ')) for c in cells if c.strip()]
        if cells:
            rows.append(' | '.join(cells))
    return '\n'.join(rows)


def clean(md):
    md = re.sub(r'<table[\s\S]*?</table>', lambda m: '\n' + table_to_text(m.group(0)) + '\n', md, flags=re.I)
    md = re.sub(r'<br\s*/?>', ' ', md)
    md = re.sub(r'<[^>]+>', '', md)
    md = re.sub(r'^\s*\|?\s*:?-{3,}.*$', '', md, flags=re.M)
    md = re.sub(r'^\s*\|\s*|\s*\|\s*$', '', md, flags=re.M)
    md = re.sub(r'\\([~*_|#\-.()[\]])', r'\1', md)
    md = re.sub(r'^> 출처:.*$', '', md, flags=re.M)
    md = md.replace('&nbsp;', ' ').replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>')
    md = re.sub(r'[ \t]+', ' ', md)
    return re.sub(r'\n{3,}', '\n\n', md).strip()


def chunks_of(text, title_base):
    out, cur_title, buf = [], title_base, []

    def flush():
        body = re.sub(r'^#{1,6}\s*', '', '\n'.join(buf), flags=re.M).strip()
        if len(re.sub(r'\s', '', body)) < 30:
            return
        while len(body) > 1800:
            cut = body.rfind('\n', 0, 1500)
            cut = cut if cut > 600 else 1500
            out.append((cur_title, body[:cut].strip()))
            body = body[cut:].strip()
        out.append((cur_title, body))

    for line in text.split('\n'):
        m = re.match(r'^(#{1,3})\s+(.+)$', line)
        if m and len(m.group(2)) < 60:
            flush()
            buf = []
            cur_title = m.group(2).strip()
            continue
        buf.append(line)
    flush()
    return out


def main(roots):
    out = {'고등학교': [], '중학교': [], '초등학교': []}
    for root in roots:
        for folder, area in FOLDER_AREA.items():
            d = os.path.join(root, folder)
            if not os.path.isdir(d):
                continue
            for name in sorted(os.listdir(d)):
                if not name.endswith('.md') or SKIP.search(name):
                    continue
                level = next((v for k, v in LEVEL_PREFIX.items() if name.startswith(k)), None)
                if not level:
                    continue
                doc = name[len(next(k for k in LEVEL_PREFIX if name.startswith(k))):-3]
                text = clean(open(os.path.join(d, name), encoding='utf-8').read())
                for i, (title, body) in enumerate(chunks_of(text, doc.replace('_', ' '))):
                    out[level].append({'id': f'{level[0]}-{len(out[level])}', 'area': area, 'doc': doc.replace('_', ' '), 'title': title, 'text': body})
    os.makedirs('data/guide', exist_ok=True)
    for level, items in out.items():
        path = f'data/guide/{level}.json'
        json.dump({'level': level, 'source': '2026 학교생활기록부 기재요령' + ('(초등학교, 충청북도교육청 유초등교육과 배포)' if level == '초등학교' else f'({level}, 교육부)'), 'items': items},
                  open(path, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        print(level, len(items), 'chunks', os.path.getsize(path) // 1024, 'KB')


if __name__ == '__main__':
    main(sys.argv[1:])
