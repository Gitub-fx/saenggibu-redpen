"""트레일러·과정 영상의 소리를 코드로 만든다 (배경 음악 + 효과음). 외부 음원은 쓰지 않음.

사용: python3 video/audio/make_audio.py  → video/audio/trailer.wav, process.wav
그다음 영상에 입힘(그림은 다시 그리지 않음, 소리 크기는 -16 LUFS로 맞춤):
  ffmpeg -i out/trailer.mp4 -i audio/trailer.wav -map 0:v -map 1:a -c:v copy \
         -af loudnorm=I=-16:TP=-1.5:LRA=11 -c:a aac -b:a 192k -shortest out/trailer_sound.mp4

- 배경 음악: Cmaj7–Am7–Fmaj7–G6 잔잔한 패드 + 띄엄띄엄 뜯는 소리(Karplus-Strong), 84bpm
- 효과음: 빨간 펜 긋는 소리(걸러 낸 잡음), 장면 넘김(휙), 손글씨 메모(사각사각), 도장·딸깍
- 효과음 시각은 src/Trailer.tsx, src/Process.tsx의 장면 길이와 등장 프레임에 맞춤
"""
import os, wave
import numpy as np

SR = 44100
rng = np.random.default_rng(7)
HERE = os.path.dirname(os.path.abspath(__file__))


def env(n, a=0.01, r=0.2):
    e = np.ones(n)
    ai, ri = min(int(a * SR), n // 2), min(int(r * SR), n // 2)
    if ai: e[:ai] = np.linspace(0, 1, ai)
    if ri: e[-ri:] *= np.linspace(1, 0, ri)
    return e


def lowpass(x, cut):
    # 한 단 저역 통과(지수 이동 평균)
    a = np.exp(-2 * np.pi * cut / SR)
    y = np.empty_like(x); s = 0.0
    for i, v in enumerate(x):
        s = (1 - a) * v + a * s; y[i] = s
    return y


def bandnoise(dur, lo, hi):
    n = int(dur * SR)
    w = rng.standard_normal(n)
    return lowpass(w, hi) - lowpass(w, lo)


# ---------- 효과음 ----------
def pen(dur=0.45):
    """빨간 펜으로 긋는 소리: 종이 긁는 잡음 + 살짝 흔들리는 세기"""
    x = bandnoise(dur, 1800, 6500)
    t = np.arange(len(x)) / SR
    wob = 0.7 + 0.3 * np.sin(2 * np.pi * 23 * t) * np.sin(2 * np.pi * 3 * t)
    return x * wob * env(len(x), 0.02, 0.12) * 0.35


def scribble(dur=0.7):
    """손글씨 메모: 짧은 사각거림 여러 번"""
    out = np.zeros(int(dur * SR))
    pos = 0
    while pos < len(out) - 2000:
        seg = pen(rng.uniform(0.05, 0.12)) * rng.uniform(0.5, 0.9)
        out[pos:pos + len(seg)] += seg[: len(out) - pos]
        pos += len(seg) + int(rng.uniform(0.01, 0.05) * SR)
    return out * 0.8


def whoosh(dur=0.55):
    """장면 넘김: 부드럽게 올라갔다 내려가는 바람 소리"""
    n = int(dur * SR)
    w = rng.standard_normal(n)
    t = np.linspace(0, 1, n)
    out = np.zeros(n); s = 0.0
    for i in range(n):  # 시간에 따라 차단 주파수가 오르내리는 저역 통과
        cut = 300 + 2500 * np.sin(np.pi * t[i])
        a = np.exp(-2 * np.pi * cut / SR)
        s = (1 - a) * w[i] + a * s; out[i] = s
    return out * np.sin(np.pi * t) ** 2 * 0.3


def tick(f=1800, dur=0.05):
    """딸깍(숫자가 바뀔 때, 버튼)"""
    t = np.arange(int(dur * SR)) / SR
    return np.sin(2 * np.pi * f * t) * np.exp(-t * 90) * 0.35


def stamp():
    """도장·마무리: 낮은 '쿵' + 짧은 종이 소리"""
    t = np.arange(int(0.35 * SR)) / SR
    thump = np.sin(2 * np.pi * (110 - 60 * t) * t) * np.exp(-t * 14) * 0.6
    paper = bandnoise(0.35, 900, 4000) * np.exp(-t * 30) * 0.4
    return thump + paper


def chime():
    """마지막 장면: 맑은 두 음"""
    t = np.arange(int(1.6 * SR)) / SR
    a = sum(np.sin(2 * np.pi * f * t) * g for f, g in ((1046.5, .5), (2093, .15)))
    b = sum(np.sin(2 * np.pi * f * t) * g for f, g in ((1568, .45), (3136, .12)))
    out = a * np.exp(-t * 3) * 0.35
    out[int(0.18 * SR):] += (b * np.exp(-t * 3) * 0.3)[: len(out) - int(0.18 * SR)]
    return out


# ---------- 배경 음악 ----------
NOTE = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate(['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'])}
def hz(name, octave):
    return NOTE[name] * 2 ** (octave - 4)

CHORDS = [  # Cmaj7, Am7, Fmaj7, G6
    [('C', 3), ('E', 4), ('G', 4), ('B', 4)],
    [('A', 2), ('C', 4), ('E', 4), ('G', 4)],
    [('F', 2), ('A', 3), ('C', 4), ('E', 4)],
    [('G', 2), ('B', 3), ('D', 4), ('E', 4)],
]
MELODY = ['E', 'G', 'B', 'D', 'C', 'A', 'G', 'E']  # 펜타토닉 느낌으로 띄엄띄엄


def pad(freqs, dur):
    t = np.arange(int(dur * SR)) / SR
    x = sum(np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t + 0.3) for f in freqs)
    x *= 1 + 0.08 * np.sin(2 * np.pi * 0.4 * t)  # 천천히 숨 쉬듯
    return x / len(freqs) * env(len(t), 0.6, 0.8)


def pluck(f, dur=1.4):
    n = int(dur * SR); p = int(SR / f)
    buf = rng.uniform(-1, 1, p); out = np.zeros(n)
    for i in range(n):
        out[i] = buf[i % p]
        buf[i % p] = 0.5 * (buf[i % p] + buf[(i + 1) % p]) * 0.996
    return out * env(n, 0.002, 0.3)


def music(total):
    bpm = 84; bar = 4 * 60 / bpm
    out = np.zeros(int((total + 2) * SR))
    k = 0; t = 0.0
    while t < total:
        ch = CHORDS[k % 4]
        seg = pad([hz(n, o) for n, o in ch], bar + 0.8) * 0.22
        i = int(t * SR); out[i:i + len(seg)] += seg[: len(out) - i]
        bass = pad([hz(ch[0][0], 2)], bar) * 0.25
        out[i:i + len(bass)] += bass[: len(out) - i]
        for beat in (0.5, 2.0, 3.0) if k % 2 else (1.0, 2.5):
            note = MELODY[(k * 3 + int(beat * 2)) % len(MELODY)]
            pl = pluck(hz(note, 5)) * 0.18
            j = int((t + beat * 60 / bpm) * SR); out[j:j + len(pl)] += pl[: len(out) - j]
        t += bar; k += 1
    out = out[: int(total * SR)]
    return out * env(len(out), 1.5, 2.5)


def render(total, events, name, music_gain=1.0):
    mix = music(total) * music_gain
    for at, fx in events:
        s = fx(); i = int(at * SR)
        if i < len(mix): mix[i:i + len(s)] += s[: len(mix) - i]
    mix /= max(1.0, np.abs(mix).max() / 0.89)  # 터지지 않게
    st = np.stack([mix, mix], 1)
    with wave.open(os.path.join(HERE, name), 'wb') as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((st * 32767).astype('<i2').tobytes())
    print(name, f'{total}초', len(events), '효과음')


F = 1 / 30  # 한 프레임(초)

# 트레일러: 장면 5·7·13·7·8·8초 (src/Trailer.tsx)
T = np.cumsum([0, 5, 7, 13, 7, 8, 8])
trailer = [
    (2.2, pen), (3.0, scribble),                                        # 취소선, '파일째 넣으세요.'
    (T[1] - 0.2, whoosh), (T[1] + 10 * F, lambda: pen(0.4)),            # 이름 밑줄
    (T[2] - 0.2, whoosh),
    *[(T[2] + 1.2 + d, lambda: pen(0.3)) for d in (0, 1.6, 3.2, 4.8)],   # 교정 부호 4개
    *[(T[2] + 1.2 + d + 8 * F, lambda: scribble(0.45)) for d in (0, 1.6, 3.2, 4.8)],
    (T[2] + 9, tick),                                                    # 꼬리표
    (T[3] - 0.2, whoosh), (T[3] + 1.8, tick), (T[3] + 3.2, scribble),   # 반 전체, 메모
    (T[4] - 0.2, whoosh), (T[4] + 1, scribble),
    (T[5] - 0.2, whoosh), (T[5] + 14 * F, lambda: pen(0.4)), (T[5] + 2, stamp), (T[5] + 3, chime),
]

# 과정 영상: 장면 7·14·22·20·18·18·16·15·17·12·10초 (src/Process.tsx)
P = np.cumsum([0, 7, 14, 22, 20, 18, 18, 16, 15, 17, 12, 10])
process = [(0.6 + 18 * F, lambda: pen(0.4))]
for i, start in enumerate(P[1:-1], 1):
    process.append((start - 0.2, whoosh))
for start in (P[2], P[3], P[4], P[6], P[7]):                             # 비교 장면: 화살표, 이유
    process += [(start + 1.6, lambda: pen(0.35)), (start + 5, scribble)]
process += [(P[5] + 4 + k * 0.25, tick) for k in range(12)]              # 57건 → 5건
process += [(P[5] + 7.5, stamp)]
process += [(P[8] + 3.6, lambda: pen(0.5)), (P[8] + 7, scribble)]        # AI 첨삭 형광 밑줄
process += [(P[9] + 0.4 + k * 1.6, tick) for k in range(5)]              # 요청 목록
process += [(P[10] + 3, chime)]

if __name__ == '__main__':
    render(48, trailer, 'trailer.wav')
    render(169, process, 'process.wav', music_gain=0.9)
