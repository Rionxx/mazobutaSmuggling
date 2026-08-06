/**
 * 初回導線用のフラグ。localStorage が使えない環境でも例外を投げない。
 */

const KEY = 'mazobuta.tutorialSeen';

export function hasSeenTutorial(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialSeen(): void {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // 保存できなくても遊べる。無視する。
  }
}
