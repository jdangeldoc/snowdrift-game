import type { ToneAct, ToolId } from './types';
import type { BonusAudioEvents } from './bonus/bonusTypes';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private brushGain: GainNode | null = null;
  private brushFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private blowerGain: GainNode | null = null;
  private blowerFilter: BiquadFilterNode | null = null;
  private thermalGain: GainNode | null = null;
  private thermalFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;

  private iceCooldown = 0;
  private sizzleCooldown = 0;
  private saltTickCooldown = 0;
  private shovelScrapeCooldown = 0;
  private crackleCooldown = 0;
  private pentatonicCooldown = 0;
  private heartbeatCooldown = 0;
  private musicStepTimer = 0;
  private musicStepIndex = 0;

  unlocked = false;
  muted = false;
  musicMuted = false;

  /** MUST only be called from a real user activation gesture (pointerdown, click, keydown)! */
  unlockFromGesture(): boolean {
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.setupGraph(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      // iOS Safari WebKit hardware unlock: play a 1-sample silent buffer inside the touch/click gesture
      if (!this.unlocked) {
        const silent = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = silent;
        src.connect(this.ctx.destination);
        src.start(0);
      }
      const wasUnlocked = this.unlocked;
      this.unlocked = true;
      if (!wasUnlocked && !this.muted) {
        this.playChime(1.0);
      }
      return true;
    } catch {
      return false;
    }
  }

  private setupGraph(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.12;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.9;
    this.masterGain.connect(compressor);
    compressor.connect(ctx.destination);

    // Velvety low-passed bus for Adaptive 4-Act Winter Music
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 1850;
    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.24;
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);

    this.noiseBuffer = this.createNormalizedPinkNoiseBuffer(ctx, 2.5);

    // 1. Snow Brush / Rake / Ski Carve Crunch
    const brushSrc = ctx.createBufferSource();
    brushSrc.buffer = this.noiseBuffer;
    brushSrc.loop = true;
    this.brushFilter = ctx.createBiquadFilter();
    this.brushFilter.type = 'bandpass';
    this.brushFilter.frequency.value = 1600;
    this.brushFilter.Q.value = 0.9;
    this.brushGain = ctx.createGain();
    this.brushGain.gain.value = 0;
    brushSrc.connect(this.brushFilter);
    this.brushFilter.connect(this.brushGain);
    this.brushGain.connect(this.masterGain);
    brushSrc.start();

    // 2. Blizzard Wind Bed
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = this.noiseBuffer;
    windSrc.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 2.8;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSrc.start();

    // 3. Air Blower Turbine Whoosh
    const blowerSrc = ctx.createBufferSource();
    blowerSrc.buffer = this.noiseBuffer;
    blowerSrc.loop = true;
    this.blowerFilter = ctx.createBiquadFilter();
    this.blowerFilter.type = 'bandpass';
    this.blowerFilter.frequency.value = 640;
    this.blowerFilter.Q.value = 1.6;
    this.blowerGain = ctx.createGain();
    this.blowerGain.gain.value = 0;
    blowerSrc.connect(this.blowerFilter);
    this.blowerFilter.connect(this.blowerGain);
    this.blowerGain.connect(this.masterGain);
    blowerSrc.start();

    // 4. Thermal Torch Flame Roar
    const thermalSrc = ctx.createBufferSource();
    thermalSrc.buffer = this.noiseBuffer;
    thermalSrc.loop = true;
    this.thermalFilter = ctx.createBiquadFilter();
    this.thermalFilter.type = 'lowpass';
    this.thermalFilter.frequency.value = 420;
    this.thermalGain = ctx.createGain();
    this.thermalGain.gain.value = 0;
    thermalSrc.connect(this.thermalFilter);
    this.thermalFilter.connect(this.thermalGain);
    this.thermalGain.connect(this.masterGain);
    thermalSrc.start();

    // 5. Bush-Plane Propeller Engine Drone (for Final Bonus)
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 68;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 190;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
  }

  private createNormalizedPinkNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    let peak = 0.001;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const val = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = val;
      if (Math.abs(val) > peak) peak = Math.abs(val);
    }
    const scale = 0.92 / peak;
    for (let i = 0; i < length; i++) {
      data[i] *= scale;
    }
    return buffer;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.04);
    }
  }

  setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(muted ? 0 : 0.24, this.ctx.currentTime, 0.06);
    }
  }

  /** Adaptive 4-Act procedural winter soundtrack with Tetris-style tension tempo ramp & Fever shimmer! */
  updateAdaptiveMusic(
    dt: number,
    act: ToneAct,
    dangerLevel: number,
    feverActive: boolean,
    paused: boolean
  ): void {
    if (
      paused ||
      this.muted ||
      this.musicMuted ||
      !this.ctx ||
      !this.unlocked ||
      !this.musicFilter ||
      this.ctx.state !== 'running'
    ) {
      return;
    }

    const baseBpm = act === 1 ? 86 : act === 2 ? 104 : act === 3 ? 112 : 118;
    const effBpm = baseBpm * (1 + dangerLevel * 0.22) * (feverActive ? 1.12 : 1.0);
    const eighthSec = 30 / effBpm; // 1 eighth-note step

    this.musicFilter.frequency.setTargetAtTime(
      feverActive ? 2900 : 1750 + dangerLevel * 600,
      this.ctx.currentTime,
      0.12
    );

    this.musicStepTimer -= dt;
    if (this.musicStepTimer > 0) return;
    this.musicStepTimer += eighthSec;

    const step = this.musicStepIndex++;
    const bar = Math.floor(step / 8) % 4;
    const beat = step % 8;

    // 4 distinct musical Act progressions (Hz arrays: [bass, root, third, fifth, color])
    const PROGS: Record<ToneAct, number[][]> = {
      // Act I: Amber Twilight — cozy warm Cmaj9 -> Am9 -> Fmaj7 -> G6
      1: [
        [130.81, 261.63, 329.63, 392.0, 587.33],
        [110.0, 220.0, 261.63, 329.63, 493.88],
        [174.61, 261.63, 329.63, 440.0, 523.25],
        [196.0, 246.94, 329.63, 392.0, 587.33],
      ],
      // Act II: Electric Arctic — crisp Dm9 -> Bbmaj7 -> Csus2 -> Am7
      2: [
        [146.83, 293.66, 349.23, 440.0, 659.25],
        [116.54, 233.08, 293.66, 349.23, 523.25],
        [130.81, 261.63, 293.66, 392.0, 587.33],
        [110.0, 220.0, 261.63, 329.63, 493.88],
      ],
      // Act III: Alpine Sunset — cinematic Fmaj7 -> Dm9 -> Bbmaj7 -> C9
      3: [
        [174.61, 261.63, 349.23, 440.0, 659.25],
        [146.83, 261.63, 329.63, 440.0, 587.33],
        [116.54, 233.08, 293.66, 440.0, 587.33],
        [130.81, 261.63, 329.63, 392.0, 587.33],
      ],
      // Act IV: Aurora & Dawn — ethereal Em9 -> Cmaj9 -> Gmaj7 -> D6
      4: [
        [164.81, 246.94, 329.63, 392.0, 739.99],
        [130.81, 261.63, 329.63, 493.88, 659.25],
        [196.0, 246.94, 369.99, 493.88, 739.99],
        [146.83, 293.66, 369.99, 493.88, 659.25],
      ],
    };

    const chord = PROGS[act][bar];
    const now = this.ctx.currentTime;

    // Warm root pad pulse on downbeat of each bar
    if (beat === 0) {
      const bass = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bass.type = act === 3 ? 'triangle' : 'sine';
      bass.frequency.setValueAtTime(chord[0], now);
      bg.gain.setValueAtTime(0.001, now);
      bg.gain.linearRampToValueAtTime(0.24, now + 0.08);
      bg.gain.exponentialRampToValueAtTime(0.001, now + eighthSec * 7.4);
      bass.connect(bg);
      bg.connect(this.musicFilter);
      bass.start(now);
      bass.stop(now + eighthSec * 7.6);
    }

    // Gentle melodic arpeggio voice (pattern varies naturally per Act)
    const arpPattern = act === 1 ? [1, 2, 3, 4, 3, 2, 4, 3] : [1, 3, 2, 4, 3, 4, 2, 3];
    const noteIdx = arpPattern[beat];
    if (act === 1 && (beat === 3 || beat === 7) && !feverActive) return; // cozy breathing space

    const octaveBoost = feverActive && beat % 2 === 0 ? 2.0 : 1.0;
    const freq = chord[noteIdx] * octaveBoost;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = act === 2 || feverActive ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const peak = feverActive ? 0.16 : 0.11 + dangerLevel * 0.04;
    const dur = Math.min(0.65, eighthSec * (act === 2 ? 1.5 : 2.3));
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  silenceContinuous(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.brushGain?.gain.setTargetAtTime(0, now, 0.05);
    this.windGain?.gain.setTargetAtTime(0, now, 0.08);
    this.blowerGain?.gain.setTargetAtTime(0, now, 0.05);
    this.thermalGain?.gain.setTargetAtTime(0, now, 0.05);
    this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
  }

  updateContinuous(
    dt: number,
    activeTool: ToolId,
    snowRemoved: number,
    cursorSpeed: number,
    windStrength: number,
    blowerActive: boolean,
    thermalActive: boolean,
    saltSprinkled: boolean
  ): void {
    if (this.iceCooldown > 0) this.iceCooldown -= dt;
    if (this.sizzleCooldown > 0) this.sizzleCooldown -= dt;
    if (this.saltTickCooldown > 0) this.saltTickCooldown -= dt;
    if (this.shovelScrapeCooldown > 0) this.shovelScrapeCooldown -= dt;
    if (this.pentatonicCooldown > 0) this.pentatonicCooldown -= dt;
    if (this.heartbeatCooldown > 0) this.heartbeatCooldown -= dt;

    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    this.engineGain?.gain.setTargetAtTime(0, now, 0.08);

    if (this.brushGain && this.brushFilter) {
      const isSwishing = snowRemoved > 0.15 && (activeTool === 'rake' || activeTool === 'shovel');
      const targetBrush = isSwishing ? Math.min(0.55, 0.16 + snowRemoved * 0.014) : 0;
      const baseFreq = activeTool === 'shovel' ? 680 : 1450;
      const targetFreq = baseFreq + Math.min(2200, cursorSpeed * 1.9);
      this.brushGain.gain.setTargetAtTime(targetBrush, now, 0.025);
      this.brushFilter.frequency.setTargetAtTime(targetFreq, now, 0.04);
    }

    if (activeTool === 'shovel' && snowRemoved > 4 && this.shovelScrapeCooldown <= 0) {
      this.playShovelScoop();
    }
    if (saltSprinkled && this.saltTickCooldown <= 0) {
      this.playSaltShake();
    }

    if (this.blowerGain && this.blowerFilter) {
      this.blowerGain.gain.setTargetAtTime(blowerActive ? 0.34 : 0, now, 0.04);
      this.blowerFilter.frequency.setTargetAtTime(580 + Math.min(600, cursorSpeed * 0.6), now, 0.06);
    }

    if (this.thermalGain && this.thermalFilter) {
      this.thermalGain.gain.setTargetAtTime(thermalActive ? 0.36 : 0, now, 0.05);
      this.thermalFilter.frequency.setTargetAtTime(340 + Math.sin(now * 28) * 90, now, 0.04);
    }

    if (this.windGain && this.windFilter) {
      const windNorm = Math.min(1, Math.abs(windStrength) / 220);
      const targetWind = windNorm > 0.18 ? (windNorm - 0.12) * 0.38 : 0;
      this.windGain.gain.setTargetAtTime(targetWind, now, 0.18);
      this.windFilter.frequency.setTargetAtTime(240 + windNorm * 520 + Math.sin(now * 1.7) * 65, now, 0.16);
    }
  }

  updateBonusAudio(dt: number, ev: BonusAudioEvents): void {
    if (this.crackleCooldown > 0) this.crackleCooldown -= dt;
    if (!this.ctx || !this.unlocked || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    this.blowerGain?.gain.setTargetAtTime(0, now, 0.05);
    this.thermalGain?.gain.setTargetAtTime(0, now, 0.05);

    if (this.windGain && this.windFilter) {
      this.windGain.gain.setTargetAtTime(ev.windLevel * 0.36, now, 0.1);
      this.windFilter.frequency.setTargetAtTime(260 + ev.windLevel * 620, now, 0.12);
    }
    if (this.brushGain && this.brushFilter) {
      this.brushGain.gain.setTargetAtTime(ev.scrapeLevel * 0.42, now, 0.05);
      this.brushFilter.frequency.setTargetAtTime(1400 + ev.scrapeLevel * 1800, now, 0.06);
    }
    if (this.engineGain && this.engineOsc) {
      this.engineGain.gain.setTargetAtTime(ev.engineLevel * 0.22, now, 0.12);
      this.engineOsc.frequency.setTargetAtTime(52 + ev.engineLevel * 44, now, 0.15);
    }

    if (ev.fireCrackle && ev.fireCrackle > 0.1 && this.crackleCooldown <= 0 && Math.random() < dt * 7) {
      this.playSaltShake();
      this.crackleCooldown = 0.14;
    }

    if (ev.chime) this.playChime(1.15);
    if (ev.thud) this.playThud();
    if (ev.whoosh) this.playWhoosh();
  }

  playWhoosh(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(1900, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.38);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.42);
  }

  playIceClink(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.iceCooldown > 0) return;
    this.iceCooldown = 0.11;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const base = 2100 + Math.random() * 650;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, now + 0.09);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playIceShatter(): void {
    if (this.muted || !this.ctx || !this.masterGain || this.iceCooldown > 0) return;
    this.iceCooldown = 0.1;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.02;
      osc.frequency.setValueAtTime(1600 + Math.random() * 1400, t);
      osc.frequency.exponentialRampToValueAtTime(750, t + 0.08);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.1);
    }
  }

  playSaltShake(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    this.saltTickCooldown = 0.09;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 4800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.5, 0.06);
  }

  playShovelScoop(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    this.shovelScrapeCooldown = 0.16;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.11);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620;
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playMeltSizzle(): void {
    if (this.muted || !this.ctx || !this.masterGain || !this.noiseBuffer || this.sizzleCooldown > 0) return;
    this.sizzleCooldown = 0.12;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3200;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * 1.4, 0.19);
  }

  playChime(pitchMultiplier = 1): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq * pitchMultiplier, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.18, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  playThud(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(130, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  playTruckHorn(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [185, 233].forEach((freq) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.value = 650;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.5);
    });
  }

  /** Candy-Crush-style Major Pentatonic ascending bell notes (never dissonant, always euphoric!) */
  playPentatonicStep(stepIndex: number): void {
    if (this.muted || !this.ctx || !this.masterGain || this.pentatonicCooldown > 0) return;
    this.pentatonicCooldown = 0.11;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const freq = scale[Math.max(0, Math.min(scale.length - 1, Math.floor(stepIndex)))];
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const harmGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    harmGain.gain.setValueAtTime(0.001, now);
    harmGain.gain.linearRampToValueAtTime(0.032, now + 0.01);
    harmGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    harm.connect(harmGain);
    gain.connect(this.masterGain);
    harmGain.connect(this.masterGain);

    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.32);
    harm.stop(now + 0.2);
  }

  /** Rich celebratory Major-9 sparkle arpeggio for 92% Ledge Snap, Sunbreak Fever & Clutch Saves! */
  playChordBurst(bright = false): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const base = bright ? [659.25, 783.99, 987.77, 1174.66, 1318.51] : [523.25, 659.25, 783.99, 987.77, 1174.66];
    base.forEach((freq, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      const t = now + i * 0.042;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.15, t + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.56);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  /** Explosive Salt + Heater FLASH STEAM BLAST sound (punchy sub-thump + pressurized steam hiss!) */
  playSteamBlast(): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Punchy sub-thump
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.22);
    og.gain.setValueAtTime(0.36, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(og);
    og.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.27);

    // High-energy steam roar
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(950, now);
      filt.frequency.exponentialRampToValueAtTime(3600, now + 0.14);
      filt.frequency.exponentialRampToValueAtTime(1200, now + 0.45);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.01, now);
      ng.gain.linearRampToValueAtTime(0.42, now + 0.04);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
      src.connect(filt);
      filt.connect(ng);
      ng.connect(this.masterGain);
      src.start(now, Math.random() * 1.1, 0.5);
    }
  }

  /** Subtle warm tension heartbeat when Snow Load >= 82% */
  playHeartbeatTick(intensity = 1): void {
    if (this.muted || !this.ctx || !this.masterGain || this.heartbeatCooldown > 0) return;
    this.heartbeatCooldown = Math.max(0.46, 0.82 - intensity * 0.28);
    const now = this.ctx.currentTime;
    [0, 0.14].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + offset;
      osc.frequency.setValueAtTime(idx === 0 ? 74 : 62, t);
      osc.frequency.exponentialRampToValueAtTime(38, t + 0.11);
      gain.gain.setValueAtTime(idx === 0 ? 0.18 : 0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    });
  }

  /** Safe micro-haptic pulse for mobile devices supporting Vibration API */
  triggerHaptic(ms = 14): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // ignore unsupported browsers
    }
  }
}
