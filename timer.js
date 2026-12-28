// Rest timer. It runs off a clock time, so it stays right after the phone sleeps.
let audio = null;
let lock = null;

/** iOS only allows sound that was set up during a tap, so call this from one. */
export function unlockSound() {
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
  } catch { audio = null; }
}

export function chime() {
  if (!audio || audio.state !== 'running') return;
  [0, 0.22, 0.44].forEach((at, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const t = audio.currentTime + at;
    osc.frequency.value = i === 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t + 0.22);
  });
}

/** Keeps the screen on while resting, so the chime can play. */
export async function keepAwake(on) {
  try {
    if (on && !lock && document.visibilityState === 'visible') {
      lock = await navigator.wakeLock?.request('screen') ?? null;
      lock?.addEventListener('release', () => { lock = null; });
    } else if (!on && lock) {
      await lock.release();
    }
  } catch { lock = null; }
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
