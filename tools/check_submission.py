# 제출 전 확인 (기말 과제 안내 '제출 전 확인'·'통과 조건'·감점 기준, 11/24 수정본)
# 사용: python3 tools/check_submission.py
import json, re, subprocess, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
START, DEADLINE = '2026-11-18', '2026-12-09'   # 충북대: 12주차 수업일 ~ 15주차 수업일 23:59
REPO = 'https://github.com/Gitub-fx/saenggibu-redpen'
SITE = 'https://gitub-fx.github.io/saenggibu-redpen/'
ok_all = True

def say(ok, msg, fix=''):
    global ok_all
    ok_all &= ok
    print(('통과 ' if ok else '확인 ') + msg + ('' if ok or not fix else f'\n      → {fix}'))

def git(*a):
    return subprocess.run(['git', *a], cwd=ROOT, capture_output=True, text=True).stdout

# 1. 커밋한 날 (모자란 하루마다 −5점, 최대 −20점). 마감 뒤 커밋은 세지 않음
days = sorted({d for d in git('log', f'--since={START}', '--date=format:%Y-%m-%d', '--format=%ad').split() if d <= DEADLINE})
say(len(days) >= 5, f'커밋한 날 {len(days)}일 (5일 이상): {", ".join(d[5:] for d in days)}', '날짜를 나눠 커밋하기')

# 2. 커밋 기록을 지우지 않음 (−10점): 원격과 로컬 기록이 이어지는지
git('fetch', '-q', 'origin')
behind = git('rev-list', '--count', 'HEAD..origin/main').strip()
ahead = git('rev-list', '--count', 'origin/main..HEAD').strip()
say(git('merge-base', '--is-ancestor', 'origin/main', 'HEAD') == '' and subprocess.run(['git', 'merge-base', '--is-ancestor', 'origin/main', 'HEAD'], cwd=ROOT).returncode == 0,
    f'원격 기록이 로컬 기록 안에 있음 (올리지 않은 커밋 {ahead}개)', 'force push·squash 하지 말 것')

# 3. CHECKLIST.md: 맨 위 폴더, 대문자, 디자인 줄 3개 이상, 한 줄에 하나
ck = ROOT / 'CHECKLIST.md'
rows = [l for l in ck.read_text(encoding='utf-8').splitlines() if l.startswith('|') and not l.startswith('|---')][1:] if ck.exists() else []
design = [r for r in rows if r.split('|')[1].strip() == '디자인']
say(ck.exists() and len(design) >= 3, f'CHECKLIST.md 디자인 줄 {len(design)}개, 전체 {len(rows)}줄')
bad = [r for r in rows if len(r.strip('|').split('|')) != 5]
say(not bad, 'CHECKLIST.md 표 칸 수(5칸)', f'칸이 어긋난 줄: {bad[:2]}')

# 4. 영상: video 폴더에 코드, mp4 길이 (과정 2~3분, 트레일러 30~60초), node_modules는 커밋하지 않음
vdir = ROOT / 'video'
code = [p for p in vdir.rglob('*') if p.suffix in ('.tsx', '.ts', '.jsx', '.js') and 'node_modules' not in p.parts] if vdir.exists() else []
say(bool(code), f'video 폴더의 영상 코드 {len(code)}개', '12/5·12/6에 Remotion으로 만들 예정')
def dur(p):
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'json', str(p)], capture_output=True, text=True).stdout
    return float(json.loads(out or '{}').get('format', {}).get('duration', 0))
mp4 = list(vdir.rglob('*.mp4')) if vdir.exists() else []
for name, lo, hi in (('trailer', 30, 60), ('process', 120, 180)):
    found = [p for p in mp4 if name in p.name.lower()]
    if found:
        d = dur(found[0]); say(lo <= d <= hi, f'{found[0].name} {d:.1f}초 ({lo}~{hi}초)', '"45초로 줄여 줘"처럼 길이만 고치기')
    else:
        say(False, f'{name} mp4 없음 ({lo}~{hi}초)')
tracked_nm = [f for f in git('ls-files').splitlines() if 'node_modules/' in f]
say(not tracked_nm, 'node_modules를 커밋하지 않음', f'{len(tracked_nm)}개 파일 → git rm -r --cached')

# 5. 로그인 없이 열리는지 (Public −10점)
for url in (REPO, SITE, REPO + '/blob/main/CHECKLIST.md'):
    try:
        code_ = urllib.request.urlopen(urllib.request.Request(url, method='HEAD'), timeout=15).status
    except Exception as e:
        code_ = getattr(e, 'code', str(e))
    say(code_ == 200, f'{url} 열림 ({code_})', '시크릿 창에서도 열어 보기')

print('\n모두 통과' if ok_all else '\n아직 남은 항목이 있습니다')
