/**
 * 対応: CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」
 *
 * Edge Function（Deno）は import に拡張子を要求するため、src/core をそのまま
 * import できない。そこで機械的に生成した複写を置いている。
 * このテストは **生成物が最新であること** を保証する。
 * 生成物を手で編集したり、src/core を変えて sync を忘れたりすると落ちる。
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generate } from '../../../scripts/sync-core.mjs';

const OUT_DIR = join(process.cwd(), 'supabase/functions/_shared');

describe('Edge Function の共有 core', () => {
  it('生成物が src/core と同期している（npm run sync:core を忘れていない）', async () => {
    const expected = await generate();

    for (const [rel, content] of expected) {
      let actual: string;
      try {
        actual = await readFile(join(OUT_DIR, rel), 'utf8');
      } catch {
        throw new Error(
          `supabase/functions/_shared/${rel} がありません。\`npm run sync:core\` を実行してください。`,
        );
      }
      expect(
        actual,
        `supabase/functions/_shared/${rel} が古いか、手で編集されています。` +
          ' `npm run sync:core` を実行してください。',
      ).toBe(content);
    }
  });

  it('生成物には判定ロジックを手書きしていない（生成元と同じ関数を持つ）', async () => {
    const shared = await readFile(join(OUT_DIR, 'core/game.ts'), 'utf8');
    const source = await readFile(join(process.cwd(), 'src/core/game.ts'), 'utf8');

    // バナーと import の拡張子以外に差分が無いことを確認する
    const strip = (s: string) =>
      s
        .replace(/^(?:\/\/.*\n)+/, '')
        .replace(/(from\s+['"])(\.\.?\/[^'"]+?)\.ts(['"])/g, '$1$2$3')
        .trim();

    expect(strip(shared)).toBe(strip(source));
  });

  it('秘匿処理 redactFor も同期されている', async () => {
    const shared = await readFile(join(OUT_DIR, 'net/protocol.ts'), 'utf8');
    expect(shared).toContain('export function redactFor');
    expect(shared).toContain('myCaseAmount: isSmuggler ? state.caseAmount : null');
  });
});
