/**
 * 対応: FR-12（表示） AC-12-1 〜 AC-12-5
 */

import { describe, expect, it } from 'vitest';
import { formatHiki, formatNumber, parseHikiInput } from './format';

describe('FR-12 金額表示', () => {
  it('AC-12-1: 125,000,000 → "1億2,500万匹"', () => {
    expect(formatHiki(125_000_000)).toBe('1億2,500万匹');
  });

  it('AC-12-2: 100,000,000 → "1億匹"（0 の桁は出さない）', () => {
    expect(formatHiki(100_000_000)).toBe('1億匹');
    expect(formatHiki(300_000_000)).toBe('3億匹');
  });

  it('AC-12-3: 0 → "0匹"', () => {
    expect(formatHiki(0)).toBe('0匹');
  });

  it('AC-12-4: 25,000,001 → "2,500万1匹"（万未満の端数を落とさない）', () => {
    expect(formatHiki(25_000_001)).toBe('2,500万1匹');
  });

  it('AC-12-5: 出力に小数点を含まない', () => {
    for (const n of [0, 1, 9_999, 10_000, 12_345_678, 100_000_000, 800_000_000]) {
      expect(formatHiki(n)).not.toContain('.');
    }
  });

  it('各桁の組み合わせを正しく分解する', () => {
    expect(formatHiki(1)).toBe('1匹');
    expect(formatHiki(9_999)).toBe('9,999匹');
    expect(formatHiki(10_000)).toBe('1万匹');
    expect(formatHiki(10_001)).toBe('1万1匹');
    expect(formatHiki(12_500_000)).toBe('1,250万匹');
    expect(formatHiki(100_000_001)).toBe('1億1匹');
    expect(formatHiki(100_010_000)).toBe('1億1万匹');
    expect(formatHiki(800_000_000)).toBe('8億匹');
    expect(formatHiki(123_456_789)).toBe('1億2,345万6,789匹');
  });

  it('単位なし整形も同じ分解を行う', () => {
    expect(formatNumber(125_000_000)).toBe('1億2,500万');
    expect(formatNumber(0)).toBe('0');
  });
});

describe('入力パース', () => {
  it('半角数字・カンマ・全角数字を受け付ける', () => {
    expect(parseHikiInput('25000000')).toBe(25_000_000);
    expect(parseHikiInput('25,000,000')).toBe(25_000_000);
    expect(parseHikiInput('２５０００')).toBe(25_000);
    expect(parseHikiInput(' 100 ')).toBe(100);
    expect(parseHikiInput('0')).toBe(0);
  });

  it('数値でないもの・空文字は null', () => {
    expect(parseHikiInput('')).toBeNull();
    expect(parseHikiInput('abc')).toBeNull();
    expect(parseHikiInput('1.5')).toBeNull();
    expect(parseHikiInput('-1')).toBeNull();
  });
});
