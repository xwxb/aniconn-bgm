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
  gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.014, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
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

// 选中第 1~4 张时音高递进（C5 → D5 → E5 → G5），凑齐 4 张天然有和弦满足感
const SELECT_NOTES = [523.25, 587.33, 659.25, 783.99];

export const gameSfx = {
  select(newCount: number): void {
    const ctx = getAudioContext();
    const idx = Math.max(0, Math.min(SELECT_NOTES.length - 1, newCount - 1));
    vibrate(10);
    if (!ctx) return;
    const base = SELECT_NOTES[idx];
    playTone(ctx, base, 0, 0.11, 'triangle', 0.09, base * 1.04);
    if (newCount === 4) {
      // 满 4 张追加一个轻盈高八度泛音提示“已就绪”
      playTone(ctx, 1046.5, 0.045, 0.16, 'sine', 0.065);
    }
  },

  deselect(): void {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 440, 0, 0.085, 'sine', 0.06, 330);
  },

  rejectMax(): void {
    vibrate([22, 30, 22]);
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 195, 0, 0.075, 'sawtooth', 0.055, 165);
    playTone(ctx, 160, 0.08, 0.095, 'sawtooth', 0.055, 130);
  },

  shuffle(): void {
    vibrate(12);
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 360, 0, 0.055, 'triangle', 0.045, 480);
    playTone(ctx, 460, 0.05, 0.055, 'triangle', 0.045, 620);
  },

  hint(): void {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 659.25, 0, 0.11, 'sine', 0.07);
    playTone(ctx, 987.77, 0.08, 0.18, 'sine', 0.07);
  },

  solveGroup(): void {
    vibrate([15, 40, 25]);
    const ctx = getAudioContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      playTone(ctx, f, i * 0.065, 0.18, 'triangle', 0.085);
    });
  },

  win(): void {
    vibrate([20, 40, 20, 40, 45]);
    const ctx = getAudioContext();
    if (!ctx) return;
    const chord = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    chord.forEach((f, i) => {
      playTone(ctx, f, i * 0.075, 0.32, 'triangle', 0.085);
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
    playTone(ctx, 260, 0, 0.13, 'sawtooth', 0.055, 195);
    playTone(ctx, 190, 0.11, 0.18, 'sawtooth', 0.05, 140);
  },
};
