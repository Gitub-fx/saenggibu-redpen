# 영상 (Remotion)

과제 안내에 따라 두 영상을 코드로 만듭니다. 화면·자막은 모두 이 폴더의 코드가 그립니다(음성 없음, 자막만).

| 영상 | 길이 | 코드 | 결과 |
|---|---|---|---|
| 트레일러 | 48초 | `src/Trailer.tsx` | `out/trailer.mp4` |
| 만든 과정 소개 | 2분 49초 | `src/Process.tsx` | `out/process.mp4` |

- 앱과 같은 '교정지' 색·글꼴(`src/theme.ts`): 종이 흰색, 먹색, 교정 빨강, 형광 노랑 / Noto Serif KR, Pretendard, Nanum Pen Script
- 교정 부호(취소선·물결 밑줄·형광펜)와 손글씨 메모는 `src/parts.tsx`
- 앱 화면 캡처는 `public/` (가상 학생 자료로 찍음, 실제 학생 정보 없음)

## 만들기
```bash
cd video
npm install
npx remotion studio            # 미리 보기
npx remotion render src/index.ts Trailer out/trailer.mp4
npx remotion render src/index.ts Process out/process.mp4
```
`node_modules`는 커밋하지 않습니다(.gitignore).
