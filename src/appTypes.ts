/**
 * アプリ全体で共有する軽量な型。
 * core / store / ui / theme のどれにも属さないため、依存の逆流を避けてここに置く。
 */

export type GameMode = 'pvp' | 'cpu' | 'online';
export type Screen = 'title' | 'names' | 'setup' | 'game' | 'tutorial' | 'room';
