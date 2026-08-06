/**
 * 対応: FR-21（問い詰め）の回帰テスト
 *
 * 【不具合①】回答したあと「話を打ち切る」を押しても抜けられなかった。
 * cancelInterrogation が `used ? 'answered' : 'idle'` を返していたため、
 * 一度でも回答すると必ず 'answered' に戻り、同じ画面から出られなくなっていた。
 *
 * 打ち切りは **必ず idle へ戻る** ことを固定する。
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_EXCHANGES } from '../interrogation/questions';
import { useGameStore } from './gameStore';

const store = () => useGameStore.getState();

function startInspectPhase(): void {
  store().goTitle();
  store().start(10);
  store().submitSmuggle(50_000_000);
  store().reveal();
}

/** 1往復ぶん会話する */
function converse(questionId = 'q-amount', answerId = 'a1'): void {
  store().beginInterrogation();
  store().askQuestion(questionId);
  store().answerQuestion(answerId);
}

describe('不具合①: 問い詰めたあと打ち切れない', () => {
  beforeEach(startInspectPhase);

  it('端末の受け渡し画面を経由しない（asking → answering → answered）', () => {
    store().beginInterrogation();
    expect(store().interrogation.stage).toBe('asking');

    store().askQuestion('q-amount');
    expect(store().interrogation.stage).toBe('answering');

    store().answerQuestion('a1');
    expect(store().interrogation.stage).toBe('answered');
  });

  it('回答前に打ち切ると idle に戻る', () => {
    store().beginInterrogation();
    expect(store().interrogation.stage).toBe('asking');

    store().cancelInterrogation();
    expect(store().interrogation.stage).toBe('idle');
  });

  it('【回帰】回答した「あと」でも打ち切ると idle に戻る', () => {
    converse();
    expect(store().interrogation.used).toBe(true);

    store().cancelInterrogation();
    // かつてはここが 'answered' のままで、画面から抜け出せなかった
    expect(store().interrogation.stage).toBe('idle');
  });

  it('打ち切っても会話の記録は残る', () => {
    converse('q-amount', 'a2');
    store().cancelInterrogation();

    expect(store().interrogation.stage).toBe('idle');
    expect(store().interrogation.log).toEqual([{ questionId: 'q-amount', answerId: 'a2' }]);
  });

  it('打ち切ったあともパスできる（会話に閉じ込められない）', () => {
    converse();
    store().cancelInterrogation();

    store().pass();
    expect(store().state?.phase).toBe('result');
    expect(store().error).toBeNull();
  });

  it('打ち切ったあともダウトできる', () => {
    converse();
    store().cancelInterrogation();

    store().chooseDoubt();
    expect(store().state?.phase).toBe('call');
    store().doubt(100_000_000);
    expect(store().state?.phase).toBe('result');
    expect(store().error).toBeNull();
  });

  it('会話の途中（質問を選んでいる最中）でもパスできる', () => {
    store().beginInterrogation();
    expect(store().interrogation.stage).toBe('asking');

    // 画面上はパスボタンが常に出ている。押せば通る。
    store().pass();
    expect(store().state?.phase).toBe('result');
    expect(store().error).toBeNull();
  });

  it('回答直後（answered）でもパス / ダウトが通る', () => {
    converse();
    expect(store().interrogation.stage).toBe('answered');

    store().pass();
    expect(store().state?.phase).toBe('result');
    expect(store().error).toBeNull();
  });

  it('上限まで追及したあとも打ち切ってパスできる', () => {
    for (let i = 0; i < MAX_EXCHANGES; i += 1) converse();
    expect(store().interrogation.log).toHaveLength(MAX_EXCHANGES);

    store().cancelInterrogation();
    expect(store().interrogation.stage).toBe('idle');

    store().pass();
    expect(store().state?.phase).toBe('result');
  });

  it('次のラウンドへ進むと会話がリセットされる', () => {
    converse();
    store().cancelInterrogation();
    store().pass();
    store().next();

    expect(store().interrogation).toEqual({
      stage: 'idle',
      questionId: null,
      answerId: null,
      used: false,
      log: [],
    });
  });

  it('打ち切りを何度押しても idle のまま（トグルしない）', () => {
    converse();
    store().cancelInterrogation();
    store().cancelInterrogation();
    store().cancelInterrogation();
    expect(store().interrogation.stage).toBe('idle');
  });
});
