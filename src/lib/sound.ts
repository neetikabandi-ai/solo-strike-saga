import type { WeaponKind } from "./weapons";

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

export type ContinuousAudioState = {
  active: boolean;
  mode:
    | "menu"
    | "bus"
    | "dive"
    | "glide"
    | "foot"
    | "jetpack"
    | "car"
    | "tank"
    | "busRide"
    | "train"
    | "heli"
    | "jet"
    | "hydrofoil"
    | "ironman"
    | "sub"
    | "ship";
  speed: number;
  afterburner: boolean;
  airborne: boolean;
  naval: boolean;
};

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private muted = false;
  private volume = 0.72;

  // Continuous engine / ambience nodes (lazily initialized on first unlock)
  private ambGain: GainNode | null = null;
  private ambFilter: BiquadFilterNode | null = null;
  private engGain: GainNode | null = null;
  private engOsc: OscillatorNode | null = null;
  private engFilter: BiquadFilterNode | null = null;
  private jetGain: GainNode | null = null;
  private jetFilter: BiquadFilterNode | null = null;
  private rotorGain: GainNode | null = null;
  private rotorLfoGain: GainNode | null = null;

  private lastDistantShotAt = 0;
  private lastSonicBoomAt = 0;
  private wasSupersonic = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      try {
        const w = window as AudioWindow;
        const Ctor = window.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) return null;
        const ctx = new Ctor();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;

        const master = ctx.createGain();
        master.gain.value = this.muted ? 0 : this.volume;
        master.connect(comp);
        comp.connect(ctx.destination);

        // Pre-bake 2s seamless pink-ish noise buffer
        const len = ctx.sampleRate * 2;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.95 * b2 + white * 0.048;
          data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.18) * 1.4));
        }

        this.ctx = ctx;
        this.master = master;
        this.noiseBuf = buf;
        this.initContinuousNodes(ctx, master, buf);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private initContinuousNodes(ctx: AudioContext, master: GainNode, buf: AudioBuffer) {
    // 1. Ambient / wind noise loop
    const ambSrc = ctx.createBufferSource();
    ambSrc.buffer = buf;
    ambSrc.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = "lowpass";
    ambFilter.frequency.value = 420;
    const ambGain = ctx.createGain();
    ambGain.gain.value = 0;
    ambSrc.connect(ambFilter);
    ambFilter.connect(ambGain);
    ambGain.connect(master);
    ambSrc.start();
    this.ambFilter = ambFilter;
    this.ambGain = ambGain;

    // 2. Engine / turbine pitch oscillator
    const engOsc = ctx.createOscillator();
    engOsc.type = "sawtooth";
    engOsc.frequency.value = 60;
    const engFilter = ctx.createBiquadFilter();
    engFilter.type = "lowpass";
    engFilter.frequency.value = 260;
    const engGain = ctx.createGain();
    engGain.gain.value = 0;
    engOsc.connect(engFilter);
    engFilter.connect(engGain);
    engGain.connect(master);
    engOsc.start();
    this.engOsc = engOsc;
    this.engFilter = engFilter;
    this.engGain = engGain;

    // 3. Jet / hydrofoil afterburner roar loop
    const jetSrc = ctx.createBufferSource();
    jetSrc.buffer = buf;
    jetSrc.loop = true;
    const jetFilter = ctx.createBiquadFilter();
    jetFilter.type = "bandpass";
    jetFilter.frequency.value = 700;
    jetFilter.Q.value = 0.7;
    const jetGain = ctx.createGain();
    jetGain.gain.value = 0;
    jetSrc.connect(jetFilter);
    jetFilter.connect(jetGain);
    jetGain.connect(master);
    jetSrc.start();
    this.jetFilter = jetFilter;
    this.jetGain = jetGain;

    // 4. Helicopter rotor chop (LFO-modulated low thump)
    const rotorSrc = ctx.createBufferSource();
    rotorSrc.buffer = buf;
    rotorSrc.loop = true;
    const rotorFilter = ctx.createBiquadFilter();
    rotorFilter.type = "lowpass";
    rotorFilter.frequency.value = 220;
    const rotorLfo = ctx.createOscillator();
    rotorLfo.frequency.value = 14;
    const rotorLfoGain = ctx.createGain();
    rotorLfoGain.gain.value = 0.08;
    const rotorGain = ctx.createGain();
    rotorGain.gain.value = 0;
    rotorLfo.connect(rotorLfoGain);
    rotorLfoGain.connect(rotorGain.gain);
    rotorSrc.connect(rotorFilter);
    rotorFilter.connect(rotorGain);
    rotorGain.connect(master);
    rotorSrc.start();
    rotorLfo.start();
    this.rotorGain = rotorGain;
    this.rotorLfoGain = rotorLfoGain;
  }

  public unlock() {
    this.ensureContext();
  }

  public isMuted() {
    return this.muted;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public getVolume() {
    return this.volume;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx && !this.muted) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    dur: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private playNoise(
    filterType: BiquadFilterType,
    freqStart: number,
    freqEnd: number,
    dur: number,
    gainPeak: number,
    q = 1,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx || !this.master || !this.noiseBuf || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainPeak, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0, Math.random() * 0.8);
    src.stop(t0 + dur + 0.02);
  }

  public gunshot(kind: WeaponKind, vol = 1) {
    const v = Math.max(0.04, Math.min(1, vol));
    switch (kind) {
      case "ar":
        this.playNoise("bandpass", 2200, 520, 0.14, 0.36 * v, 0.8);
        this.playTone(170, 52, 0.11, "triangle", 0.32 * v);
        break;
      case "smg":
        this.playNoise("bandpass", 3100, 900, 0.08, 0.26 * v, 1.1);
        this.playTone(230, 85, 0.06, "square", 0.16 * v);
        break;
      case "shotgun":
        this.playNoise("lowpass", 3400, 260, 0.28, 0.56 * v, 0.7);
        this.playTone(135, 34, 0.22, "sine", 0.48 * v);
        break;
      case "burst":
        this.playNoise("bandpass", 2600, 720, 0.1, 0.3 * v, 1.0);
        this.playTone(210, 70, 0.08, "sawtooth", 0.2 * v);
        break;
      case "handcannon":
        this.playNoise("lowpass", 3600, 380, 0.22, 0.48 * v, 0.9);
        this.playTone(260, 48, 0.18, "sawtooth", 0.4 * v);
        break;
      case "dmr":
        this.playNoise("bandpass", 3200, 600, 0.18, 0.38 * v, 0.85);
        this.playTone(290, 58, 0.14, "triangle", 0.32 * v);
        break;
      case "sniper":
        this.playNoise("lowpass", 4600, 220, 0.38, 0.58 * v, 0.6);
        this.playTone(240, 32, 0.3, "sawtooth", 0.46 * v);
        break;
      case "rpg":
        this.playNoise("lowpass", 1800, 140, 0.42, 0.55 * v, 0.65);
        this.playTone(150, 42, 0.35, "sawtooth", 0.42 * v);
        break;
      case "railgun":
        this.playNoise("bandpass", 4800, 900, 0.25, 0.44 * v, 1.2);
        this.playTone(980, 140, 0.26, "sine", 0.45 * v);
        break;
      case "grapple":
        this.playNoise("highpass", 1600, 3200, 0.14, 0.32 * v, 0.9);
        this.playTone(420, 960, 0.12, "triangle", 0.28 * v);
        break;
      case "katana":
        this.playNoise("highpass", 2400, 5200, 0.16, 0.38 * v, 1.1);
        this.playTone(880, 260, 0.14, "triangle", 0.32 * v);
        break;
      case "swarm":
        this.playNoise("lowpass", 2200, 320, 0.28, 0.48 * v, 0.75);
        this.playTone(210, 75, 0.22, "sawtooth", 0.34 * v);
        break;
      case "blackhole":
        this.playNoise("lowpass", 1200, 90, 0.45, 0.55 * v, 0.6);
        this.playTone(140, 36, 0.42, "sine", 0.48 * v);
        break;
      case "omegaLaser":
        this.playNoise("bandpass", 5200, 1400, 0.28, 0.48 * v, 1.3);
        this.playTone(1240, 220, 0.28, "sine", 0.48 * v);
        break;
    }
  }

  public distantShot(dist: number) {
    if (this.muted || dist > 125) return;
    const now = performance.now();
    if (now - this.lastDistantShotAt < 55) return;
    this.lastDistantShotAt = now;
    const att = Math.max(0.03, (1 - dist / 125) ** 1.6 * 0.42);
    this.playNoise("bandpass", 1500, 420, 0.12, att, 0.9);
    this.playTone(130, 48, 0.09, "triangle", att * 0.7);
  }

  public emptyClick() {
    this.playTone(1100, 750, 0.035, "square", 0.08);
  }

  public reload() {
    this.playTone(540, 290, 0.07, "triangle", 0.14, 0);
    this.playTone(420, 780, 0.08, "triangle", 0.15, 0.14);
  }

  public weaponSwitch() {
    this.playTone(480, 720, 0.045, "triangle", 0.1);
  }

  public supplyDropSignal() {
    this.playTone(520, 780, 0.12, "triangle", 0.16, 0);
    this.playTone(780, 1040, 0.16, "triangle", 0.16, 0.11);
  }

  public hitmarker(headshot = false) {
    if (headshot) {
      this.playTone(2450, 1750, 0.06, "sine", 0.24);
      this.playTone(3100, 2200, 0.06, "triangle", 0.18, 0.035);
    } else {
      this.playTone(1750, 1150, 0.05, "sine", 0.18);
    }
  }

  public killChime() {
    this.playTone(587.3, 587.3, 0.1, "triangle", 0.2, 0);
    this.playTone(880, 880, 0.18, "triangle", 0.22, 0.075);
  }

  public streakChime(streak: number) {
    const mult = 1 + Math.min(streak - 2, 4) * 0.1;
    this.playTone(523.25 * mult, 523.25 * mult, 0.09, "triangle", 0.22, 0);
    this.playTone(659.25 * mult, 659.25 * mult, 0.1, "triangle", 0.24, 0.07);
    this.playTone(1046.5 * mult, 1046.5 * mult, 0.22, "sine", 0.26, 0.14);
  }

  public bossAlert() {
    this.playTone(220, 196, 0.18, "sawtooth", 0.24, 0);
    this.playTone(440, 587.3, 0.26, "triangle", 0.26, 0.11);
    this.playTone(880, 1174.6, 0.34, "sine", 0.24, 0.22);
  }

  public vehicleExplode(dist = 0) {
    if (this.muted || dist > 260) return;
    const att = Math.max(0.08, 1 - dist / 260);
    this.playNoise("lowpass", 1400, 110, 0.55, 0.52 * att, 0.8);
    this.playTone(110, 26, 0.48, "sawtooth", 0.45 * att);
  }

  public hurt(shielded: boolean) {
    if (shielded) {
      this.playTone(1450, 520, 0.12, "sine", 0.22);
      this.playNoise("highpass", 2200, 1200, 0.08, 0.15, 1.2);
    } else {
      this.playTone(145, 48, 0.15, "sawtooth", 0.3);
      this.playNoise("lowpass", 650, 180, 0.14, 0.22);
    }
  }

  public chestOpen() {
    this.playTone(392, 523.25, 0.11, "triangle", 0.18, 0);
    this.playTone(523.25, 659.25, 0.11, "triangle", 0.18, 0.07);
    this.playTone(659.25, 987.77, 0.22, "sine", 0.22, 0.14);
  }

  public consumableStart(kind: "shield" | "med") {
    if (kind === "shield") {
      this.playTone(360, 640, 0.18, "sine", 0.14, 0);
      this.playTone(460, 820, 0.18, "sine", 0.14, 0.22);
    } else {
      this.playNoise("bandpass", 1800, 2800, 0.16, 0.12, 2);
      this.playTone(300, 420, 0.14, "triangle", 0.12);
    }
  }

  public consumableDone(kind: "shield" | "med") {
    if (kind === "shield") {
      this.playTone(523, 1046, 0.22, "sine", 0.2);
    } else {
      this.playTone(440, 660, 0.12, "triangle", 0.18, 0);
      this.playTone(660, 880, 0.18, "triangle", 0.2, 0.09);
    }
  }

  public footstep(surface: "land" | "water" | "metal", sprint: boolean) {
    const v = sprint ? 1 : 0.72;
    if (surface === "water") {
      this.playNoise("bandpass", 1400, 480, 0.12, 0.14 * v, 1.2);
      this.playTone(220, 110, 0.07, "sine", 0.07 * v);
    } else if (surface === "metal") {
      this.playTone(320 + Math.random() * 50, 140, 0.06, "triangle", 0.1 * v);
      this.playNoise("bandpass", 1900, 900, 0.045, 0.07 * v, 2.2);
    } else {
      this.playNoise("lowpass", 620, 220, 0.065, 0.09 * v, 0.8);
      this.playTone(110 + Math.random() * 20, 55, 0.05, "sine", 0.08 * v);
    }
  }

  public jump() {
    this.playTone(150, 320, 0.11, "sine", 0.12);
  }

  public land(impact = 10) {
    const scale = Math.min(1, Math.max(0.25, impact / 18));
    this.playTone(110, 40, 0.12, "sine", 0.18 * scale);
    this.playNoise("lowpass", 520, 140, 0.1, 0.14 * scale);
  }

  public launchPad() {
    this.playTone(190, 960, 0.34, "sawtooth", 0.22);
    this.playNoise("bandpass", 700, 2600, 0.36, 0.22, 0.8);
  }

  public gliderDeploy() {
    this.playNoise("lowpass", 1800, 380, 0.24, 0.2, 0.6);
  }

  public busDrop() {
    this.playTone(220, 165, 0.22, "sawtooth", 0.18, 0);
    this.playNoise("lowpass", 1200, 340, 0.35, 0.22, 0.6, 0.05);
  }

  public cloak(on: boolean) {
    if (on) {
      this.playTone(920, 260, 0.24, "sine", 0.2);
      this.playNoise("bandpass", 2800, 900, 0.22, 0.14);
    } else {
      this.playTone(280, 880, 0.2, "sine", 0.2);
    }
  }

  public ironManPower(on = true) {
    this.playTone(on ? 360 : 580, on ? 780 : 320, 0.16, "triangle", 0.2);
  }

  public vehicleMount(kind: "car" | "tank" | "hydrofoil" | "ironman" | "jet" | "heli" | "sub" | "ship" | "train" | "transit") {
    switch (kind) {
      case "car":
        this.playTone(85, 190, 0.22, "sawtooth", 0.18);
        break;
      case "tank":
        this.playTone(180, 72, 0.14, "square", 0.2, 0);
        this.playTone(54, 118, 0.3, "sawtooth", 0.24, 0.06);
        break;
      case "hydrofoil":
        this.playTone(160, 520, 0.28, "triangle", 0.2);
        this.playNoise("bandpass", 900, 2200, 0.22, 0.14);
        break;
      case "jet":
        this.playTone(220, 640, 0.32, "sawtooth", 0.2);
        break;
      case "heli":
        this.playTone(90, 210, 0.28, "triangle", 0.18);
        break;
      case "sub":
        this.playTone(680, 680, 0.22, "sine", 0.18, 0);
        this.playTone(120, 70, 0.2, "triangle", 0.16, 0.08);
        break;
      case "ship":
        this.playTone(118, 112, 0.45, "sawtooth", 0.22);
        break;
      case "ironman":
        this.playTone(220, 880, 0.28, "sawtooth", 0.22, 0);
        this.playTone(440, 1180, 0.24, "sine", 0.18, 0.06);
        break;
      default:
        this.playTone(320, 480, 0.14, "sine", 0.14);
        break;
    }
  }

  public tankFire(dist = 0) {
    if (dist > 260) return;
    const att = dist <= 0 ? 1 : Math.max(0.08, 1 - dist / 260);
    this.playTone(155, 28, 0.34, "sawtooth", 0.52 * att);
    this.playNoise("lowpass", 2800, 140, 0.44, 0.58 * att, 0.65);
  }

  public missileLaunch() {
    this.playNoise("bandpass", 1800, 420, 0.32, 0.3, 0.7);
    this.playTone(260, 75, 0.24, "sawtooth", 0.24);
  }

  public dynamitePlace() {
    this.playTone(260, 110, 0.08, "triangle", 0.22);
    this.playNoise("bandpass", 3200, 1400, 0.16, 0.14, 1.8, 0.03);
  }

  public explosion(scale: "missile" | "nuke" | "dynamite", dist = 0) {
    const maxDist = scale === "nuke" ? 1200 : scale === "dynamite" ? 950 : 350;
    if (dist > maxDist) return;
    const att = Math.max(0.08, 1 - dist / maxDist);
    if (scale === "nuke") {
      this.playTone(105, 22, 0.95, "sine", 0.65 * att);
      this.playNoise("lowpass", 2200, 95, 1.35, 0.7 * att, 0.6);
    } else if (scale === "dynamite") {
      this.playTone(92, 18, 0.85, "sawtooth", 0.62 * att);
      this.playTone(130, 24, 0.75, "sine", 0.65 * att);
      this.playNoise("lowpass", 2600, 85, 1.15, 0.68 * att, 0.55);
    } else {
      this.playTone(145, 28, 0.45, "sine", 0.48 * att);
      this.playNoise("lowpass", 2400, 140, 0.58, 0.5 * att, 0.7);
    }
  }

  public sonicBoom() {
    const now = performance.now();
    if (now - this.lastSonicBoomAt < 900) return;
    this.lastSonicBoomAt = now;
    this.playTone(180, 28, 0.42, "sawtooth", 0.45);
    this.playNoise("lowpass", 3800, 180, 0.48, 0.55, 0.5);
    this.playNoise("bandpass", 2400, 600, 0.14, 0.35, 1.0, 0.06);
  }

  public stormWarning() {
    this.playTone(440, 330, 0.24, "sawtooth", 0.14, 0);
    this.playTone(440, 330, 0.24, "sawtooth", 0.14, 0.28);
  }

  public stormTick() {
    this.playTone(110, 75, 0.16, "sawtooth", 0.12);
  }

  public uiClick() {
    this.playTone(720, 960, 0.045, "sine", 0.12);
  }

  public matchResult(won: boolean) {
    if (won) {
      this.playTone(523.25, 523.25, 0.16, "triangle", 0.24, 0);
      this.playTone(659.25, 659.25, 0.16, "triangle", 0.24, 0.14);
      this.playTone(783.99, 783.99, 0.16, "triangle", 0.24, 0.28);
      this.playTone(1046.5, 1046.5, 0.48, "triangle", 0.28, 0.42);
    } else {
      this.playTone(392, 349, 0.22, "sawtooth", 0.18, 0);
      this.playTone(311, 247, 0.42, "sawtooth", 0.2, 0.22);
    }
  }

  public updateContinuous(st: ContinuousAudioState) {
    if (!this.ctx || !this.ambGain || !this.ambFilter || !this.engGain || !this.engOsc || !this.engFilter || !this.jetGain || !this.jetFilter || !this.rotorGain || !this.rotorLfoGain) {
      return;
    }
    const t = this.ctx.currentTime;
    const tau = 0.08;

    const supersonic =
      st.active &&
      (st.mode === "hydrofoil" || st.mode === "jet" || st.mode === "sub" || st.mode === "ironman") &&
      Math.abs(st.speed) >= 343;
    if (supersonic && !this.wasSupersonic) {
      this.sonicBoom();
    }
    this.wasSupersonic = supersonic;

    if (!st.active || st.mode === "menu" || this.muted) {
      this.ambGain.gain.setTargetAtTime(0, t, tau);
      this.engGain.gain.setTargetAtTime(0, t, tau);
      this.jetGain.gain.setTargetAtTime(0, t, tau);
      this.rotorGain.gain.setTargetAtTime(0, t, tau);
      this.rotorLfoGain.gain.setTargetAtTime(0, t, tau);
      return;
    }

    const sp = Math.abs(st.speed);
    let ambG = st.naval ? 0.045 : 0.028;
    let ambF = st.naval ? 360 : 280;
    let engG = 0;
    let engFreq = 60;
    let engF = 240;
    let jetG = 0;
    let jetF = 700;
    let rotG = 0;

    switch (st.mode) {
      case "bus":
        engG = 0.07;
        engFreq = 72;
        engF = 260;
        ambG = 0.09;
        ambF = 650;
        break;
      case "dive":
        ambG = 0.16;
        ambF = 1150;
        break;
      case "glide":
        ambG = 0.095;
        ambF = 620;
        break;
      case "jetpack":
        engG = 0.055 + Math.min(sp / 50, 1) * 0.05;
        engFreq = 108 + Math.min(sp, 50) * 1.6;
        engF = 400 + sp * 6;
        jetG = 0.075 + Math.min(sp / 50, 1) * 0.095;
        jetF = 660 + sp * 14;
        ambG = 0.065;
        ambF = 720;
        break;
      case "car":
      case "busRide":
        engG = 0.06 + Math.min(sp / 40, 1) * 0.08;
        engFreq = 48 + Math.min(sp, 50) * 2.1;
        engF = 240 + sp * 7;
        ambG = 0.04 + Math.min(sp / 45, 0.06);
        ambF = 420 + sp * 12;
        break;
      case "tank":
        engG = 0.09 + Math.min(sp / 24, 1) * 0.08;
        engFreq = 36 + Math.min(sp, 28) * 1.9;
        engF = 165 + sp * 5.5;
        ambG = 0.045;
        ambF = 340 + sp * 8;
        break;
      case "train":
        engG = 0.07;
        engFreq = 128;
        engF = 480;
        ambG = 0.06;
        ambF = 700;
        break;
      case "ship":
        engG = 0.075 + Math.min(sp / 70, 1) * 0.06;
        engFreq = 40 + sp * 0.7;
        engF = 190 + sp * 3;
        ambG = 0.065;
        ambF = 480;
        break;
      case "sub":
        engG = 0.08 + Math.min(sp / 420, 1) * 0.08;
        engFreq = 58 + Math.min(sp, 420) * 0.42;
        engF = 260 + Math.min(sp, 420) * 1.6;
        jetG = sp > 120 ? Math.min(0.14, (sp - 120) / 1800) : 0;
        jetF = 480 + Math.min(sp, 420) * 1.5;
        ambG = 0.04;
        ambF = 320;
        break;
      case "heli":
        rotG = 0.11;
        engG = 0.045;
        engFreq = 110;
        engF = 340;
        ambG = 0.07;
        ambF = 550;
        break;
      case "jet":
        engG = 0.07 + Math.min(sp / 420, 1) * 0.09;
        engFreq = 115 + Math.min(sp, 420) * 0.65;
        engF = 440 + Math.min(sp, 420) * 2.5;
        jetG = 0.05 + (st.afterburner ? 0.14 : 0) + Math.min(sp / 420, 1) * 0.08;
        jetF = 720 + Math.min(sp, 420) * 4.2;
        ambG = 0.07 + Math.min(sp / 420, 0.09);
        ambF = 850 + sp * 2;
        break;
      case "hydrofoil": {
        const mach = sp / 343;
        engG = 0.065 + Math.min(mach / 8, 1) * 0.085;
        engFreq = 78 + Math.min(sp, 200) * 0.75 + Math.min(mach, 30) * 9;
        engF = 320 + Math.min(sp, 1000) * 1.4;
        jetG = st.afterburner || st.airborne ? 0.055 + Math.min(mach / 20, 1) * 0.15 : Math.min(sp / 120, 0.045);
        jetF = 620 + Math.min(mach, 30) * 90;
        ambG = st.airborne ? 0.08 + Math.min(mach / 30, 0.09) : 0.055;
        ambF = st.airborne ? 900 + Math.min(mach, 30) * 50 : 480;
        break;
      }
      case "ironman": {
        const mach = sp / 343;
        engG = 0.055 + Math.min(mach / 8, 1) * 0.08;
        engFreq = 95 + Math.min(sp, 60) * 1.4 + Math.min(mach, 40) * 11;
        engF = 380 + Math.min(sp, 1000) * 1.5;
        jetG = st.afterburner || mach >= 1 ? 0.075 + Math.min(mach / 25, 1) * 0.15 : Math.min(sp / 40, 0.045);
        jetF = 680 + Math.min(mach, 40) * 95;
        ambG = 0.065 + Math.min(mach / 40, 0.08);
        ambF = 750 + Math.min(mach, 40) * 55;
        break;
      }
      default:
        break;
    }

    this.ambGain.gain.setTargetAtTime(ambG, t, tau);
    this.ambFilter.frequency.setTargetAtTime(ambF, t, tau);
    this.engGain.gain.setTargetAtTime(engG, t, tau);
    this.engOsc.frequency.setTargetAtTime(engFreq, t, tau);
    this.engFilter.frequency.setTargetAtTime(engF, t, tau);
    this.jetGain.gain.setTargetAtTime(jetG, t, tau);
    this.jetFilter.frequency.setTargetAtTime(jetF, t, tau);
    this.rotorGain.gain.setTargetAtTime(rotG, t, tau);
    this.rotorLfoGain.gain.setTargetAtTime(rotG * 0.65, t, tau);
  }
}

export const sound = new SoundEngine();
