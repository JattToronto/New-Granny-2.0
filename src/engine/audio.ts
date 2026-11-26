/**
 * Procedural 3D Spatial Audio Engine using Web Audio API (HRTF PannerNode + AudioListener).
 * Zero external audio file dependencies — 100% synthesized in code.
 */

export class SpatialAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientStarted = false;
  private muted = false;
  private paused = false;

  // Persistent spatialized Matron hum/presence emitter
  private enemyPanner: PannerNode | null = null;
  private enemyDroneGain: GainNode | null = null;
  private enemyDroneOsc: OscillatorNode | null = null;

  // Heartbeat scheduler
  private heartbeatAccum = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.startAmbientDrones();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const target = this.muted || this.paused ? 0 : 0.85;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (this.masterGain && this.ctx) {
      const target = this.muted || this.paused ? 0 : 0.85;
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.05);
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbientDrones(): void {
    if (!this.ctx || !this.masterGain || this.ambientStarted) return;
    this.ambientStarted = true;

    // Subtle haunted manor sub-bass air & hollow wind
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.08;
    this.ambientGain.connect(this.masterGain);

    const lowOsc = this.ctx.createOscillator();
    lowOsc.type = 'sine';
    lowOsc.frequency.value = 44;
    const lowFilter = this.ctx.createBiquadFilter();
    lowFilter.type = 'lowpass';
    lowFilter.frequency.value = 120;
    lowOsc.connect(lowFilter).connect(this.ambientGain);
    lowOsc.start();

    if (this.noiseBuffer) {
      const wind = this.ctx.createBufferSource();
      wind.buffer = this.noiseBuffer;
      wind.loop = true;
      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 260;
      band.Q.value = 3.2;
      const windGain = this.ctx.createGain();
      windGain.gain.value = 0.16;
      wind.connect(band).connect(windGain).connect(this.ambientGain);
      wind.start();
    }

    // 3D Spatialized Matron eerie rasping hum anchored to her world position
    this.enemyPanner = this.createPanner(1.5, 22, 1.4);
    this.enemyDroneGain = this.ctx.createGain();
    this.enemyDroneGain.gain.value = 0.0;
    this.enemyDroneOsc = this.ctx.createOscillator();
    this.enemyDroneOsc.type = 'sawtooth';
    this.enemyDroneOsc.frequency.value = 112;
    const eerieFilter = this.ctx.createBiquadFilter();
    eerieFilter.type = 'bandpass';
    eerieFilter.frequency.value = 310;
    eerieFilter.Q.value = 5.5;
    this.enemyDroneOsc
      .connect(eerieFilter)
      .connect(this.enemyDroneGain)
      .connect(this.enemyPanner)
      .connect(this.masterGain);
    this.enemyDroneOsc.start();
  }

  private createPanner(refDist: number, maxDist: number, rolloff: number): PannerNode {
    const panner = this.ctx!.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = refDist;
    panner.maxDistance = maxDist;
    panner.rolloffFactor = rolloff;
    return panner;
  }

  /** Syncs Web Audio 3D AudioListener to player's camera position & orientation */
  public updateListener(
    px: number,
    py: number,
    pz: number,
    fx: number,
    fy: number,
    fz: number,
    enemyX: number,
    enemyZ: number,
    enemyActive: boolean,
    enemyDistance: number,
    sanity: number,
    dt: number
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const listener = this.ctx.listener;

    if (listener.positionX) {
      listener.positionX.setTargetAtTime(px, t, 0.02);
      listener.positionY.setTargetAtTime(py, t, 0.02);
      listener.positionZ.setTargetAtTime(pz, t, 0.02);
      listener.forwardX.setTargetAtTime(fx, t, 0.02);
      listener.forwardY.setTargetAtTime(fy, t, 0.02);
      listener.forwardZ.setTargetAtTime(fz, t, 0.02);
      listener.upX.setTargetAtTime(0, t, 0.02);
      listener.upY.setTargetAtTime(1, t, 0.02);
      listener.upZ.setTargetAtTime(0, t, 0.02);
    }

    if (this.enemyPanner && this.enemyDroneGain && this.enemyDroneOsc) {
      if (this.enemyPanner.positionX) {
        this.enemyPanner.positionX.setTargetAtTime(enemyX, t, 0.03);
        this.enemyPanner.positionY.setTargetAtTime(1.5, t, 0.03);
        this.enemyPanner.positionZ.setTargetAtTime(enemyZ, t, 0.03);
      }
      const proximity = Math.max(0, 1 - enemyDistance / 18);
      const targetGain = enemyActive ? 0.03 + proximity * 0.14 : 0;
      this.enemyDroneGain.gain.setTargetAtTime(targetGain, t, 0.08);
      this.enemyDroneOsc.frequency.setTargetAtTime(105 + Math.sin(t * 2.1) * 14, t, 0.08);
    }

    // Tension heartbeat scaled by proximity and low sanity
    const proximityThreat = Math.max(0, 1 - enemyDistance / 14);
    const sanityThreat = Math.max(0, (45 - sanity) / 45);
    const threat = Math.max(proximityThreat, sanityThreat * 0.7);
    if (threat > 0.15 && !this.paused && !this.muted) {
      const interval = 1.05 - threat * 0.62; // ~57 bpm -> ~140 bpm
      this.heartbeatAccum += dt;
      if (this.heartbeatAccum >= interval) {
        this.heartbeatAccum = 0;
        this.playHeartbeat(0.08 + threat * 0.24);
      }
    } else {
      this.heartbeatAccum = 0;
    }
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const offset = i * 0.14;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(i === 0 ? 64 : 52, t + offset);
      osc.frequency.exponentialRampToValueAtTime(28, t + offset + 0.12);
      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(volume * (i === 0 ? 1 : 0.72), t + offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.14);
      osc.connect(gain).connect(this.masterGain);
      osc.start(t + offset);
      osc.stop(t + offset + 0.16);
    }
  }

  public playPlayerFootstep(loudness: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    // Dull oak floorboard thump
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(95 * pitchJitter, t);
    osc.frequency.exponentialRampToValueAtTime(42 * pitchJitter, t + 0.09);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.06 + loudness * 0.14, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);

    // Subtle wood scuff/creak
    if (loudness > 0.25 && Math.random() < 0.35) {
      const creak = this.ctx.createOscillator();
      const cg = this.ctx.createGain();
      creak.type = 'sawtooth';
      creak.frequency.setValueAtTime(210 * pitchJitter, t);
      creak.frequency.linearRampToValueAtTime(165 * pitchJitter, t + 0.14);
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = 380;
      filt.Q.value = 6;
      cg.gain.setValueAtTime(0.001, t);
      cg.gain.linearRampToValueAtTime(0.035 * loudness, t + 0.03);
      cg.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      creak.connect(filt).connect(cg).connect(this.masterGain);
      creak.start(t);
      creak.stop(t + 0.16);
    }
  }

  /** Spatialized Matron heavy footstep + cane tap in 3D world space */
  public playEnemyFootstep(x: number, z: number, chasing: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const panner = this.createPanner(2.0, 26, 1.2);
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = 0.2;
      panner.positionZ.value = z;
    }
    panner.connect(this.masterGain);

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(chasing ? 86 : 72, t);
    osc.frequency.exponentialRampToValueAtTime(30, t + 0.16);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(chasing ? 0.42 : 0.26, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(gain).connect(panner);
    osc.start(t);
    osc.stop(t + 0.2);

    // Cane wood tap offset slightly
    const cane = this.ctx.createOscillator();
    const cg = this.ctx.createGain();
    cane.type = 'triangle';
    cane.frequency.setValueAtTime(420 + Math.random() * 60, t + 0.06);
    cane.frequency.exponentialRampToValueAtTime(140, t + 0.11);
    cg.gain.setValueAtTime(0.001, t + 0.06);
    cg.gain.linearRampToValueAtTime(0.14, t + 0.066);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    cane.connect(cg).connect(panner);
    cane.start(t + 0.06);
    cane.stop(t + 0.14);
  }

  /** Spatialized heavy item clatter on oak floor */
  public playItemDrop(x: number, z: number, heavy: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const panner = this.createPanner(2, 24, 1.1);
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = 0.2;
      panner.positionZ.value = z;
    }
    panner.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = heavy ? 820 : 1400;
    filt.Q.value = 2.4;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.4 : 0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.28 : 0.12));
    src.connect(filt).connect(gain).connect(panner);
    src.start(t);
    src.stop(t + 0.3);

    if (heavy) {
      // Metallic ring bounce
      const metal = this.ctx.createOscillator();
      const mg = this.ctx.createGain();
      metal.type = 'square';
      metal.frequency.setValueAtTime(520, t + 0.04);
      metal.frequency.exponentialRampToValueAtTime(340, t + 0.25);
      mg.gain.setValueAtTime(0.09, t + 0.04);
      mg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      metal.connect(mg).connect(panner);
      metal.start(t + 0.04);
      metal.stop(t + 0.28);
    }
  }

  public playPickup(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, t);
    osc.frequency.exponentialRampToValueAtTime(460, t + 0.08);
    gain.gain.setValueAtTime(0.14, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  public playDoorCreak(): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.linearRampToValueAtTime(240, t + 0.18);
    osc.frequency.linearRampToValueAtTime(135, t + 0.34);
    filt.type = 'bandpass';
    filt.frequency.value = 460;
    filt.Q.value = 7;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.16, t + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
    osc.connect(filt).connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  public playSafeClick(success?: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(success ? 620 : 980, t);
    osc.frequency.exponentialRampToValueAtTime(success ? 880 : 320, t + (success ? 0.16 : 0.045));
    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + (success ? 0.18 : 0.05));
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  public playPuzzleAction(kind: 'fuse' | 'chains' | 'padlock' | 'escape'): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    if (kind === 'fuse') {
      // Electrical crackle + rising power hum
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'highpass';
      filt.frequency.value = 1800;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
      src.connect(filt).connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.38);
    } else if (kind === 'chains') {
      // Heavy metallic snap
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(860, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.26);
      g.gain.setValueAtTime(0.32, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.3);
    } else if (kind === 'padlock') {
      this.playSafeClick(true);
    } else {
      // Deep triumphant manor door unbarring chord
      const freqs = [220, 277.18, 329.63, 440];
      freqs.forEach((f, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, t + idx * 0.06);
        g.gain.linearRampToValueAtTime(0.14, t + idx * 0.06 + 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
        osc.connect(g).connect(this.masterGain!);
        osc.start(t + idx * 0.06);
        osc.stop(t + 1.45);
      });
    }
  }

  public playWeaponFire(isCrossbow: boolean, hit: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    if (isCrossbow) {
      // Taut bowstring twang + dart zip
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.16);
      g.gain.setValueAtTime(0.28, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(g).connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.2);
    } else {
      // Loud electrical shock discharge
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.42, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      src.connect(g).connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.26);

      const buzz = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      buzz.type = 'sawtooth';
      buzz.frequency.setValueAtTime(140, t);
      buzz.frequency.linearRampToValueAtTime(520, t + 0.2);
      bg.gain.setValueAtTime(0.2, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      buzz.connect(bg).connect(this.masterGain);
      buzz.start(t);
      buzz.stop(t + 0.26);
    }

    if (hit) {
      // Stun confirmation recoil groan
      const groan = this.ctx.createOscillator();
      const gg = this.ctx.createGain();
      groan.type = 'sawtooth';
      groan.frequency.setValueAtTime(240, t + 0.08);
      groan.frequency.exponentialRampToValueAtTime(75, t + 0.55);
      gg.gain.setValueAtTime(0.22, t + 0.08);
      gg.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
      groan.connect(gg).connect(this.masterGain);
      groan.start(t + 0.08);
      groan.stop(t + 0.62);
    }
  }

  /** Spatialized Matron alert shriek or supernatural terror sting */
  public playTerrorSting(x: number, z: number, heavy: boolean): void {
    if (!this.ctx || !this.masterGain) return;
    const t = this.ctx.currentTime;
    const panner = this.createPanner(2, 28, 1.0);
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = 1.6;
      panner.positionZ.value = z;
    }
    panner.connect(this.masterGain);

    const freqs = heavy ? [185, 261.6, 554.4] : [311.1, 466.1];
    freqs.forEach((f) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * (heavy ? 0.65 : 1.12), t + (heavy ? 0.65 : 0.4));
      const filt = this.ctx!.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.value = heavy ? 1100 : 720;
      filt.Q.value = 2.5;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(heavy ? 0.28 : 0.16, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t + (heavy ? 0.72 : 0.45));
      osc.connect(filt).connect(g).connect(panner);
      osc.start(t);
      osc.stop(t + 0.75);
    });
  }

  /** Spatialized ghostly whisper/knock from a dark corner */
  public playSpatialWhisper(x: number, z: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const panner = this.createPanner(1.5, 22, 1.1);
    if (panner.positionX) {
      panner.positionX.value = x;
      panner.positionY.value = 1.55;
      panner.positionZ.value = z;
    }
    panner.connect(this.masterGain);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1100, t);
    filt.frequency.linearRampToValueAtTime(1950, t + 0.35);
    filt.frequency.linearRampToValueAtTime(780, t + 0.85);
    filt.Q.value = 9.0;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.26, t + 0.18);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    src.connect(filt).connect(g).connect(panner);
    src.start(t);
    src.stop(t + 0.92);
  }

  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.ambientGain = null;
      this.enemyPanner = null;
      this.enemyDroneGain = null;
      this.enemyDroneOsc = null;
      this.ambientStarted = false;
    }
  }
}
