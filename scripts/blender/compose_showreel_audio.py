"""
建模展示馆 · 合辑短片声音设计（纯 NumPy 程序化配乐 + 音效，48 kHz 立体声）

时间轴与 compose_showreel.py 严格对齐（23.00 s）：
  0.0– 3.0  片头卡      —— 深空氛围 Pad（Dm add9）+ 铃声琶音 + 反向噪声上扫
  3.0– 6.5  01 轨道港    —— 遥测提示音 + 过渡 whoosh
  6.5– 10.0 02 试车台点火 —— 混响点火轰鸣（下扫 sub + 低频噪声 + 爆裂声）+ 二次脉动
 10.0– 13.5 03 采掘基地  —— 工业低频律动脉冲
 13.5– 17.0 04 常驻基地  —— 温暖钟琴（Dm 和弦音）+ 过渡 whoosh
 17.0– 20.5 05 夜航引导  —— 声呐信标 ping（带双回波）+ 张力上扫
 20.5– 23.0 片尾卡      —— 解决和弦 Dsus2 + 铃声琶音 + 尾音淡出

用法（需要 numpy，用 Blender 自带 Python 运行）：
  "C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" \
      scripts/blender/compose_showreel_audio.py [--out .tmp/showcase/showreel/score.wav]
"""
import argparse
import math
import os
import wave

import numpy as np

SR = 48000
TITLE_DUR = 3.0
CLIP_DUR = 4.0
OUTRO_DUR = 3.0
XFADE = 0.5
TOTAL_DUR = TITLE_DUR + 5 * CLIP_DUR - 6 * XFADE + OUTRO_DUR  # 23.00 s
N = int(round(SR * TOTAL_DUR))
T = np.arange(N, dtype=np.float64) / SR

# xfade 起点（与 compose_showreel.py 的 offset 递推一致）
XFADE_OFFSETS = [2.5, 6.0, 9.5, 13.0, 16.5, 20.0]


# ---------------------------------------------------------------- basic helpers
def midi_hz(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def pan_gains(pan):
    """pan ∈ [-1, 1] → 等功率左右增益。"""
    a = (pan + 1.0) * 0.25 * math.pi
    return math.cos(a), math.sin(a)


def add(buf, start, sig, gain=1.0, pan=0.0):
    """把单声道 sig 以 gain / pan 叠加进立体声 buf（L, R 两行）。"""
    i0 = int(round(start * SR))
    if i0 >= N or i0 + len(sig) <= 0:
        return
    s0 = max(0, -i0)
    i0 = max(0, i0)
    ln = min(len(sig) - s0, N - i0)
    if ln <= 0:
        return
    gl, gr = pan_gains(pan)
    seg = sig[s0:s0 + ln] * gain
    buf[0, i0:i0 + ln] += seg * gl
    buf[1, i0:i0 + ln] += seg * gr


def fft_band(x, lo, hi, edge=0.25):
    """FFT 带通（tanh 平滑边沿）。"""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1.0 / SR)
    m = 0.5 * (1.0 + np.tanh((f - lo) / max(lo * edge, 1.0)))
    if hi < SR * 0.5:
        m *= 0.5 * (1.0 + np.tanh((hi - f) / max(hi * edge, 1.0)))
    return np.fft.irfft(X * m, n=len(x))


def env_ar(n, attack, release):
    """升余弦 attack / release 包络。"""
    e = np.ones(n)
    na = min(int(attack * SR), n)
    nr = min(int(release * SR), n)
    if na > 0:
        e[:na] *= 0.5 - 0.5 * np.cos(np.linspace(0, math.pi, na))
    if nr > 0:
        e[-nr:] *= 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, nr))
    return e


def noise(seed, n):
    return np.random.default_rng(seed).standard_normal(n)


# ---------------------------------------------------------------- shared bus tools（配乐 / 单场景短片音轨共用）
def reverb_ir(seed, tau=0.62, length=2.6):
    """合成指数衰减噪声脉冲响应（带限 140–6200 Hz，归一化单位能量）。"""
    ln = int(length * SR)
    tt = np.arange(ln) / SR
    ir = noise(seed, ln) * np.exp(-tt / tau)
    ir = fft_band(ir, 140, 6200)
    ir[:int(0.012 * SR)] *= 0.0
    ir /= np.sqrt(np.sum(ir ** 2))
    return ir


def fft_convolve(x, ir):
    n = 1 << int(math.ceil(math.log2(len(x) + len(ir) - 1)))
    return np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[:len(x)]


def reverb(send_bus, wet_gain=0.30, seed=900):
    """立体声 FFT 卷积混响（左右去相关 IR）。"""
    wet = np.zeros_like(send_bus)
    for ch in range(2):
        wet[ch] = fft_convolve(send_bus[ch], reverb_ir(seed + ch * 13))
    return wet * wet_gain


def tilt_curve(f):
    """主总线倾斜 EQ：低频搁架 -4.5 dB、~1.1 kHz 钟形 +2 dB、高频搁架 +3.5 dB。"""
    low = 10 ** ((-4.5 * 0.5 * (1.0 - np.tanh((f - 72.0) / 26.0))) / 20.0)
    mid = 10 ** ((2.0 * np.exp(-((np.log2(np.maximum(f, 1.0) / 1100.0)) ** 2) / 1.1)) / 20.0)
    high = 10 ** ((3.5 * 0.5 * (1.0 + np.tanh((f - 4200.0) / 1100.0))) / 20.0)
    return low * mid * high


def master_eq(mix):
    """高通 24 Hz + 倾斜 EQ（对任意长度立体声缓冲生效）。"""
    n = mix.shape[1]
    f = np.fft.rfftfreq(n, 1.0 / SR)
    g = tilt_curve(f)
    hp = f < 24.0
    g[hp] *= 0.5 * (1.0 + np.tanh((f[hp] - 24.0) / 6.0))
    out = np.empty_like(mix)
    for ch in range(2):
        out[ch] = np.fft.irfft(np.fft.rfft(mix[ch]) * g, n=n)
    return out


# ---------------------------------------------------------------- instruments
def pad_chord(buf, t0, t1, notes, gain=1.0, attack=1.3, release=1.5):
    """弦垫式 Pad：每个音 2 个微失谐声部 + 少量泛音，立体声展宽。"""
    n = int((t1 - t0) * SR)
    if n <= 0:
        return
    tt = np.arange(n) / SR
    env = env_ar(n, attack, release)
    for k, (freq, ng) in enumerate(notes):
        for det, pan in ((-0.0022, -0.35), (0.0022, 0.35)):
            f = freq * (1.0 + det)
            vib = 1.0 + 0.0016 * np.sin(2 * math.pi * (0.11 + 0.03 * k) * tt + k)
            ph = 2 * math.pi * f * np.cumsum(vib) / SR
            sig = np.zeros(n)
            for h in range(1, 9):
                if f * h > 2600:
                    break
                sig += np.sin(h * ph + 0.13 * h) / (h ** 1.9)
            add(buf, t0, sig * env, gain * ng * 0.5, pan)


def bell(buf, t0, freq, amp=0.12, pan=0.0, decay=1.6, attack=0.008, bright=1.0):
    """钟琴 / 铃声：非谐泛音 + 指数衰减。"""
    ln = int(min(decay * 5.5, 4.5) * SR)
    tt = np.arange(ln) / SR
    env = np.exp(-tt / decay)
    na = min(int(attack * SR), ln)
    if na > 0:
        env[:na] *= np.linspace(0, 1, na) ** 2
    sig = np.zeros(ln)
    partials = ((1.0, 1.0), (2.01, 0.42 * bright), (3.03, 0.20 * bright),
                (4.12, 0.11 * bright), (5.40, 0.05 * bright))
    for ratio, g in partials:
        if freq * ratio > 12000:
            continue
        sig += g * np.sin(2 * math.pi * freq * ratio * tt) * np.exp(-tt * (ratio - 1.0) * 0.55)
    add(buf, t0, sig * env, amp, pan)


def whoosh(buf, t_mid, amp=0.22, width=0.42, seed=1):
    """转场 whoosh：低频段先起、高频段后起 + 尾部 sub 下扫。"""
    half = int(1.05 * SR)
    t0 = t_mid - half / SR * 0.55
    tt = np.arange(half) / SR
    center = half / SR * 0.55
    env_lo = np.exp(-((tt - (center - 0.10)) / (width * 0.8)) ** 2)
    env_hi = np.exp(-((tt - (center + 0.08)) / (width * 0.9)) ** 2)
    nz_l = fft_band(noise(seed, half), 180, 700)
    nz_h = fft_band(noise(seed + 1, half), 900, 4200)
    nz_l /= max(1e-9, np.abs(nz_l).max())
    nz_h /= max(1e-9, np.abs(nz_h).max())
    sig = nz_l * env_lo * 0.85 + nz_h * env_hi * 0.55
    add(buf, t0, sig, amp * 0.5, -0.15)
    sig2 = np.roll(sig, int(0.012 * SR)) * 0.95
    add(buf, t0, sig2, amp * 0.42, 0.25)
    # sub 下扫
    ns = half
    ts = np.arange(ns) / SR
    f = 52.0 + 55.0 * np.exp(-ts / 0.16)
    ph = 2 * math.pi * np.cumsum(f) / SR
    sub = np.sin(ph) * np.exp(-((ts - center) / 0.26) ** 2)
    add(buf, t0, sub, amp * 1.15, 0.0)


def boom(buf, t0, amp=0.55, f_start=88.0, f_end=31.0, tau=0.42, decay=0.75, rumble=0.30, seed=42):
    """点火 / 撞击轰鸣：指数下扫 sub + 低频噪声 + 爆裂噪声。"""
    ln = int(3.2 * SR)
    tt = np.arange(ln) / SR
    f = f_end + (f_start - f_end) * np.exp(-tt / tau)
    ph = 2 * math.pi * np.cumsum(f) / SR
    na = int(0.055 * SR)
    env = np.exp(-tt / decay)
    env[:na] *= np.linspace(0, 1, na) ** 1.5
    sub = np.sin(ph) * env * (1.0 + 0.25 * np.sin(2 * math.pi * 3.1 * tt))
    add(buf, t0, sub, amp, 0.0)
    # 中频冲击
    mid = fft_band(noise(seed, ln), 90, 420) * env * 0.55
    mid /= max(1e-9, np.abs(mid).max())
    add(buf, t0, mid, amp * 0.45, -0.2)
    add(buf, t0 + 0.008, np.roll(mid, int(0.011 * SR)), amp * 0.40, 0.2)
    # 低频持续轰鸣
    nr = int(2.6 * SR)
    tr = np.arange(nr) / SR
    rm = fft_band(noise(seed + 5, nr), 46, 190)
    rm /= max(1e-9, np.abs(rm).max())
    renv = np.exp(-tr / 1.15)
    na2 = int(0.16 * SR)
    renv[:na2] *= np.linspace(0, 1, na2) ** 1.4
    trem = 1.0 + 0.35 * np.sin(2 * math.pi * 11.0 * tr + 0.4)
    add(buf, t0, rm * renv * trem, amp * rumble, 0.0)
    # 爆裂声
    nc = int(0.7 * SR)
    cr = fft_band(noise(seed + 9, nc), 1400, 6500)
    cr /= max(1e-9, np.abs(cr).max())
    cenv = np.exp(-np.arange(nc) / SR / 0.13)
    add(buf, t0 + 0.01, cr * cenv * (0.6 + 0.4 * noise(seed + 3, nc)), amp * 0.11, 0.1)


def blip(buf, t0, f=988.0, amp=0.05, decay=0.10, pan=0.0):
    ln = int(0.5 * SR)
    tt = np.arange(ln) / SR
    sig = (np.sin(2 * math.pi * f * tt) + 0.35 * np.sin(2 * math.pi * f * 1.5 * tt)) * np.exp(-tt / decay)
    na = int(0.004 * SR)
    sig[:na] *= np.linspace(0, 1, na)
    add(buf, t0, sig, amp, pan)


def pulse(buf, t0, f=58.0, amp=0.11, decay=0.22, pan=0.0, seed=0):
    ln = int(0.7 * SR)
    tt = np.arange(ln) / SR
    env = np.exp(-tt / decay)
    na = int(0.008 * SR)
    env[:na] *= np.linspace(0, 1, na)
    sub = np.sin(2 * math.pi * f * tt) * env
    puff = fft_band(noise(seed, ln), 70, 280) * env
    puff /= max(1e-9, np.abs(puff).max())
    add(buf, t0, sub + 0.5 * puff, amp, pan)


def sonar(buf, t0, f=1174.66, amp=0.16):
    """声呐 ping：基频 + 微弱八度 + 双回波。"""
    for k, (dt, g, dec) in enumerate(((0.0, 1.0, 0.55), (0.30, 0.34, 0.42), (0.60, 0.14, 0.34))):
        ln = int(2.2 * SR)
        tt = np.arange(ln) / SR
        sig = (np.sin(2 * math.pi * f * tt) + 0.22 * np.sin(2 * math.pi * f * 2.0 * tt)
               + 0.08 * np.sin(2 * math.pi * f * 3.01 * tt)) * np.exp(-tt / dec)
        na = int(0.006 * SR)
        sig[:na] *= np.linspace(0, 1, na)
        add(buf, t0 + dt, sig, amp * g, (-0.3, 0.3, 0.05)[k])


# ---------------------------------------------------------------- composition
def build():
    pad = np.zeros((2, N))
    lead = np.zeros((2, N))
    sfx = np.zeros((2, N))

    # ---- 和弦进行（D 小调太空感）：Dm(add9) → B♭maj7(add9) → F(add9) → C(add9) → Dm → Dsus2
    #     每个和弦窗口彼此重叠 1.4 s，由 pad_chord 的 attack/release 完成交叉淡化
    prog = [
        # (t0, t1, [(midi, gain)...])
        (-0.2, 4.7, [(38, 0.085), (45, 0.065), (50, 0.060), (53, 0.048), (57, 0.040), (64, 0.034), (69, 0.028)]),   # Dm add9
        (3.3, 8.7, [(34, 0.090), (41, 0.065), (46, 0.060), (50, 0.048), (53, 0.040), (57, 0.034), (60, 0.030)]),   # Bbmaj7 add9
        (7.3, 12.7, [(41, 0.085), (48, 0.065), (53, 0.058), (57, 0.046), (60, 0.038), (67, 0.030), (72, 0.026)]),  # F add9
        (11.3, 16.7, [(36, 0.088), (43, 0.065), (48, 0.058), (52, 0.046), (55, 0.040), (62, 0.032), (67, 0.026)]), # C add9
        (15.3, 20.7, [(38, 0.088), (45, 0.066), (50, 0.058), (57, 0.046), (62, 0.036), (65, 0.030), (69, 0.026)]), # Dm
        (19.3, 23.4, [(38, 0.095), (45, 0.072), (50, 0.062), (52, 0.045), (57, 0.048), (62, 0.040), (69, 0.032), (74, 0.024)]),  # Dsus2（解决）
    ]
    for t0, t1, notes in prog:
        pad_chord(pad, t0, t1, [(midi_hz(m), g) for m, g in notes],
                  gain=1.0, attack=1.4, release=1.6)

    # ---- D 踏板 sub（36.7 Hz + 73.4 Hz），慢呼吸
    swell = 0.72 + 0.28 * np.sin(2 * math.pi * 0.09 * T - 0.6)
    swell *= env_ar(N, 1.4, 1.8)
    drone = (np.sin(2 * math.pi * 36.71 * T) * 0.060 + np.sin(2 * math.pi * 73.42 * T + 0.4) * 0.045
             + np.sin(2 * math.pi * 110.0 * T + 1.1) * 0.024
             + np.sin(2 * math.pi * 146.83 * T + 2.0) * 0.014) * swell
    pad[0] += drone
    pad[1] += drone

    # ---- 空气感：高频带限噪声薄层（左右去相关），给低沉的太空氛围一点“空气”
    for ch, seed in ((0, 1301), (1, 1319)):
        air = fft_band(noise(seed, N), 2600, 9500)
        air /= max(1e-9, np.abs(air).max())
        air_env = env_ar(N, 1.5, 1.8) * (0.55 + 0.45 * np.sin(2 * math.pi * 0.07 * T + ch * 1.3))
        pad[ch] += air * air_env * 0.030

    # ---- 片头：铃声琶音（D5 → F5 → A5 → D6）+ 反向噪声上扫
    for i, (m, dt) in enumerate(((74, 0.42), (77, 0.74), (81, 1.06), (86, 1.40), (81, 1.85))):
        bell(lead, dt, midi_hz(m), amp=0.105 if i < 4 else 0.06, pan=(-0.4 + 0.2 * i), decay=1.9, bright=0.9)
    ns = int(2.9 * SR)
    ts = np.arange(ns) / SR
    sw = fft_band(noise(101, ns), 500, 5000)
    sw /= max(1e-9, np.abs(sw).max())
    sw_env = (ts / 2.9) ** 2.6
    sw_env *= 0.5 + 0.5 * np.cos(np.linspace(0, math.pi, ns))
    add(lead, 0.0, sw * sw_env, 0.075, -0.1)
    add(lead, 0.0, np.roll(sw * sw_env, 331) * 0.85, 0.065, 0.25)

    # ---- 转场 whoosh（6 处）
    for i, off in enumerate(XFADE_OFFSETS):
        whoosh(sfx, off + XFADE * 0.5, amp=0.20 if i not in (1, 5) else 0.25, seed=200 + i * 7)

    # ---- 01 轨道港对接（3.0–6.0 全显）：遥测提示音
    for i, (dt, f, pan) in enumerate(((3.35, 988.0, -0.35), (4.35, 988.0, 0.35), (4.62, 1318.5, 0.35),
                                      (5.25, 1174.7, -0.2))):
        blip(sfx, dt, f=f, amp=0.045, decay=0.09, pan=pan)
    # 低沉的对接伺服气动
    nq = int(2.4 * SR)
    aq = fft_band(noise(301, nq), 300, 1400)
    aq /= max(1e-9, np.abs(aq).max())
    tenv = np.sin(np.linspace(0, math.pi, nq)) ** 1.6 * (0.6 + 0.4 * np.sin(2 * math.pi * 4.2 * np.arange(nq) / SR))
    add(sfx, 3.3, aq * tenv, 0.035, 0.0)

    # ---- 02 月面试车台点火（6.5–9.5 全显）：主轰鸣 + 二次脉动
    boom(sfx, 6.55, amp=0.62, f_start=92.0, f_end=30.0, tau=0.36, decay=0.80, rumble=0.34, seed=42)
    boom(sfx, 8.15, amp=0.26, f_start=70.0, f_end=34.0, tau=0.25, decay=0.45, rumble=0.14, seed=47)

    # ---- 03 月面采掘基地（10.0–13.0 全显）：工业低频律动
    bp = 10.15
    k = 0
    while bp < 12.95:
        pulse(sfx, bp, f=58.0 if k % 2 == 0 else 52.0, amp=0.10 if k % 2 == 0 else 0.075,
              decay=0.20, pan=(-0.12 if k % 2 == 0 else 0.12), seed=500 + k)
        bp += 0.60
        k += 1

    # ---- 04 月面常驻基地（13.5–16.5 全显）：温暖钟琴
    for dt, m, pan, amp in ((13.90, 74, -0.3, 0.085), (14.55, 69, 0.25, 0.060), (15.10, 77, 0.1, 0.075),
                            (15.75, 72, -0.2, 0.058), (16.30, 74, 0.3, 0.050)):
        bell(lead, dt, midi_hz(m), amp=amp, pan=pan, decay=2.2, bright=0.75)

    # ---- 05 起降场夜航引导（17.0–20.0 全显）：声呐 ping × 3 + 张力上扫
    for dt in (17.15, 18.15, 19.15):
        sonar(sfx, dt, amp=0.15)
    nr = int(3.4 * SR)
    tr = np.arange(nr) / SR
    riser = fft_band(noise(707, nr), 700, 5200)
    riser /= max(1e-9, np.abs(riser).max())
    renv = (tr / 3.4) ** 2.2 * (0.55 + 0.45 * np.sin(2 * math.pi * (3.0 + 5.0 * tr / 3.4) * tr))
    add(sfx, 17.0, riser * renv, 0.085, -0.15)
    add(sfx, 17.0, np.roll(riser * renv, 277), 0.075, 0.25)
    # 上升音高扫（220 → 440 Hz，微弱）
    fs = 220.0 * 2.0 ** (tr / 3.4)
    phs = 2 * math.pi * np.cumsum(fs) / SR
    rise = (np.sin(phs) + 0.5 * np.sin(2 * phs)) * (tr / 3.4) ** 2.0
    add(sfx, 17.0, rise, 0.040, 0.0)

    # ---- 片尾（20.5–23.0）：解决和弦重音 + 铃声琶音
    boom(sfx, 20.28, amp=0.30, f_start=64.0, f_end=36.7, tau=0.30, decay=0.70, rumble=0.16, seed=77)
    for i, (m, dt) in enumerate(((74, 20.45), (81, 20.78), (86, 21.12), (81, 21.55), (74, 22.05))):
        bell(lead, dt, midi_hz(m), amp=0.10 if i < 3 else 0.065, pan=(-0.35 + 0.18 * i), decay=2.0, bright=0.9)

    # ---------------------------------------------------------------- bus + reverb
    dry = pad * 1.0 + lead * 1.0 + sfx * 1.0
    wet_send = pad * 0.55 + lead * 1.15 + sfx * 0.75
    mix = dry + reverb(wet_send, wet_gain=0.30, seed=900)

    # 高通 24 Hz 去直流 / 超低频堆积；主总线倾斜 EQ
    mix = master_eq(mix)

    # 柔和饱和 + 首尾淡入淡出
    mix = np.tanh(mix * 1.15) / 1.15
    fade_in = 0.45
    fade_out = 0.85
    n_in = int(fade_in * SR)
    n_out = int(fade_out * SR)
    mix[:, :n_in] *= (0.5 - 0.5 * np.cos(np.linspace(0, math.pi, n_in))) ** 1.3
    mix[:, -n_out:] *= (0.5 + 0.5 * np.cos(np.linspace(0, math.pi, n_out))) ** 1.2

    peak = np.abs(mix).max()
    target_peak = 0.891  # -1.0 dBFS
    mix *= target_peak / peak
    return mix


def write_wav(path, mix):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    pcm = np.clip(mix.T * 32767.0, -32768, 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=os.path.join('.tmp', 'showcase', 'showreel', 'score.wav'))
    args = ap.parse_args()
    mix = build()
    write_wav(args.out, mix)
    rms = float(np.sqrt(np.mean(mix ** 2)))
    peak = float(np.abs(mix).max())
    size = os.path.getsize(args.out)
    print('[score] wrote %s  %.2f s  %d Hz stereo 16-bit  %.2f MB  peak %.3f  RMS %.1f dBFS'
          % (args.out, N / SR, SR, size / (1024 * 1024), peak, 20 * math.log10(max(rms, 1e-9))))
    # 分段 RMS，便于核对响度曲线
    marks = [('title', 0.0, 3.0), ('01 dock', 3.0, 6.5), ('02 engine', 6.5, 10.0), ('03 mining', 10.0, 13.5),
             ('04 habitat', 13.5, 17.0), ('05 beacon', 17.0, 20.5), ('outro', 20.5, 23.0)]
    for name, a, b in marks:
        seg = mix[:, int(a * SR):int(b * SR)]
        r = float(np.sqrt(np.mean(seg ** 2)))
        print('  [%s] %.1f–%.1f s  RMS %.1f dBFS  peak %.2f' % (name, a, b, 20 * math.log10(max(r, 1e-9)), np.abs(seg).max()))


if __name__ == '__main__':
    main()