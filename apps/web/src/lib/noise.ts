class NoiseEngine {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private volume = 0.35;

  start(): void {
    if (typeof window === "undefined") return;
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;

    if (!this.context) {
      const ctx = new AudioCtor();
      const bufferSize = ctx.sampleRate * 4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        // Brown-ish noise softened by a low-pass filter for rain/room ambience.
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i] ?? 0;
        output[i] = (output[i] ?? 0) * 3.2;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900;

      const gain = ctx.createGain();
      gain.gain.value = this.volume;

      source.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      source.start();

      this.context = ctx;
      this.gain = gain;
    }

    if (this.context.state === "suspended") void this.context.resume();
  }

  stop(): void {
    if (this.context && this.context.state === "running") void this.context.suspend();
  }

  setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    if (this.gain && this.context) {
      this.gain.gain.setTargetAtTime(this.volume, this.context.currentTime, 0.05);
    }
  }

  chime(): void {
    if (typeof window === "undefined" || !window.AudioContext) return;
    try {
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, index) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + index * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.14 + 0.8);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + index * 0.14);
        osc.stop(now + index * 0.14 + 0.85);
      });
      window.setTimeout(() => void ctx.close(), 1500);
    } catch {
      // Audio feedback is optional.
    }
  }
}

export const noiseEngine = new NoiseEngine();
