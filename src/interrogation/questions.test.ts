/**
 * 対応: FR-21（問い詰めシーン / CLAUDE.md §1.9）
 *
 * 最重要: 尋問は**演出のみ**であり、core に一切依存しない。
 * 回答の温度と密輸額に相関が生まれないことも検証する。
 */

import { describe, expect, it } from 'vitest';
import { makeRng } from '../cpu/strategy';
import {
  chooseCpuAnswer,
  chooseCpuQuestion,
  shouldCpuInterrogate,
  shouldCpuPressFurther,
} from './cpuAnswer';
import { MAX_EXCHANGES, QUESTIONS, findQuestion, followUpsFor, questionsForRound } from './questions';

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

  it('AC-21-6: 同じラウンド・同じ往復数なら常に同じ3問（決定的・乱数を使わない）', () => {
    for (let round = 0; round < 20; round += 1) {
      for (let ex = 0; ex < MAX_EXCHANGES; ex += 1) {
        expect(questionsForRound(round, ex)).toEqual(questionsForRound(round, ex));
      }
    }
  });

  it('AC-21-13: 1問目には追撃専用の質問が出ない', () => {
    for (let round = 0; round < 30; round += 1) {
      for (const q of questionsForRound(round, 0)) {
        expect(q.followUpOnly, `${q.id} が1問目に出た`).toBeUndefined();
      }
    }
  });

  it('AC-21-14: 往復が進むと出題が変わる', () => {
    const first = questionsForRound(3, 0).map((q) => q.id).join(',');
    const second = questionsForRound(3, 1).map((q) => q.id).join(',');
    expect(first).not.toBe(second);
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

describe('FR-21 追撃質問の分岐', () => {
  it('AC-21-15: 回答の温度ごとに異なる追撃質問が返る', () => {
    const bold = followUpsFor('bold', 0, 1).map((q) => q.id).join(',');
    const evasive = followUpsFor('evasive', 0, 1).map((q) => q.id).join(',');
    const meek = followUpsFor('meek', 0, 1).map((q) => q.id).join(',');
    expect(new Set([bold, evasive, meek]).size).toBe(3);
  });

  it('AC-21-16: 常に3問・重複なしで返る', () => {
    for (const tone of ['bold', 'evasive', 'meek'] as const) {
      for (let round = 0; round < 20; round += 1) {
        for (let ex = 1; ex <= MAX_EXCHANGES; ex += 1) {
          const qs = followUpsFor(tone, round, ex);
          expect(qs).toHaveLength(3);
          expect(new Set(qs.map((q) => q.id)).size).toBe(3);
        }
      }
    }
  });

  it('AC-21-17: 決定的（同じ入力なら同じ追撃質問）', () => {
    expect(followUpsFor('bold', 2, 1)).toEqual(followUpsFor('bold', 2, 1));
  });
});

describe('FR-21 CPU の尋問（演出のみ）', () => {
  it('AC-21-18: 追及は上限に達したら必ず打ち切る', () => {
    const rng = makeRng(11);
    for (let i = 0; i < 200; i += 1) {
      expect(shouldCpuPressFurther(MAX_EXCHANGES, rng)).toBe(false);
      expect(shouldCpuPressFurther(MAX_EXCHANGES + 1, rng)).toBe(false);
    }
  });

  it('AC-21-19: 上限未満では追及する / しない の両方が起きる', () => {
    const rng = makeRng(23);
    const results = new Set<boolean>();
    for (let i = 0; i < 300; i += 1) results.add(shouldCpuPressFurther(1, rng));
    expect(results.size).toBe(2);
  });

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
