/**
 * BGM の音楽理論・設定まわりのテスト。
 * Web Audio に依存しない純粋部分のみを検証する。
 */

import { describe, expect, it } from 'vitest';
import {
  DRONE_MIDI,
  MELODY_MAX_DEGREE,
  MELODY_MIN_DEGREE,
  PHRYGIAN,
  beatSeconds,
  clampIntensity,
  degreeToFreq,
  degreeToMidi,
  filterCutoff,
  makeRng,
  midiToFreq,
  pickNextDegree,
  shouldPlayBell,
  shouldPlayNote,
} from './theory';
import {
  DEFAULT_AUDIO_SETTINGS,
  clampVolume,
  parseAudioSettings,
} from './settings';
import { sceneIntensity } from './intensity';

describe('音程の計算', () => {
  it('A4 は 440Hz', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 6);
  });

  it('1オクターブ上は周波数が2倍', () => {
    expect(midiToFreq(81)).toBeCloseTo(880, 6);
    expect(midiToFreq(57)).toBeCloseTo(220, 6);
  });

  it('ドローンは A1 と E2（完全5度）', () => {
    expect(DRONE_MIDI).toEqual([33, 40]);
    const [low, high] = DRONE_MIDI;
    // 完全5度 = 7半音
    expect((high ?? 0) - (low ?? 0)).toBe(7);
  });
});

describe('A フリジアン音階', () => {
  it('第2音が半音（♭2）— これが不穏さの正体', () => {
    expect(PHRYGIAN[0]).toBe(0);
    expect(PHRYGIAN[1]).toBe(1);
  });

  it('7音でオクターブを構成する', () => {
    expect(PHRYGIAN).toHaveLength(7);
    expect(degreeToMidi(7)).toBe(degreeToMidi(0) + 12);
    expect(degreeToMidi(14)).toBe(degreeToMidi(0) + 24);
  });

  it('負の度数もオクターブ下として正しく扱う', () => {
    expect(degreeToMidi(-7)).toBe(degreeToMidi(0) - 12);
    expect(degreeToMidi(-1)).toBe(degreeToMidi(6) - 12);
  });

  it('生成される音はすべて音階に含まれる', () => {
    const root = degreeToMidi(0);
    for (let d = -14; d <= 21; d += 1) {
      const semitone = ((degreeToMidi(d) - root) % 12 + 12) % 12;
      expect(PHRYGIAN, `degree=${d}`).toContain(semitone);
    }
  });

  it('degreeToFreq は正の周波数を返す', () => {
    for (let d = 0; d <= MELODY_MAX_DEGREE; d += 1) {
      expect(degreeToFreq(d)).toBeGreaterThan(0);
    }
  });
});

describe('旋律の動き', () => {
  it('常に演奏可能な範囲に収まる', () => {
    const rng = makeRng(1234);
    let degree = 0;
    for (let i = 0; i < 5000; i += 1) {
      degree = pickNextDegree(degree, rng);
      expect(degree).toBeGreaterThanOrEqual(MELODY_MIN_DEGREE);
      expect(degree).toBeLessThanOrEqual(MELODY_MAX_DEGREE);
      expect(Number.isInteger(degree)).toBe(true);
    }
  });

  it('同じ音に留まらない（止まって聞こえないように）', () => {
    const rng = makeRng(99);
    let degree = 5;
    for (let i = 0; i < 500; i += 1) {
      const next = pickNextDegree(degree, rng);
      expect(next).not.toBe(degree);
      degree = next;
    }
  });

  it('順次進行が多く、跳躍は少ない（漂うような旋律になる）', () => {
    const rng = makeRng(2024);
    let degree = 5;
    let steps = 0;
    let leaps = 0;
    for (let i = 0; i < 2000; i += 1) {
      const next = pickNextDegree(degree, rng);
      const interval = Math.abs(next - degree);
      if (interval <= 2) steps += 1;
      else leaps += 1;
      degree = next;
    }
    expect(steps).toBeGreaterThan(leaps);
  });

  it('同じシードなら同じ旋律になる（決定的）', () => {
    const run = (seed: number) => {
      const rng = makeRng(seed);
      let d = 0;
      return Array.from({ length: 40 }, () => (d = pickNextDegree(d, rng)));
    };
    expect(run(7)).toEqual(run(7));
    expect(run(7)).not.toEqual(run(8));
  });
});

describe('音の疎密と緊張度', () => {
  it('緊張度が上がるほど音が密になる', () => {
    const count = (intensity: number) => {
      const rng = makeRng(555);
      let n = 0;
      for (let i = 0; i < 4000; i += 1) if (shouldPlayNote(intensity, rng)) n += 1;
      return n;
    };
    expect(count(1)).toBeGreaterThan(count(0));
  });

  it('鐘はまれにしか鳴らない', () => {
    const rng = makeRng(31);
    let n = 0;
    for (let i = 0; i < 4000; i += 1) if (shouldPlayBell(0, rng)) n += 1;
    expect(n / 4000).toBeLessThan(0.12);
  });

  it('緊張度が上がるとテンポが速くなり、フィルタが開く', () => {
    expect(beatSeconds(1)).toBeLessThan(beatSeconds(0));
    expect(filterCutoff(1)).toBeGreaterThan(filterCutoff(0));
  });

  it('緊張度は 0〜1 に丸められ、異常値でも壊れない', () => {
    expect(clampIntensity(-5)).toBe(0);
    expect(clampIntensity(9)).toBe(1);
    expect(clampIntensity(Number.NaN)).toBe(0);
    expect(clampIntensity(0.5)).toBe(0.5);
  });
});

describe('場面ごとの緊張度', () => {
  it('コール宣言の直前がいちばん張り詰める', () => {
    expect(sceneIntensity('game', 'call')).toBe(1);
    expect(sceneIntensity('game', 'call')).toBeGreaterThan(sceneIntensity('game', 'inspect'));
    expect(sceneIntensity('game', 'inspect')).toBeGreaterThan(sceneIntensity('game', 'smuggle'));
  });

  it('タイトルや設定画面では鳴りを抑える', () => {
    expect(sceneIntensity('title', null)).toBe(0);
    expect(sceneIntensity('setup', null)).toBe(0);
    expect(sceneIntensity('names', null)).toBe(0);
  });

  it('開封後は緊張が解ける', () => {
    expect(sceneIntensity('game', 'result')).toBeLessThan(sceneIntensity('game', 'inspect'));
    expect(sceneIntensity('game', 'finished')).toBeLessThan(sceneIntensity('game', 'result'));
  });

  it('すべての画面と局面で 0〜1 に収まる', () => {
    const screens = ['title', 'names', 'setup', 'game', 'tutorial', 'room'] as const;
    const phases = [
      null,
      'setup',
      'smuggle',
      'handoff',
      'inspect',
      'call',
      'result',
      'finished',
    ] as const;
    for (const screen of screens) {
      for (const phase of phases) {
        const v = sceneIntensity(screen, phase);
        expect(v, `${screen}/${phase}`).toBeGreaterThanOrEqual(0);
        expect(v, `${screen}/${phase}`).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('BGM の設定', () => {
  it('未保存なら既定値', () => {
    expect(parseAudioSettings(null)).toEqual(DEFAULT_AUDIO_SETTINGS);
  });

  it('壊れた JSON でも例外を投げず既定値に戻る', () => {
    for (const bad of ['', '{ broken', '[]', '"text"', 'null', '42']) {
      expect(parseAudioSettings(bad)).toEqual(DEFAULT_AUDIO_SETTINGS);
    }
  });

  it('保存した値を読み戻せる', () => {
    expect(parseAudioSettings(JSON.stringify({ enabled: false, volume: 0.2 }))).toEqual({
      enabled: false,
      volume: 0.2,
    });
  });

  it('音量は 0〜1 に丸められる', () => {
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(5)).toBe(1);
    expect(clampVolume(Number.NaN)).toBe(DEFAULT_AUDIO_SETTINGS.volume);
    expect(parseAudioSettings(JSON.stringify({ enabled: true, volume: 99 })).volume).toBe(1);
  });

  it('片方の項目が壊れていても、もう片方は活きる', () => {
    expect(parseAudioSettings(JSON.stringify({ enabled: false, volume: 'x' }))).toEqual({
      enabled: false,
      volume: DEFAULT_AUDIO_SETTINGS.volume,
    });
  });
});
