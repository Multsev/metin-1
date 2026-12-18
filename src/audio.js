export function createAudio() {
  let context = null;
  let enabled = true;

  function ensure() {
    if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
    if (context.state === "suspended") context.resume();
    return context;
  }

  function tone(frequency, duration, type = "sine", volume = 0.04, slide = 0, delay = 0) {
    if (!enabled) return;
    const ctx = ensure();
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slide) oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, frequency + slide), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  }

  function noise(duration = 0.12, volume = 0.025) {
    if (!enabled) return;
    const ctx = ensure();
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  return {
    setEnabled(value) {
      enabled = value;
      if (enabled) ensure();
    },
    get enabled() {
      return enabled;
    },
    play(name) {
      if (!enabled) return;
      if (name === "swing") {
        noise(0.09, 0.018);
        tone(180, 0.1, "sawtooth", 0.018, 260);
      } else if (name === "hit") {
        noise(0.1, 0.04);
        tone(95, 0.09, "square", 0.025, -35);
      } else if (name === "coin") {
        tone(740, 0.12, "sine", 0.035, 260);
        tone(980, 0.14, "sine", 0.025, 180, 0.07);
      } else if (name === "potion") {
        tone(360, 0.18, "sine", 0.03, 380);
      } else if (name === "level") {
        [440, 554, 659, 880].forEach((note, index) => tone(note, 0.35, "triangle", 0.04, 30, index * 0.1));
      } else if (name === "skill") {
        noise(0.22, 0.035);
        tone(140, 0.28, "sawtooth", 0.035, 520);
      } else if (name === "stone") {
        noise(0.35, 0.06);
        tone(75, 0.35, "square", 0.04, -30);
      } else if (name === "hurt") {
        tone(120, 0.16, "sawtooth", 0.03, -50);
      } else if (name === "loot") {
        tone(520, 0.12, "triangle", 0.03, 160);
      }
    },
  };
}
