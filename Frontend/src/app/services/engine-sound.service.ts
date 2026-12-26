import { Injectable, signal } from '@angular/core';

export type EngineSoundProfile = 'mpower' | 'hybrid' | 'electric';

export interface EngineSoundInfo {
  profile: EngineSoundProfile;
  label: string;
  buttonLabel: string;
  customAudioPath: string;
}

@Injectable({ providedIn: 'root' })
export class EngineSoundService {
  readonly isPlaying = signal(false);
  readonly activeKey = signal<string | null>(null);
  readonly activeLabel = signal('');

  private audioCtx: AudioContext | null = null;
  private stopTimer: number | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private activeNodes: AudioNode[] = [];
  private activeSources: AudioScheduledSourceNode[] = [];

  getProfile(car?: { modelName?: string; fuelType?: string; category?: string } | null): EngineSoundInfo {
    const name = (car?.modelName || '').toLowerCase();
    const fuel = (car?.fuelType || '').toLowerCase();
    const cat = (car?.category || '').toLowerCase();

    if (
      fuel.includes('electric') ||
      cat.includes('electric') ||
      /\b(i4|i5|i7|ix|ix1|ix3|ev)\b/.test(name)
    ) {
      return {
        profile: 'electric',
        label: 'BMW IconicSounds Electric',
        buttonLabel: 'Start IconicSounds',
        customAudioPath: '/audio/electric.mp3',
      };
    }

    if (fuel.includes('hybrid') || cat.includes('hybrid') || /\bxm\b/.test(name)) {
      return {
        profile: 'hybrid',
        label: 'PHEV Hybrid Hum',
        buttonLabel: 'Start Hybrid Drive',
        customAudioPath: '/audio/hybrid.mp3',
      };
    }

    return {
      profile: 'mpower',
      label: 'M-Power V8 / Inline-6 Roar',
      buttonLabel: 'Start Engine / Rev',
      customAudioPath: '/audio/m-power.mp3',
    };
  }

  toggle(
    key: string,
    car?: { modelName?: string; fuelType?: string; category?: string } | null,
    customAudioUrl?: string
  ): void {
    if (this.isPlaying() && this.activeKey() === key) {
      this.stop();
      return;
    }
    this.play(key, car, customAudioUrl);
  }

  play(
    key: string,
    car?: { modelName?: string; fuelType?: string; category?: string } | null,
    customAudioUrl?: string
  ): void {
    this.stop();
    const info = this.getProfile(car);
    this.activeKey.set(key);
    this.activeLabel.set(info.label);
    this.isPlaying.set(true);

    // Optional explicit custom audio URL (e.g., if user configures an mp3 in public/audio/)
    if (customAudioUrl) {
      const audio = new Audio(customAudioUrl);
      audio.volume = 0.75;
      audio.onended = () => this.stop();
      audio.onerror = () => this.synthesizeProfile(info.profile);
      this.htmlAudio = audio;
      audio.play().catch(() => this.synthesizeProfile(info.profile));
      return;
    }

    this.synthesizeProfile(info.profile);
  }

  stop(): void {
    if (this.stopTimer !== null) {
      window.clearTimeout(this.stopTimer);
      this.stopTimer = null;
    }
    if (this.htmlAudio) {
      this.htmlAudio.pause();
      this.htmlAudio.src = '';
      this.htmlAudio = null;
    }
    for (const src of this.activeSources) {
      try {
        src.stop();
      } catch {
        // Ignore already-stopped scheduled sources
      }
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeSources = [];
    for (const node of this.activeNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    this.activeNodes = [];
    this.isPlaying.set(false);
    this.activeKey.set(null);
    this.activeLabel.set('');
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    if (!this.audioCtx) {
      this.audioCtx = new AudioCtor();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => undefined);
    }
    return this.audioCtx;
  }

  private synthesizeProfile(profile: EngineSoundProfile): void {
    const ctx = this.getContext();
    if (!ctx) {
      this.stop();
      return;
    }
    if (profile === 'electric') {
      this.playElectricSweep(ctx);
    } else if (profile === 'hybrid') {
      this.playHybridHum(ctx);
    } else {
      this.playMPowerRoar(ctx);
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.floor(sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // Deep rumbling ignition + aggressive dual-rev exhaust swell + subtle overrun crackle
  private playMPowerRoar(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const duration = 3.8;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.32, now + 0.14);
    master.gain.setValueAtTime(0.26, now + 0.7);
    master.gain.linearRampToValueAtTime(0.42, now + 1.45);
    master.gain.linearRampToValueAtTime(0.22, now + 2.05);
    master.gain.linearRampToValueAtTime(0.48, now + 2.55);
    master.gain.exponentialRampToValueAtTime(0.001, now + duration);
    master.connect(ctx.destination);
    this.activeNodes.push(master);

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.Q.value = 3.2;
    lowpass.frequency.setValueAtTime(160, now);
    lowpass.frequency.linearRampToValueAtTime(280, now + 0.35);
    lowpass.frequency.linearRampToValueAtTime(190, now + 0.75);
    lowpass.frequency.linearRampToValueAtTime(680, now + 1.45);
    lowpass.frequency.linearRampToValueAtTime(240, now + 2.05);
    lowpass.frequency.linearRampToValueAtTime(920, now + 2.55);
    lowpass.frequency.exponentialRampToValueAtTime(140, now + duration);
    lowpass.connect(master);
    this.activeNodes.push(lowpass);

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sawtooth';
    subOsc.frequency.setValueAtTime(42, now);
    subOsc.frequency.linearRampToValueAtTime(64, now + 0.3);
    subOsc.frequency.linearRampToValueAtTime(50, now + 0.75);
    subOsc.frequency.linearRampToValueAtTime(132, now + 1.45);
    subOsc.frequency.linearRampToValueAtTime(62, now + 2.05);
    subOsc.frequency.linearRampToValueAtTime(168, now + 2.55);
    subOsc.frequency.exponentialRampToValueAtTime(44, now + duration);
    subOsc.connect(lowpass);

    const harmOsc = ctx.createOscillator();
    harmOsc.type = 'triangle';
    harmOsc.frequency.setValueAtTime(84, now);
    harmOsc.frequency.linearRampToValueAtTime(128, now + 0.3);
    harmOsc.frequency.linearRampToValueAtTime(100, now + 0.75);
    harmOsc.frequency.linearRampToValueAtTime(264, now + 1.45);
    harmOsc.frequency.linearRampToValueAtTime(124, now + 2.05);
    harmOsc.frequency.linearRampToValueAtTime(336, now + 2.55);
    harmOsc.frequency.exponentialRampToValueAtTime(88, now + duration);
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.52;
    harmOsc.connect(harmGain);
    harmGain.connect(lowpass);
    this.activeNodes.push(harmGain);

    // Exhaust texture + overrun crackle pops
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = this.createNoiseBuffer(ctx, duration);
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.setValueAtTime(420, now);
    noiseFilter.frequency.linearRampToValueAtTime(1100, now + 2.55);
    noiseFilter.Q.value = 1.4;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.06, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 1.45);
    noiseGain.gain.setValueAtTime(0.08, now + 2.1);
    noiseGain.gain.linearRampToValueAtTime(0.22, now + 2.55);
    // Subtle burble / pop pulses on deceleration
    [2.82, 2.96, 3.12, 3.28].forEach((t, idx) => {
      const peak = idx % 2 === 0 ? 0.32 : 0.24;
      noiseGain.gain.setValueAtTime(0.05, now + t - 0.02);
      noiseGain.gain.linearRampToValueAtTime(peak, now + t);
      noiseGain.gain.exponentialRampToValueAtTime(0.04, now + t + 0.08);
    });
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    this.activeNodes.push(noiseFilter, noiseGain);

    subOsc.start(now);
    harmOsc.start(now);
    noiseSrc.start(now);
    subOsc.stop(now + duration);
    harmOsc.stop(now + duration);
    noiseSrc.stop(now + duration);
    this.activeSources.push(subOsc, harmOsc, noiseSrc);

    this.stopTimer = window.setTimeout(() => this.stop(), duration * 1000 + 60);
  }

  // Smooth electric startup blending seamlessly into refined petrol purr
  private playHybridHum(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const duration = 3.5;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.28, now + 0.35);
    master.gain.setValueAtTime(0.3, now + 1.8);
    master.gain.exponentialRampToValueAtTime(0.001, now + duration);
    master.connect(ctx.destination);
    this.activeNodes.push(master);

    // Phase 1: EV harmonic hum
    const evOsc = ctx.createOscillator();
    evOsc.type = 'sine';
    evOsc.frequency.setValueAtTime(160, now);
    evOsc.frequency.exponentialRampToValueAtTime(360, now + 1.35);
    evOsc.frequency.exponentialRampToValueAtTime(280, now + duration);
    const evGain = ctx.createGain();
    evGain.gain.setValueAtTime(0.001, now);
    evGain.gain.linearRampToValueAtTime(0.26, now + 0.3);
    evGain.gain.linearRampToValueAtTime(0.14, now + 1.8);
    evGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    evOsc.connect(evGain);
    evGain.connect(master);
    this.activeNodes.push(evGain);

    // Phase 2: Refined twin-turbo petrol purr kicking in around 0.9s
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.setValueAtTime(150, now + 0.85);
    engFilter.frequency.linearRampToValueAtTime(420, now + 2.0);
    engFilter.frequency.exponentialRampToValueAtTime(180, now + duration);
    const engGain = ctx.createGain();
    engGain.gain.setValueAtTime(0.001, now);
    engGain.gain.setValueAtTime(0.001, now + 0.8);
    engGain.gain.linearRampToValueAtTime(0.38, now + 1.45);
    engGain.gain.linearRampToValueAtTime(0.46, now + 2.15);
    engGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    engFilter.connect(engGain);
    engGain.connect(master);
    this.activeNodes.push(engFilter, engGain);

    const purr = ctx.createOscillator();
    purr.type = 'sawtooth';
    purr.frequency.setValueAtTime(48, now + 0.8);
    purr.frequency.linearRampToValueAtTime(98, now + 2.1);
    purr.frequency.exponentialRampToValueAtTime(52, now + duration);
    purr.connect(engFilter);

    evOsc.start(now);
    purr.start(now + 0.8);
    evOsc.stop(now + duration);
    purr.stop(now + duration);
    this.activeSources.push(evOsc, purr);

    this.stopTimer = window.setTimeout(() => this.stop(), duration * 1000 + 60);
  }

  // Sleek sci-fi Hans Zimmer-style ascending harmonic chord sweep
  private playElectricSweep(ctx: AudioContext): void {
    const now = ctx.currentTime;
    const duration = 3.2;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.28, now + 0.4);
    master.gain.linearRampToValueAtTime(0.34, now + 1.6);
    master.gain.exponentialRampToValueAtTime(0.001, now + duration);
    master.connect(ctx.destination);
    this.activeNodes.push(master);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 2.0;
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 1.9);
    filter.frequency.exponentialRampToValueAtTime(640, now + duration);
    filter.connect(master);
    this.activeNodes.push(filter);

    // Rich harmonic stack (fundamental + fifth + octave + ninth shimmer)
    const freqs = [
      { start: 110, end: 220, type: 'sine' as OscillatorType, gain: 0.42 },
      { start: 165, end: 330, type: 'triangle' as OscillatorType, gain: 0.25 },
      { start: 220, end: 440, type: 'sine' as OscillatorType, gain: 0.22 },
      { start: 277.18, end: 554.37, type: 'sine' as OscillatorType, gain: 0.14 },
    ];

    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = f.type;
      osc.frequency.setValueAtTime(f.start, now);
      osc.frequency.exponentialRampToValueAtTime(f.end, now + 2.0);
      osc.frequency.exponentialRampToValueAtTime(f.end * 0.88, now + duration);
      const g = ctx.createGain();
      g.gain.value = f.gain;
      osc.connect(g);
      g.connect(filter);
      osc.start(now);
      osc.stop(now + duration);
      this.activeNodes.push(g);
      this.activeSources.push(osc);
    }

    this.stopTimer = window.setTimeout(() => this.stop(), duration * 1000 + 60);
  }
}
