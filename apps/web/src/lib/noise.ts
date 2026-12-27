class NoiseEngine {
  private context: AudioContext | null = null;
  private gain: GainNode | null = null;
  private volume = 0.35;

  start(): void {
    if (typeof window === "undefined") return;
    const AudioCtor = window.AudioContext;
    if (!AudioCtor) return;

    if (!this.context) {
      let ctx: AudioContext | null = null;
      try {
        ctx = new AudioCtor();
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
      } catch {
        if (ctx) void ctx.close().catch(() => {});
        return;
      }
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

  private cueContext: AudioContext | null = null;

  /** Create/resume the completion chime context during a user gesture so it can
   * still play when the timer finishes minutes later. Reuses one context. */
  prepareCueAudio(): void {
    if (typeof window === "undefined" || !window.AudioContext) return;
    try {
      if (!this.cueContext) this.cueContext = new AudioContext();
      if (this.cueContext.state === "suspended") void this.cueContext.resume().catch(() => {});
    } catch {
      this.cueContext = null;
    }
  }

  chime(): void {
    if (typeof window === "undefined" || !window.AudioContext) return;
    try {
      this.prepareCueAudio();
      const audio = this.cueContext;
      if (!audio || audio.state !== "running") return;
      const now = audio.currentTime;
      [523.25, 659.25, 783.99].forEach((freq, index) => {
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.0001, now + index * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.1, now + index * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.14 + 0.8);
        osc.connect(gain);
        gain.connect(audio.destination);
        osc.start(now + index * 0.14);
        osc.stop(now + index * 0.14 + 0.85);
      });
    } catch {
      // Audio feedback is optional and must never interrupt timer completion.
    }
  }
}

export const noiseEngine = new NoiseEngine();
