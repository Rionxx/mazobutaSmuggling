/**
 * BGM の音楽理論まわり。**純粋関数のみ**で、Web Audio に依存しない。
 *
 * 調は **A フリジアン**（A B♭ C D E F G）。
 * 第2音が半音（♭2）なので、短調よりさらに不穏で異国的に響く。
 * 「密輸」「国境」「疑心」という題材に合わせてこの旋法を選んだ。
 */

export const A4_HZ = 440;
export const A4_MIDI = 69;

/** MIDI ノート番号 → 周波数（Hz） */
export function midiToFreq(midi: number): number {
  return A4_HZ * 2 ** ((midi - A4_MIDI) / 12);
}

/** A フリジアンの音程（根音からの半音数） */
export const PHRYGIAN: readonly number[] = [0, 1, 3, 5, 7, 8, 10];

/** 旋律の根音 = A3 */
export const ROOT_MIDI = 57;

/** ドローン（持続低音）: A1 と、その完全5度上の E2 */
export const DRONE_MIDI: readonly number[] = [33, 40];

/**
 * 音階の度数（0 が根音、7 で1オクターブ上）を MIDI ノート番号へ。
 * 負の度数や 7 以上も、オクターブをまたいで正しく扱う。
 */
export function degreeToMidi(degree: number, rootMidi: number = ROOT_MIDI): number {
  const octave = Math.floor(degree / PHRYGIAN.length);
  const index = ((degree % PHRYGIAN.length) + PHRYGIAN.length) % PHRYGIAN.length;
  const semitone = PHRYGIAN[index];
  if (semitone === undefined) throw new Error('theory: 音階の参照に失敗しました');
  return rootMidi + octave * 12 + semitone;
}

export function degreeToFreq(degree: number, rootMidi: number = ROOT_MIDI): number {
  return midiToFreq(degreeToMidi(degree, rootMidi));
}

/** 旋律が動ける範囲（度数） */
export const MELODY_MIN_DEGREE = 0;
export const MELODY_MAX_DEGREE = 11;

export type Rng = () => number;

/**
 * 次の音を選ぶ。
 *
 * ミステリアスに聞かせるため:
 * - 順次進行（±1〜2度）を多くして、旋律が漂うようにする
 * - たまに跳躍を混ぜて意外性を出す
 * - 同じ音の連続は避ける（止まって聞こえるため）
 */
export function pickNextDegree(prev: number, rng: Rng): number {
  const roll = rng();
  let step: number;
  if (roll < 0.55) {
    // 順次進行
    step = rng() < 0.5 ? -1 : 1;
  } else if (roll < 0.85) {
    // 3度の動き
    step = rng() < 0.5 ? -2 : 2;
  } else {
    // 跳躍
    step = rng() < 0.5 ? -4 : 4;
  }

  let next = prev + step;
  if (next < MELODY_MIN_DEGREE) next = prev + Math.abs(step);
  if (next > MELODY_MAX_DEGREE) next = prev - Math.abs(step);

  // それでも範囲外なら折り返す
  if (next < MELODY_MIN_DEGREE || next > MELODY_MAX_DEGREE) {
    next = Math.min(MELODY_MAX_DEGREE, Math.max(MELODY_MIN_DEGREE, prev));
  }
  return next === prev ? clampDegree(prev + 1) : next;
}

export function clampDegree(degree: number): number {
  return Math.min(MELODY_MAX_DEGREE, Math.max(MELODY_MIN_DEGREE, degree));
}

/**
 * 音を鳴らすかどうか。テンポより疎にすることで「間」が生まれ、
 * 音数を詰めるより不穏に聞こえる。緊張度が上がるほど密になる。
 */
export function shouldPlayNote(intensity: number, rng: Rng): boolean {
  const density = 0.35 + clampIntensity(intensity) * 0.3;
  return rng() < density;
}

/** 鐘（高音の余韻）を鳴らすか。まれに鳴るほうが効く。 */
export function shouldPlayBell(intensity: number, rng: Rng): boolean {
  return rng() < 0.06 + clampIntensity(intensity) * 0.12;
}

export function clampIntensity(intensity: number): number {
  if (!Number.isFinite(intensity)) return 0;
  return Math.min(1, Math.max(0, intensity));
}

/** 1拍の秒数。緊張度が上がるとわずかに速くなる。 */
export function beatSeconds(intensity: number): number {
  const bpm = 52 + clampIntensity(intensity) * 14;
  return 60 / bpm;
}

/** 緊張度に応じたローパスの遮断周波数。上がるほど音が開けて張り詰める。 */
export function filterCutoff(intensity: number): number {
  return 420 + clampIntensity(intensity) * 1600;
}

/** 決定的な擬似乱数（テスト用・演出の再現用） */
export function makeRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) >>> 0;
    return s / 0x1_0000_0000;
  };
}
