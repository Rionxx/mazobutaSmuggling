/**
 * ミステリアス系 BGM のエンジン。
 *
 * 音源ファイルを持たず、**Web Audio API で毎回その場で合成する**。
 * 完全オリジナルなので権利の問題がなく、バンドルサイズも増えない。
 *
 * 構成:
 * - ドローン: A1 + E2 の持続低音。ゆっくり揺れるフィルタを通す
 * - 旋律: A フリジアンの疎な単音。長い減衰でにじませる
 * - 鐘: まれに鳴る高音。長い余韻で空間を作る
 * - 空気: ごく小さい帯域制限ノイズ
 * - 残響: フィードバックディレイで代用（インパルス応答を持たないため）
 *
 * ブラウザの自動再生制限があるため、**ユーザー操作のあとでしか鳴らせない**。
 * start() は必ずユーザー操作起点で呼ぶこと。
 */

import {
  DRONE_MIDI,
  beatSeconds,
  clampIntensity,
  degreeToFreq,
  filterCutoff,
  makeRng,
  midiToFreq,
  pickNextDegree,
  shouldPlayBell,
  shouldPlayNote,
  type Rng,
} from './theory';

/** スケジューラが先読みする時間（秒） */
const LOOKAHEAD_SEC = 0.6;
/** スケジューラの起動間隔（ミリ秒） */
const TICK_MS = 140;

type Ctx = AudioContext;

export class Bgm {
  private ctx: Ctx | null = null;
  private master: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private droneGain: GainNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private noiseSource: AudioBufferSourceNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private nextNoteTime = 0;
  private degree = 0;
  private rng: Rng = makeRng(Date.now() & 0xffff);

  private volume = 0.45;
  private intensity = 0;
  private running = false;

  get isRunning(): boolean {
    return this.running;
  }

  /** 対応していない環境（テスト・古いブラウザ）では false を返す。 */
  static isSupported(): boolean {
    return typeof window !== 'undefined' && 'AudioContext' in window;
  }

  /** ユーザー操作のあとで呼ぶこと。 */
  start(): void {
    if (this.running) return;
    if (!Bgm.isSupported()) return;

    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const ctx = this.ctx;

    // 残響代わりのフィードバックディレイ
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.42;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const wet = ctx.createGain();
    wet.gain.value = 0.3;

    this.master = ctx.createGain();
    this.master.gain.value = 0;

    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = filterCutoff(this.intensity);
    this.filter.Q.value = 1.2;

    this.filter.connect(this.master);
    this.filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(this.master);
    this.master.connect(ctx.destination);

    this.startDrone();
    this.startAir();

    // 無音から静かに立ち上げる
    this.master.gain.setValueAtTime(0, ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 2.5);

    this.nextNoteTime = ctx.currentTime + 0.2;
    this.running = true;
    this.timer = setInterval(() => this.schedule(), TICK_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    const ctx = this.ctx;
    const master = this.master;
    this.running = false;

    if (ctx === null || master === null) return;

    // 停止対象を退避してから参照を切る。
    // こうしないと、フェード待ちの間に start() が呼ばれた場合
    // （React StrictMode の二重マウントなど）、後片付けが
    // **新しく作られた AudioContext を壊してしまう**。
    const stopping = { ctx, oscs: this.droneOscs, noise: this.noiseSource };
    this.ctx = null;
    this.master = null;
    this.filter = null;
    this.droneGain = null;
    this.droneOscs = [];
    this.noiseSource = null;

    // 急に切らず、短くフェードしてから閉じる
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0, now + 0.6);

    setTimeout(() => {
      for (const osc of stopping.oscs) {
        try {
          osc.stop();
        } catch {
          /* 既に停止済み */
        }
      }
      try {
        stopping.noise?.stop();
      } catch {
        /* 既に停止済み */
      }
      void stopping.ctx.close();
    }, 700);
  }

  setVolume(volume: number): void {
    this.volume = Math.min(1, Math.max(0, volume));
    const ctx = this.ctx;
    if (ctx === null || this.master === null || !this.running) return;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.linearRampToValueAtTime(this.volume, ctx.currentTime + 0.3);
  }

  /** 0（静穏）〜 1（張り詰めた場面）。フィルタとテンポに効く。 */
  setIntensity(intensity: number): void {
    this.intensity = clampIntensity(intensity);
    const ctx = this.ctx;
    if (ctx === null || this.filter === null) return;
    this.filter.frequency.linearRampToValueAtTime(
      filterCutoff(this.intensity),
      ctx.currentTime + 1.2,
    );
    if (this.droneGain !== null) {
      this.droneGain.gain.linearRampToValueAtTime(
        0.09 + this.intensity * 0.05,
        ctx.currentTime + 1.2,
      );
    }
  }

  // --- 内部 ---

  private startDrone(): void {
    const ctx = this.ctx;
    if (ctx === null || this.filter === null) return;

    this.droneGain = ctx.createGain();
    this.droneGain.gain.value = 0.09;
    this.droneGain.connect(this.filter);

    for (const midi of DRONE_MIDI) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = midiToFreq(midi);

      // わずかにデチューンした2本目を重ねて、うねりを作る
      const detuned = ctx.createOscillator();
      detuned.type = 'sine';
      detuned.frequency.value = midiToFreq(midi);
      detuned.detune.value = 7;

      osc.connect(this.droneGain);
      detuned.connect(this.droneGain);
      osc.start();
      detuned.start();
      this.droneOscs.push(osc, detuned);
    }

    // ドローンのフィルタをゆっくり揺らす
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(this.filter.frequency);
    lfo.start();
    this.droneOscs.push(lfo);
  }

  /** ごく小さい空気音。無音の隙間を埋める。 */
  private startAir(): void {
    const ctx = this.ctx;
    if (ctx === null || this.filter === null) return;

    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 620;
    band.Q.value = 0.7;

    const gain = ctx.createGain();
    gain.gain.value = 0.012;

    source.connect(band);
    band.connect(gain);
    gain.connect(this.filter);
    source.start();
    this.noiseSource = source;
  }

  /** 先読みして音を予約する。 */
  private schedule(): void {
    const ctx = this.ctx;
    if (ctx === null || !this.running) return;

    const beat = beatSeconds(this.intensity);
    while (this.nextNoteTime < ctx.currentTime + LOOKAHEAD_SEC) {
      if (shouldPlayNote(this.intensity, this.rng)) {
        this.degree = pickNextDegree(this.degree, this.rng);
        this.playTone(degreeToFreq(this.degree), this.nextNoteTime, beat * 2.4, 0.075);
      }
      if (shouldPlayBell(this.intensity, this.rng)) {
        // 鐘は2オクターブ上から
        this.playBell(degreeToFreq(this.degree + 14), this.nextNoteTime + beat * 0.5);
      }
      this.nextNoteTime += beat * 2;
    }
  }

  private playTone(freq: number, at: number, duration: number, peak: number): void {
    const ctx = this.ctx;
    if (ctx === null || this.filter === null) return;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;

    // わずかなビブラートで、機械的に聞こえないようにする
    const vibrato = ctx.createOscillator();
    vibrato.frequency.value = 4.6;
    const vibratoGain = ctx.createGain();
    vibratoGain.gain.value = 2.4;
    vibrato.connect(vibratoGain);
    vibratoGain.connect(osc.detune);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + duration * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);

    osc.connect(gain);
    gain.connect(this.filter);
    osc.start(at);
    osc.stop(at + duration + 0.05);
    vibrato.start(at);
    vibrato.stop(at + duration + 0.05);
  }

  private playBell(freq: number, at: number): void {
    const ctx = this.ctx;
    if (ctx === null || this.filter === null) return;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.05, at + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 3.4);

    osc.connect(gain);
    gain.connect(this.filter);
    osc.start(at);
    osc.stop(at + 3.5);
  }
}

/** アプリ全体で1つだけ使う。 */
export const bgm = new Bgm();
