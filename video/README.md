# 영상 (Remotion)

과제 안내에 따라 두 영상을 코드로 만듭니다. 화면·자막은 Remotion 코드가, 배경 음악과 효과음은 `audio/make_audio.py`가 만듭니다(내레이션 없음, 외부 음원 없음).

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

## 소리 (12/9 추가)
배경 음악(잔잔한 패드와 뜯는 소리)과 효과음(빨간 펜 긋는 소리, 손글씨 사각거림, 장면 넘김, 딸깍, 도장, 마무리 종소리)을 numpy로 합성합니다. 효과음 시각은 장면 길이와 등장 프레임에 맞췄습니다.
```bash
python3 audio/make_audio.py   # audio/trailer.wav, audio/process.wav
ffmpeg -i out/trailer.mp4 -i audio/trailer.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:a aac -b:a 192k -shortest out/trailer_sound.mp4
```
