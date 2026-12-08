let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

export function playChime(
  kind: 'start' | 'complete' | 'levelup' | 'coin',
  muted: boolean
) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime;
  const playNote = (freq: number, delay: number, duration: number, vol = 0.05) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now + delay);
    gain.gain.setValueAtTime(0.001, now + delay);
    gain.gain.exponentialRampToValueAtTime(vol, now + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  if (kind === 'start') {
    playNote(440, 0, 0.08);
    playNote(587.33, 0.07, 0.1);
  } else if (kind === 'complete') {
    playNote(523.25, 0, 0.09);
    playNote(659.25, 0.08, 0.12);
  } else if (kind === 'coin') {
    playNote(987.77, 0, 0.06, 0.045);
    playNote(1318.51, 0.06, 0.14, 0.045);
  } else if (kind === 'levelup') {
    playNote(523.25, 0, 0.08);
    playNote(659.25, 0.08, 0.08);
    playNote(783.99, 0.16, 0.08);
    playNote(1046.5, 0.24, 0.22);
  }
}
