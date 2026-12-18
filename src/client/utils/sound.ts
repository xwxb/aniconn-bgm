const SOUND_STORAGE_KEY = 'bgm_conn_sound_enabled_v1';

let audioCtx: AudioContext | null = null;

export function readSoundEnabled(): boolean {
  try {
    const saved = localStorage.getItem(SOUND_STORAGE_KEY);
    return saved === null ? true : saved === '1';
  } catch {
    return true;
  }
}

export function persistSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // ignore
  }
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!readSoundEnabled()) return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    audioCtx = new Ctor();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

// ±1.8% 细微随机音调扰动，避免高频重复点击显得机械刺耳
function jitter(freq: number, amount = 0.018): number {
  return freq * (1 + (Math.random() * 2 - 1) * amount);
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType = 'triangle',
  peakGain = 0.09,
  endFreq?: number,
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.012, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

// 极短高频机械键帽瞬态敲击，赋予点击实体物理触感
function playClickTransient(ctx: AudioContext, startOffset = 0, gainScale = 1): void {
  playTone(ctx, jitter(1850, 0.06), startOffset, 0.018, 'triangle', 0.045 * gainScale, 680);
}

function vibrate(pattern: number | number[]): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore
  }
}

// 选中第 1~4 张时音高递进（C5 → D5 → E5 → G5），第 4 张叠加高八度准备和弦
const SELECT_NOTES = [523.25, 587.33, 659.25, 783.99];
// 每解开第 1~4 组时整体音阶上扬，越接近通关越兴奋
const COMBO_PITCH_SCALE = [1, 1.06, 1.122, 1.26];

export const gameSfx = {
  select(newCount: number): void {
    const ctx = getAudioContext();
    const idx = Math.max(0, Math.min(SELECT_NOTES.length - 1, newCount - 1));
    vibrate(10);
    if (!ctx) return;
    playClickTransient(ctx, 0, 1);
    const base = jitter(SELECT_NOTES[idx]);
    playTone(ctx, base, 0, 0.105, 'triangle', 0.088, base * 1.04);
    if (newCount === 4) {
      playTone(ctx, 1046.5, 0.045, 0.16, 'sine', 0.068);
    }
  },

  deselect(): void {
    const ctx = getAudioContext();
    if (!ctx) return;
    playClickTransient(ctx, 0, 0.65);
    playTone(ctx, jitter(430), 0, 0.08, 'sine', 0.055, 315);
  },

  rejectMax(): void {
    vibrate([22, 30, 22]);
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 195, 0, 0.075, 'sawtooth', 0.055, 160);
    playTone(ctx, 155, 0.075, 0.095, 'sawtooth', 0.055, 125);
  },

  shuffle(): void {
    vibrate(12);
    const ctx = getAudioContext();
    if (!ctx) return;
    playClickTransient(ctx, 0, 0.8);
    playClickTransient(ctx, 0.045, 0.7);
    playTone(ctx, jitter(360), 0, 0.055, 'triangle', 0.045, 490);
    playTone(ctx, jitter(470), 0.05, 0.06, 'triangle', 0.045, 640);
  },

  hint(): void {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 659.25, 0, 0.11, 'sine', 0.07);
    playTone(ctx, 987.77, 0.075, 0.18, 'sine', 0.07);
  },

  solveGroup(solvedCount = 1): void {
    vibrate([15, 35, 25]);
    const ctx = getAudioContext();
    if (!ctx) return;
    const scale = COMBO_PITCH_SCALE[Math.max(0, Math.min(COMBO_PITCH_SCALE.length - 1, solvedCount - 1))];
    // 命中瞬间的清脆闪击音
    playClickTransient(ctx, 0, 1.2);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone(ctx, f * scale, 0.05 + i * 0.062, 0.19, 'triangle', 0.085);
    });
  },

  // 横幅砸定瞬间的低频落地震感音
  thump(): void {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 118, 0, 0.13, 'sine', 0.12, 46);
    playClickTransient(ctx, 0, 0.7);
  },

  win(): void {
    vibrate([20, 40, 20, 40, 45]);
    const ctx = getAudioContext();
    if (!ctx) return;
    playClickTransient(ctx, 0, 1.3);
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    chord.forEach((f, i) => {
      playTone(ctx, f, 0.04 + i * 0.068, 0.34, 'triangle', 0.082);
    });
  },

  oneAway(): void {
    vibrate([25, 35, 25]);
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 415.3, 0, 0.11, 'triangle', 0.075);
    playTone(ctx, 392.0, 0.11, 0.18, 'triangle', 0.075, 349.23);
  },

  miss(): void {
    vibrate([35, 40, 45]);
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 240, 0, 0.13, 'sawtooth', 0.055, 180);
    playTone(ctx, 175, 0.1, 0.19, 'sawtooth', 0.05, 125);
  },
};
