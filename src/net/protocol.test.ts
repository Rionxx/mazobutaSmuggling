/**
 * 対応: FR-22（オンライン対戦の秘匿 / CLAUDE.md §1.10）
 *
 * 最重要: **サーバは査察官のクライアントへ密輸額を送信しない。**
 * 表示を隠すだけの秘匿は禁止なので、送信ペイロードそのものを検査する。
 */

import { describe, expect, it } from 'vitest';
import { doubt, pass, revealToInspector, submitSmuggle } from '../core/game';
import { inspectorOf, smugglerOf } from '../core/rules';
import { newGame, unwrap } from '../core/testHelpers';
import type { PublicGameState } from './protocol';
import {
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  isValidRoomCode,
  normalizeRoomCode,
  redactFor,
  toClientState,
} from './protocol';

/**
 * 口座残高と履歴は仕様上の公開情報（AC-22-7）なので、そこに同じ数値が
 * 現れるのは漏洩ではない。密輸額の「隠すべき置き場所」だけを検査する。
 */
function secretFields(payload: PublicGameState): string {
  const {
    accounts: _a,
    history: _h,
    lastResult: _l,
    totalPerPlayer: _t,
    ...rest
  } = payload;
  return JSON.stringify(rest);
}

describe('FR-22 密輸額の秘匿', () => {
  const SECRET = 100_000_000;

  it('AC-22-1: 査察フェーズで、査察官向けペイロードに密輸額が含まれない', () => {
    const g = unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), SECRET))));
    const smuggler = smugglerOf(g);
    const inspector = inspectorOf(g);

    const forInspector = redactFor(g, inspector, smuggler);
    expect(forInspector.caseAmount).toBeNull();
    expect(forInspector.myCaseAmount).toBeNull();

    // 口座・履歴以外のどこにも密輸額が現れないこと
    expect(secretFields(forInspector)).not.toContain(String(SECRET));
  });

  it('AC-22-2: 密輸人向けペイロードには自分の密輸額だけが入る', () => {
    const g = unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), SECRET))));
    const smuggler = smugglerOf(g);

    const forSmuggler = redactFor(g, smuggler, smuggler);
    expect(forSmuggler.myCaseAmount).toBe(SECRET);
    // 開封前なので公開フィールドは伏せたまま
    expect(forSmuggler.caseAmount).toBeNull();
  });

  it('AC-22-3: 提出直後（handoff）でも査察官には送られない', () => {
    const g = unwrap(submitSmuggle(newGame(), 50_000_000));
    const inspector = inspectorOf(g);
    const forInspector = redactFor(g, inspector, smugglerOf(g));
    expect(forInspector.caseAmount).toBeNull();
    expect(forInspector.myCaseAmount).toBeNull();
    expect(secretFields(forInspector)).not.toContain('50000000');
  });

  it('AC-22-4: 開封（result）後は双方に開示される', () => {
    const g = unwrap(pass(unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), SECRET))))));
    const smuggler = smugglerOf(g);
    const inspector = inspectorOf(g);

    expect(redactFor(g, inspector, smuggler).caseAmount).toBe(SECRET);
    expect(redactFor(g, smuggler, smuggler).caseAmount).toBe(SECRET);
  });

  it('AC-22-5: ダウト後も双方に開示される', () => {
    const g = unwrap(
      doubt(unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), SECRET)))), 50_000_000),
    );
    const inspector = inspectorOf(g);
    expect(redactFor(g, inspector, smugglerOf(g)).caseAmount).toBe(SECRET);
  });

  it('AC-22-6: 全4択・全フェーズで、開封前の査察官ペイロードに額が漏れない', () => {
    for (const amount of [0, 25_000_000, 50_000_000, 100_000_000] as const) {
      const submitted = unwrap(submitSmuggle(newGame(), amount));
      const inspecting = unwrap(revealToInspector(submitted));

      for (const state of [submitted, inspecting]) {
        const inspector = inspectorOf(state);
        const payload = redactFor(state, inspector, smugglerOf(state));
        expect(payload.caseAmount, `amount=${amount}`).toBeNull();
        expect(payload.myCaseAmount, `amount=${amount}`).toBeNull();
        if (amount !== 0) {
          expect(secretFields(payload), `amount=${amount}`).not.toContain(String(amount));
        }
      }
    }
  });

  it('AC-22-7: 口座残高は双方に見せる（推測の材料だが仕様上は公開情報）', () => {
    const g = unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), SECRET))));
    const forInspector = redactFor(g, inspectorOf(g), smugglerOf(g));
    // 密輸額を引く前の残高が見えているだけで、額そのものは分からない
    expect(forInspector.accounts.P1.home).toBe(1_000_000_000);
    expect(forInspector.accounts.P2.third).toBe(0);
  });

  it('toClientState は密輸人には額を戻し、査察官には null のままにする', () => {
    const g = unwrap(revealToInspector(unwrap(submitSmuggle(newGame(), SECRET))));
    const smuggler = smugglerOf(g);
    const inspector = inspectorOf(g);

    expect(toClientState(redactFor(g, smuggler, smuggler)).caseAmount).toBe(SECRET);
    expect(toClientState(redactFor(g, inspector, smuggler)).caseAmount).toBeNull();
  });
});

describe('FR-22 ルームコード', () => {
  it('AC-22-8: 紛らわしい文字（0 O 1 I L）を含まない', () => {
    for (const c of '0O1IL') {
      expect(ROOM_CODE_ALPHABET).not.toContain(c);
    }
  });

  it('AC-22-9: 正規化で小文字・空白・記号・紛らわしい文字を落とす', () => {
    expect(normalizeRoomCode('abcd')).toBe('ABCD');
    expect(normalizeRoomCode(' a b c d ')).toBe('ABCD');
    expect(normalizeRoomCode('a-b-c-d')).toBe('ABCD');
    // O / I / L / 0 / 1 は除去される
    expect(normalizeRoomCode('AOBICLD')).toBe('ABCD');
    expect(normalizeRoomCode('A0B1CD')).toBe('ABCD');
  });

  it(`AC-22-10: ${ROOM_CODE_LENGTH}文字を超える入力は切り詰められる`, () => {
    expect(normalizeRoomCode('ABCDEFGH')).toHaveLength(ROOM_CODE_LENGTH);
  });

  it('AC-22-11: 妥当なコードのみ isValidRoomCode が true', () => {
    expect(isValidRoomCode('ABCD')).toBe(true);
    expect(isValidRoomCode('2345')).toBe(true);
    expect(isValidRoomCode('ABC')).toBe(false);
    expect(isValidRoomCode('ABCDE')).toBe(false);
    expect(isValidRoomCode('ABC0')).toBe(false);
    expect(isValidRoomCode('abcd')).toBe(false);
    expect(isValidRoomCode('')).toBe(false);
  });
});
