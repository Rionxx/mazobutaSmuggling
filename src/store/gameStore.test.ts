/**
 * 対応: FR-06 / FR-08 / FR-19
 *
 * store は core の薄いラッパでしかないことを検証する。
 * 「UI の経路を通した結果」と「core を直接呼んだ結果」が完全一致すること、
 * 無効なコールが store を経由しても拒否されることを確認する。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { doubt, pass, revealToInspector, submitSmuggle } from '../core/game';
import { availableCalls, penaltyFor } from '../core/rules';
import { unwrap, withAccounts } from '../core/testHelpers';
import type { GameState } from '../core/types';
import { useGameStore } from './gameStore';

const reset = () => useGameStore.getState().goTitle();
const store = () => useGameStore.getState();
const current = (): GameState => {
  const s = store().state;
  if (s === null) throw new Error('state is null');
  return s;
};

/** store 経由で inspect フェーズまで進める。 */
function driveToInspect(amount: number): void {
  store().start(10);
  store().submitSmuggle(amount);
  store().reveal();
}

describe('store は core の薄いラッパである', () => {
  beforeEach(reset);

  it('ダウトの結果が core を直接呼んだ結果と一致する', () => {
    driveToInspect(100_000_000);
    const beforeStore = current();

    store().doubt(100_000_000);
    const viaStore = current();

    const viaCore = unwrap(doubt(beforeStore, 100_000_000));
    expect(viaStore).toEqual(viaCore);
  });

  it('パスの結果が core を直接呼んだ結果と一致する', () => {
    driveToInspect(25_000_000);
    const beforeStore = current();

    store().pass();
    expect(current()).toEqual(unwrap(pass(beforeStore)));
  });

  it('密輸提出と受け渡しも core と一致する', () => {
    store().start(10);
    const g = current();
    store().submitSmuggle(25_000_000);
    expect(current()).toEqual(unwrap(submitSmuggle(g, 25_000_000)));
    const h = current();
    store().reveal();
    expect(current()).toEqual(unwrap(revealToInspector(h)));
  });

  it('ペナルティ額が core の penaltyFor と一致する', () => {
    driveToInspect(50_000_000);
    store().doubt(100_000_000);
    const r = current().lastResult;
    // ペナルティは密輸額 5000万 の 50%
    expect(r?.penaltyRequested).toBe(penaltyFor(50_000_000));
    expect(r?.penaltyPaid).toBe(25_000_000);
  });
});

describe('FR-06 / FR-19 無効なコールは store を経由しても通らない', () => {
  beforeEach(reset);

  it('AC-06-6: 上限を超えるコールは拒否され、state が変化しない', () => {
    store().start(10);
    // 査察官 P2 の自国口座を 3000万に（上限 6000万 → 1億コールは無効）
    useGameStore.setState({ state: withAccounts(current(), { P2: { home: 30_000_000 } }) });
    store().submitSmuggle(25_000_000);
    store().reveal();

    const before = current();
    store().doubt(100_000_000);

    expect(store().error?.code).toBe('CALL_NOT_AVAILABLE');
    expect(current()).toEqual(before); // state は 1匹も動いていない
    expect(current().phase).toBe('inspect');
  });

  it('有効なコールは通る', () => {
    store().start(10);
    useGameStore.setState({ state: withAccounts(current(), { P2: { home: 30_000_000 } }) });
    store().submitSmuggle(25_000_000);
    store().reveal();

    store().doubt(50_000_000);
    expect(store().error).toBeNull();
    expect(current().phase).toBe('result');
  });

  it('AC-19-1: 有効なコールが無いとき chooseDoubt は state を進めない', () => {
    store().start(10);
    useGameStore.setState({ state: withAccounts(current(), { P2: { home: 12_000_000 } }) });
    store().submitSmuggle(25_000_000);
    store().reveal();

    expect(availableCalls(current()).every((c) => !c.enabled)).toBe(true);

    store().chooseDoubt();
    expect(store().error?.code).toBe('CALL_NOT_AVAILABLE');
    expect(current().phase).toBe('inspect');
  });
});

describe('UI が参照する availableCalls の非活性判定', () => {
  beforeEach(reset);

  it('低残高では選択肢が段階的に無効化される', () => {
    store().start(10);
    const cases: ReadonlyArray<readonly [number, readonly boolean[]]> = [
      [1_000_000_000, [true, true, true]],
      [100_000_000, [true, true, true]],
      [50_000_000, [true, true, true]],
      [49_999_999, [true, true, false]],
      [25_000_000, [true, true, false]],
      [24_999_999, [true, false, false]],
      [12_500_000, [true, false, false]],
      [12_499_999, [false, false, false]],
      [0, [false, false, false]],
    ];
    for (const [home, expected] of cases) {
      const s = withAccounts(current(), { P2: { home } });
      expect(availableCalls(s).map((c) => c.enabled)).toEqual([...expected]);
    }
  });
});

describe('画面遷移', () => {
  beforeEach(reset);

  it('start で game 画面へ、goTitle で state が破棄される', () => {
    expect(store().screen).toBe('title');
    store().goSetup('pvp');
    expect(store().screen).toBe('setup');
    store().start(15);
    expect(store().screen).toBe('game');
    expect(current().totalRounds).toBe(30);
    store().goTitle();
    expect(store().screen).toBe('title');
    expect(store().state).toBeNull();
  });

  it('不正なターン数は error に載り、ゲームは始まらない', () => {
    // 型上は通らないが、UI のバグを想定して実行時にも守られていることを確認する
    (store().start as (n: number) => void)(12);
    expect(store().error?.code).toBe('INVALID_ROUNDS');
    expect(store().state).toBeNull();
  });
});
