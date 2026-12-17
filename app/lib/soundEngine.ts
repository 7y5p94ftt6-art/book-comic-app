export type AmbienceMood = "calm" | "rain" | "dramatic";

class ComicSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeNodes: AudioNode[] = [];
  private isPlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.25;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }

    return this.ctx;
  }

  public start(mood: AmbienceMood = "calm") {
    this.stop();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    this.isPlaying = true;

    if (mood === "rain") {
      this.startNoiseAmbience(ctx, 850, 0.35);
    } else if (mood === "dramatic") {
      this.startChordPad(ctx, [110, 130.81, 164.81], 0.35);
    } else {
      this.startChordPad(ctx, [146.83, 220.0, 277.18], 0.28);
    }
  }

  private startChordPad(ctx: AudioContext, freqs: number[], level: number) {
    if (!this.masterGain) return;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 900;

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(0.001, ctx.currentTime);
    padGain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 1.2);

    filter.connect(padGain);
    padGain.connect(this.masterGain);
    this.activeNodes.push(filter, padGain);

    freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1) * 4;
      osc.connect(filter);
      osc.start();
      this.activeNodes.push(osc);
    });
  }

  private startNoiseAmbience(
    ctx: AudioContext,
    cutoffHz: number,
    level: number
  ) {
    if (!this.masterGain) return;

    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = cutoffHz;
    filter.Q.value = 0.6;

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, ctx.currentTime);
    noiseGain.gain.exponentialRampToValueAtTime(level, ctx.currentTime + 1.0);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start();

    this.activeNodes.push(noise, filter, noiseGain);
  }

  public playChime() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.16);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.3, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + 0.34);
  }

  public stop() {
    this.activeNodes.forEach((node) => {
      try {
        if ("stop" in node && typeof (node as OscillatorNode).stop === "function") {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Игнорируем уже остановленные узлы
      }
    });

    this.activeNodes = [];
    this.isPlaying = false;
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }
}

export const soundEngine = new ComicSoundEngine();