// Tiny WebAudio synth: every sound is an oscillator shaped in code, so the game ships
// no audio files. Sounds start only after a user gesture (the browser's rule), and M
// toggles mute. All of it is best-effort: a missing AudioContext never breaks the game.

export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    try {
      const AudioContextClass = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContextClass) return null;
      context = new AudioContextClass();
    } catch {
      context = null;
    }
    return context;
  }

  function tone(frequency, duration, type, volume, slideTo) {
    if (muted) return;
    const audio = ensure();
    if (audio === null) return;
    try {
      if (audio.state === 'suspended') void audio.resume();
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, audio.currentTime);
      if (slideTo !== undefined) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), audio.currentTime + duration);
      gain.gain.setValueAtTime(volume, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + duration);
      oscillator.connect(gain);
      gain.connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + duration);
    } catch {
      // Sound is decoration: never let it break a frame.
    }
  }

  return {
    /** The pickup blip climbs with the combo multiplier. */
    pickup(multiplier) {
      tone(520 + multiplier * 90, 0.12, 'sine', 0.16, 780 + multiplier * 90);
    },
    hit() {
      tone(160, 0.25, 'sawtooth', 0.2, 60);
    },
    dash() {
      tone(300, 0.18, 'triangle', 0.14, 900);
    },
    jump() {
      tone(280, 0.12, 'sine', 0.1, 520);
    },
    powerup() {
      tone(440, 0.12, 'sine', 0.15, 660);
      setTimeout(() => tone(660, 0.14, 'sine', 0.15, 880), 90);
    },
    wave() {
      tone(392, 0.12, 'triangle', 0.14);
      setTimeout(() => tone(523, 0.12, 'triangle', 0.14), 110);
      setTimeout(() => tone(659, 0.2, 'triangle', 0.14), 220);
    },
    over() {
      tone(330, 0.22, 'triangle', 0.16, 262);
      setTimeout(() => tone(262, 0.24, 'triangle', 0.16, 196), 200);
      setTimeout(() => tone(196, 0.4, 'triangle', 0.16, 131), 420);
    },
    click() {
      tone(700, 0.06, 'sine', 0.1);
    },
    setMuted(value) {
      muted = value;
    },
  };
}
