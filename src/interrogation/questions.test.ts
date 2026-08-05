/**
 * 対応: FR-21（問い詰めシーン / CLAUDE.md §1.9）
 *
 * 最重要: 尋問は**演出のみ**であり、core に一切依存しない。
 * 回答の温度と密輸額に相関が生まれないことも検証する。
 */

import { describe, expect, it } from 'vitest';
import { makeRng } from '../cpu/strategy';
import { chooseCpuAnswer, chooseCpuQuestion, shouldCpuInterrogate } from './cpuAnswer';
import { QUESTIONS, findQuestion, questionsForRound } from './questions';

describe('FR-21 質問データの健全性', () => {
  it('AC-21-1: すべての質問がちょうど3つの回答を持つ', () => {
    for (const q of QUESTIONS) {
      expect(q.answers).toHaveLength(3);
    }
  });

  it('AC-21-2: すべての質問に強気 / はぐらかし / 弱気 の3種類が揃う', () => {
    for (const q of QUESTIONS) {
      const tones = q.answers.map((a) => a.tone).sort();
      expect(tones, `question ${q.id}`).toEqual(['bold', 'evasive', 'meek']);
    }
  });

  it('AC-21-3: 質問 ID が一意で、テキストが空でない', () => {
    const ids = QUESTIONS.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const q of QUESTIONS) {
      expect(q.text.length).toBeGreaterThan(0);
      expect(q.label.length).toBeGreaterThan(0);
      for (const a of q.answers) {
        expect(a.text.length).toBeGreaterThan(0);
      }
    }
  });

  it('AC-21-4: 回答 ID は質問内で一意', () => {
    for (const q of QUESTIONS) {
      const ids = q.answers.map((a) => a.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('findQuestion は存在する ID を引ける / 無い ID は undefined', () => {
    expect(findQuestion(QUESTIONS[0]!.id)).toBe(QUESTIONS[0]);
    expect(findQuestion('no-such-question')).toBeUndefined();
  });
});

describe('FR-21 出題の選択', () => {
  it('AC-21-5: 常に3問が返り、重複しない', () => {
    for (let round = 0; round < 60; round += 1) {
      const qs = questionsForRound(round);
      expect(qs).toHaveLength(3);
      expect(new Set(qs.map((q) => q.id)).size).toBe(3);
    }
  });

  it('AC-21-6: 同じラウンドなら常に同じ3問（決定的・乱数を使わない）', () => {
    for (let round = 0; round < 20; round += 1) {
      expect(questionsForRound(round)).toEqual(questionsForRound(round));
    }
  });

  it('ラウンドが違えば出題の組み合わせも変わる', () => {
    const seen = new Set(
      Array.from({ length: 20 }, (_, r) =>
        questionsForRound(r)
          .map((q) => q.id)
          .join(','),
      ),
    );
    expect(seen.size).toBeGreaterThan(3);
  });
});

describe('FR-21 CPU の尋問（演出のみ）', () => {
  it('AC-21-7: CPU の回答は常に、その質問の選択肢の中から選ばれる', () => {
    const rng = makeRng(1234);
    for (const q of QUESTIONS) {
      for (let i = 0; i < 200; i += 1) {
        expect(q.answers).toContain(chooseCpuAnswer(q, rng));
      }
    }
  });

  it('AC-21-8: CPU の質問は常に、渡した候補の中から選ばれる', () => {
    const rng = makeRng(99);
    for (let round = 0; round < 20; round += 1) {
      const candidates = questionsForRound(round);
      for (let i = 0; i < 50; i += 1) {
        expect(candidates).toContain(chooseCpuQuestion(candidates, rng));
      }
    }
  });

  it('AC-21-9: 同じシードなら同じ回答を返す（決定性）', () => {
    const q = QUESTIONS[0]!;
    const a = makeRng(777);
    const b = makeRng(777);
    for (let i = 0; i < 50; i += 1) {
      expect(chooseCpuAnswer(q, a)).toBe(chooseCpuAnswer(q, b));
    }
  });

  it('AC-21-10: CPU の回答は3つの温度に分散する（1つに固定されない）', () => {
    const q = QUESTIONS[0]!;
    const rng = makeRng(2468);
    const tones = new Set<string>();
    for (let i = 0; i < 300; i += 1) {
      tones.add(chooseCpuAnswer(q, rng).tone);
    }
    expect(tones.size).toBe(3);
  });

  it('shouldCpuInterrogate は真偽どちらも返す', () => {
    const rng = makeRng(31);
    const results = new Set<boolean>();
    for (let i = 0; i < 200; i += 1) results.add(shouldCpuInterrogate(rng));
    expect(results.size).toBe(2);
  });
});

describe('FR-21 尋問は core から独立している', () => {
  it('AC-21-11: questions.ts / cpuAnswer.ts は core を import していない', async () => {
    const fs = await import('node:fs/promises');
    for (const file of ['src/interrogation/questions.ts', 'src/interrogation/cpuAnswer.ts']) {
      const src = await fs.readFile(file, 'utf8');
      expect(src, `${file} が core に依存している`).not.toMatch(/from '\.\.\/core/);
    }
  });

  it('AC-21-12: chooseCpuAnswer は密輸額を引数に取らない（相関を作れない）', () => {
    // 引数は (question, rng) の2つだけ。密輸額を渡す余地がないことを型と arity で担保する。
    expect(chooseCpuAnswer.length).toBe(2);
  });
});
