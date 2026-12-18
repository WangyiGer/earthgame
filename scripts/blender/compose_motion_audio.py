"""
建模展示馆 · 5 条 4 s 单场景动效短片的专属音轨（纯 NumPy 程序化合成 + FFmpeg 混流）

与合辑短片（compose_showreel_audio.py）共用同一套合成器与母带链（D 小调太空和声、混响、倾斜 EQ），
但每条短片只截取属于自己场景的 4.00 s 声音动机，自带淡入 / 淡出，可独立播放：

  01 docking-collar   B♭maj7(add9) 弦垫 + 遥测提示音 + 对接气动气流
  02 engine-nozzle    F(add9) 弦垫 + 点火轰鸣（0.22 s 主爆 / 1.85 s 二次脉动）+ 持续咆哮
  03 he3-cryo-tank    C(add9) 弦垫 + 工业低频律动（0.6 s 一拍，58 / 52 Hz 交替）+ 低温排放嘶声
  04 habitat-module   Dm 弦垫 + 温暖钟琴旋律（D5–A4–F5–C5–D5）
  05 nav-beacon       Dm 弦垫 + 声呐 ping × 3（带双回波）+ 张力 riser

用法（需要 numpy，推荐 Blender 自带 Python）：
  "C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" \
      scripts/blender/compose_motion_audio.py [--mux] [--only id1,id2]
  --mux  合成 WAV 后用 FFmpeg 以 `-c:v copy` 把音轨混入 docs/showcase/motion/<id>.mp4（可重复执行）
"""
import argparse
import math
import os
import subprocess
import sys
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import compose_showreel_audio as A  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
MOTION = os.path.join(ROOT, 'docs', 'showcase', 'motion')
WORK = os.path.join(ROOT, '.tmp', 'showcase', 'motion-audio')

SR = A.SR
DUR = 4.0
A.N = int(round(SR * DUR))  # 让 A.add 写入 4.00 s 缓冲
N = A.N
T = np.arange(N, dtype=np.float64) / SR

SCENE_IDS = ['docking-collar', 'engine-nozzle', 'he3-cryo-tank', 'habitat-module', 'nav-beacon']


def midi(m):
    return A.midi_hz(m)


def sub_bed(buf, root_hz, gain=0.05, octave=2.0, extra=0.3):
    swell = 0.78 + 0.22 * np.sin(2 * math.pi * 0.18 * T - 0.5)
    d = (np.sin(2 * math.pi * root_hz * T) * gain
         + np.sin(2 * math.pi * root_hz * octave * T + 0.4) * gain * 0.62
         + np.sin(2 * math.pi * root_hz * 3.0 * T + 1.1) * gain * extra)
    d *= swell
    buf[0] += d
    buf[1] += d


# ---------------------------------------------------------------- 各场景 4 s 音轨
def scene_dock():
    pad, lead, sfx = np.zeros((2, N)), np.zeros((2, N)), np.zeros((2, N))
    chord = [(46, 0.060), (53, 0.048), (58, 0.042), (62, 0.036), (69, 0.028), (72, 0.022)]  # B♭maj7 add9
    A.pad_chord(pad, -0.1, 4.2, [(midi(m), g) for m, g in chord], gain=1.0, attack=0.55, release=0.9)
    sub_bed(pad, 58.27, gain=0.042)
    for dt, f, pan in ((0.35, 988.0, -0.35), (1.35, 988.0, 0.35), (1.62, 1318.5, 0.35), (2.25, 1174.7, -0.2)):
        A.blip(sfx, dt, f=f, amp=0.050, decay=0.09, pan=pan)
    # 对接伺服气动
    nq = int(2.6 * SR)
    aq = A.fft_band(A.noise(301, nq), 300, 1400)
    aq /= max(1e-9, np.abs(aq).max())
    q = np.arange(nq) / SR
    tenv = np.sin(np.linspace(0, math.pi, nq)) ** 1.3 * (0.6 + 0.4 * np.sin(2 * math.pi * 4.2 * q))
    A.add(sfx, 0.25, aq * tenv, 0.040, 0.0)
    # 铃音点缀（A4 / D5）
    A.bell(lead, 2.55, midi(74), amp=0.070, pan=0.2, decay=1.4, bright=0.8)
    return pad, lead, sfx


def scene_engine():
    pad, lead, sfx = np.zeros((2, N)), np.zeros((2, N)), np.zeros((2, N))
    chord = [(41, 0.050), (48, 0.044), (53, 0.040), (57, 0.032), (60, 0.026), (67, 0.022)]  # F add9
    A.pad_chord(pad, -0.1, 4.2, [(midi(m), g) for m, g in chord], gain=0.9, attack=0.6, release=0.9)
    sub_bed(pad, 43.65, gain=0.030)
    # 主点火 + 二次脉动
    A.boom(sfx, 0.22, amp=0.62, f_start=92.0, f_end=30.0, tau=0.36, decay=0.80, rumble=0.34, seed=42)
    A.boom(sfx, 1.85, amp=0.28, f_start=70.0, f_end=34.0, tau=0.25, decay=0.50, rumble=0.16, seed=47)
    # 持续咆哮（0.25 → 3.5 s，11 Hz 颤动 + 缓慢衰减）
    nr = int(3.6 * SR)
    tr = np.arange(nr) / SR
    roar = A.fft_band(A.noise(488, nr), 55, 650)
    roar /= max(1e-9, np.abs(roar).max())
    renv = np.minimum(1.0, tr / 0.22) * np.exp(-tr / 2.6) * (0.72 + 0.28 * np.sin(2 * math.pi * 11.0 * tr + 0.4))
    A.add(sfx, 0.12, roar * renv, 0.20, 0.0)
    A.add(sfx, 0.12, np.roll(roar, 523) * renv, 0.16, 0.35)
    # 稀疏爆裂
    for i, dt in enumerate((0.9, 1.55, 2.4, 3.0)):
        nc = int(0.35 * SR)
        cr = A.fft_band(A.noise(510 + i, nc), 1500, 6500)
        cr /= max(1e-9, np.abs(cr).max())
        cenv = np.exp(-np.arange(nc) / SR / 0.07)
        A.add(sfx, dt, cr * cenv, 0.050, -0.3 + 0.2 * i)
    return pad, lead, sfx


def scene_mining():
    pad, lead, sfx = np.zeros((2, N)), np.zeros((2, N)), np.zeros((2, N))
    chord = [(36, 0.062), (43, 0.050), (48, 0.044), (52, 0.036), (55, 0.030), (62, 0.024)]  # C add9
    A.pad_chord(pad, -0.1, 4.2, [(midi(m), g) for m, g in chord], gain=1.0, attack=0.6, release=0.9)
    sub_bed(pad, 65.41, gain=0.036)
    k = 0
    bp = 0.12
    while bp < 3.75:
        A.pulse(sfx, bp, f=58.0 if k % 2 == 0 else 52.0, amp=0.115 if k % 2 == 0 else 0.085,
                decay=0.20, pan=(-0.14 if k % 2 == 0 else 0.14), seed=500 + k)
        bp += 0.60
        k += 1
    # 低温排放嘶声（2.0–3.3 s 鼓起）
    nh = int(3.2 * SR)
    hs = A.fft_band(A.noise(611, nh), 1800, 7200)
    hs /= max(1e-9, np.abs(hs).max())
    t = np.arange(nh) / SR
    henv = np.exp(-((t - 1.55) / 0.62) ** 2) * (0.7 + 0.3 * np.sin(2 * math.pi * 2.3 * t))
    A.add(sfx, 0.15, hs * henv, 0.050, -0.2)
    A.add(sfx, 0.15, np.roll(hs, 389) * henv, 0.045, 0.25)
    # 轻钟琴（G5）
    A.bell(lead, 0.95, midi(79), amp=0.060, pan=0.25, decay=1.6, bright=0.7)
    A.bell(lead, 2.35, midi(74), amp=0.055, pan=-0.25, decay=1.6, bright=0.7)
    return pad, lead, sfx


def scene_habitat():
    pad, lead, sfx = np.zeros((2, N)), np.zeros((2, N)), np.zeros((2, N))
    chord = [(38, 0.060), (45, 0.050), (50, 0.044), (57, 0.036), (62, 0.030), (65, 0.024)]  # Dm
    A.pad_chord(pad, -0.1, 4.2, [(midi(m), g) for m, g in chord], gain=1.0, attack=0.55, release=0.9)
    sub_bed(pad, 36.71, gain=0.040)
    seq = ((0.38, 74, -0.30, 0.090), (1.05, 69, 0.25, 0.066), (1.60, 77, 0.10, 0.080),
           (2.25, 72, -0.20, 0.062), (2.80, 74, 0.30, 0.056))
    for dt, m, pan, amp in seq:
        A.bell(lead, dt, midi(m), amp=amp, pan=pan, decay=1.9, bright=0.78)
    # 舷窗暖光微呼吸：极轻的高频正弦叠加
    br = np.sin(2 * math.pi * 587.33 * T) * (0.5 + 0.5 * np.sin(2 * math.pi * 0.55 * T)) * A.env_ar(N, 0.8, 0.9)
    A.add(pad, 0.0, br, 0.012, 0.3)
    return pad, lead, sfx


def scene_beacon():
    pad, lead, sfx = np.zeros((2, N)), np.zeros((2, N)), np.zeros((2, N))
    chord = [(38, 0.060), (45, 0.050), (50, 0.044), (57, 0.036), (62, 0.030), (65, 0.024)]  # Dm
    A.pad_chord(pad, -0.1, 4.2, [(midi(m), g) for m, g in chord], gain=1.0, attack=0.6, release=0.9)
    sub_bed(pad, 36.71, gain=0.038)
    for dt in (0.20, 1.20, 2.20):
        A.sonar(sfx, dt, amp=0.155)
    # 张力 riser（1.0 → 4.0 s，噪声 + 220→440 Hz 上扫）
    nr = int(3.1 * SR)
    tr = np.arange(nr) / SR
    riser = A.fft_band(A.noise(707, nr), 700, 5200)
    riser /= max(1e-9, np.abs(riser).max())
    renv = (tr / 3.1) ** 2.0 * (0.55 + 0.45 * np.sin(2 * math.pi * (3.0 + 3.0 * tr / 3.1) * tr))
    A.add(sfx, 0.95, riser * renv, 0.085, -0.15)
    A.add(sfx, 0.95, np.roll(riser * renv, 277), 0.075, 0.25)
    fs = 220.0 * 2.0 ** (tr / 3.1)
    phs = 2 * math.pi * np.cumsum(fs) / SR
    rise = (np.sin(phs) + 0.5 * np.sin(2 * phs)) * (tr / 3.1) ** 1.8
    A.add(sfx, 0.95, rise, 0.036, 0.0)
    A.bell(lead, 3.05, midi(86), amp=0.050, pan=-0.2, decay=1.4, bright=0.9)
    return pad, lead, sfx


BUILDERS = {
    'docking-collar': scene_dock,
    'engine-nozzle': scene_engine,
    'he3-cryo-tank': scene_mining,
    'habitat-module': scene_habitat,
    'nav-beacon': scene_beacon,
}


def finish(pad, lead, sfx, seed=900):
    # 空气感薄层（2.8–9.5 kHz 带限噪声，左右去相关），避免弦垫 + 铃音偏闷
    air = np.zeros((2, N))
    for ch, sd in ((0, 1401), (1, 1423)):
        a = A.fft_band(A.noise(sd, N), 2800, 9500)
        a /= max(1e-9, np.abs(a).max())
        air[ch] = a * A.env_ar(N, 0.55, 0.8) * 0.014
    dry = pad + lead + sfx + air
    wet_send = pad * 0.55 + lead * 1.15 + sfx * 0.75
    mix = dry + A.reverb(wet_send, wet_gain=0.26, seed=seed)
    mix = A.master_eq(mix)
    mix = np.tanh(mix * 1.15) / 1.15
    n_in = int(0.28 * SR)
    n_out = int(0.75 * SR)
    mix[:, :n_in] *= (0.5 - 0.5 * np.cos(np.linspace(0, math.pi, n_in))) ** 1.2
    mix[:, -n_out:] *= (0.5 + 0.5 * np.cos(np.linspace(0, math.pi, n_out))) ** 1.15
    peak = float(np.abs(mix).max())
    mix *= 0.891 / max(peak, 1e-9)
    # 统一响度：全部拉到 -16.0 dBFS RMS；峰值超过 -1 dBFS 的（如点火轰鸣）用 tanh 软限幅收住
    rms0 = float(np.sqrt(np.mean(mix ** 2)))
    mix *= 10 ** (-16.0 / 20.0) / max(rms0, 1e-9)
    if float(np.abs(mix).max()) > 0.891:
        mix = np.tanh(mix / 0.891) * 0.891
    return mix


def write_wav(path, mix):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    pcm = np.clip(mix.T * 32767.0, -32768, 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def ffmpeg_exe():
    """定位 ffmpeg：当前解释器可 import imageio_ffmpeg → 系统常见路径 → PATH。"""
    import glob
    import shutil
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        pass
    pats = [
        os.path.expandvars(r'%LOCALAPPDATA%\DoubaoWork\User Data\sandbox_runtime\bases\*\python\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg*.exe'),
        os.path.expandvars(r'%LOCALAPPDATA%\Programs\Python\Python*\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg*.exe'),
        os.path.expandvars(r'%APPDATA%\Python\Python*\site-packages\imageio_ffmpeg\binaries\ffmpeg*.exe'),
    ]
    for p in pats:
        hits = sorted(glob.glob(p))
        if hits:
            return hits[-1]
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    raise SystemExit('ffmpeg not found; run with a Python that has imageio_ffmpeg or install ffmpeg on PATH')


def mux(sid, wav_path):
    """把 WAV 音轨以 AAC 192k 混入 docs/showcase/motion/<id>.mp4（视频流直接 copy，不动画面）。"""
    src = os.path.join(MOTION, sid + '.mp4')
    tmp = os.path.join(WORK, sid + '_mux.mp4')
    args = [ffmpeg_exe(), '-y', '-hide_banner', '-loglevel', 'error', '-i', src, '-i', wav_path,
            '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k',
            '-ar', '48000', '-ac', '2', '-shortest', '-movflags', '+faststart', tmp]
    r = subprocess.run(args, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0 or not os.path.exists(tmp):
        print(r.stderr[-800:])
        raise SystemExit('ffmpeg mux failed for ' + sid)
    os.replace(tmp, src)
    return os.path.getsize(src)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--mux', action='store_true', help='把 WAV 混入 docs/showcase/motion/<id>.mp4')
    ap.add_argument('--only', default='', help='逗号分隔的场景 id，仅处理这些')
    args = ap.parse_args()
    only = [s.strip() for s in args.only.split(',') if s.strip()] or SCENE_IDS
    os.makedirs(WORK, exist_ok=True)
    for i, sid in enumerate(only):
        pad, lead, sfx = BUILDERS[sid]()
        mix = finish(pad, lead, sfx, seed=900 + i * 37)
        wav = os.path.join(WORK, sid + '.wav')
        write_wav(wav, mix)
        rms = float(np.sqrt(np.mean(mix ** 2)))
        print('[motion-audio] %-15s %s  %.2f s  peak %.3f  RMS %.1f dBFS  %.2f MB'
              % (sid, os.path.relpath(wav, ROOT), N / SR, np.abs(mix).max(), 20 * math.log10(max(rms, 1e-9)),
                 os.path.getsize(wav) / (1024 * 1024)))
        if args.mux:
            sz = mux(sid, wav)
            print('[motion-audio]   muxed -> docs/showcase/motion/%s.mp4  %d B (%.2f MB)' % (sid, sz, sz / (1024 * 1024)))


if __name__ == '__main__':
    main()