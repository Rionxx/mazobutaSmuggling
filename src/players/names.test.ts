/**
 * 対応: FR-20（プレイヤー名の登録）
 */

import { describe, expect, it } from 'vitest';
import {
  CPU_NAME,
  DEFAULT_PLAYER_NAMES,
  MAX_NAME_LENGTH,
  isCpu,
  normalizeName,
  parseNames,
  resolveName,
  validateName,
} from './names';

describe('FR-20 プレイヤー名の正規化と検証', () => {
  it('AC-20-1: 前後の空白を落とし、連続空白を1つにまとめる', () => {
    expect(normalizeName('  ブヒ田  ')).toBe('ブヒ田');
    expect(normalizeName('ブヒ   田')).toBe('ブヒ 田');
  });

  it('AC-20-2: 改行・タブ・制御文字は空白に変換せず除去する', () => {
    expect(normalizeName('ブヒ\n田')).toBe('ブヒ田');
    expect(normalizeName('ブヒ\t田')).toBe('ブヒ田');
    expect(normalizeName('ブヒ\u0000田')).toBe('ブヒ田');
    // 通常の半角空白は語の区切りとして残す
    expect(normalizeName('ブヒ 田')).toBe('ブヒ 田');
  });

  it('AC-20-3: 空文字・空白のみは EMPTY で拒否される', () => {
    for (const bad of ['', '   ', '\n', '\t\t']) {
      const r = validateName(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toBe('EMPTY');
    }
  });

  it(`AC-20-4: ${MAX_NAME_LENGTH}文字ちょうどは通り、超えると TOO_LONG`, () => {
    const exact = 'あ'.repeat(MAX_NAME_LENGTH);
    const over = 'あ'.repeat(MAX_NAME_LENGTH + 1);
    expect(validateName(exact)).toEqual({ ok: true, value: exact });
    const r = validateName(over);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toBe('TOO_LONG');
  });

  it('AC-20-5: サロゲートペア（絵文字）を1文字として数える', () => {
    // 12個の絵文字 = 12文字として扱う（UTF-16 の length なら 24 になってしまう）
    const emoji = '🐷'.repeat(MAX_NAME_LENGTH);
    expect(validateName(emoji)).toEqual({ ok: true, value: emoji });
    expect(validateName('🐷'.repeat(MAX_NAME_LENGTH + 1)).ok).toBe(false);
  });
});

describe('FR-20 永続化と復元', () => {
  it('AC-20-6: 未保存なら既定名になる', () => {
    expect(parseNames(null)).toEqual(DEFAULT_PLAYER_NAMES);
  });

  it('AC-20-7: 壊れた JSON でも例外を投げず既定名になる', () => {
    for (const bad of ['', '{ broken', '[]', '"text"', 'null', '42']) {
      expect(parseNames(bad)).toEqual(DEFAULT_PLAYER_NAMES);
    }
  });

  it('AC-20-8: 不正な名前が保存されていた場合はその側だけ既定名に戻る', () => {
    const raw = JSON.stringify({ P1: 'ブヒ田', P2: '   ' });
    expect(parseNames(raw)).toEqual({ P1: 'ブヒ田', P2: DEFAULT_PLAYER_NAMES.P2 });

    const tooLong = JSON.stringify({ P1: 'あ'.repeat(50), P2: 'トン尾' });
    expect(parseNames(tooLong)).toEqual({ P1: DEFAULT_PLAYER_NAMES.P1, P2: 'トン尾' });
  });

  it('保存された名前は正規化して読み戻される', () => {
    expect(parseNames(JSON.stringify({ P1: '  ブヒ田 ', P2: 'トン尾' }))).toEqual({
      P1: 'ブヒ田',
      P2: 'トン尾',
    });
  });
});

describe('FR-20 表示名の解決', () => {
  const names = { P1: 'アカネ', P2: 'クロベエ' };

  it('AC-20-9: 2人対戦では登録名がそのまま使われる', () => {
    expect(resolveName(names, 'P1', 'pvp')).toBe('アカネ');
    expect(resolveName(names, 'P2', 'pvp')).toBe('クロベエ');
  });

  it('AC-20-10: CPU対戦では P2 が CPU 名になり、P1 は登録名のまま', () => {
    expect(resolveName(names, 'P1', 'cpu')).toBe('アカネ');
    expect(resolveName(names, 'P2', 'cpu')).toBe(CPU_NAME);
  });

  it('isCpu は CPU モードの P2 のみ true', () => {
    expect(isCpu('P2', 'cpu')).toBe(true);
    expect(isCpu('P1', 'cpu')).toBe(false);
    expect(isCpu('P2', 'pvp')).toBe(false);
  });
});
