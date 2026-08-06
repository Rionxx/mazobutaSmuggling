/**
 * src/core と src/net/protocol.ts を Supabase Edge Function（Deno）向けに複写する。
 *
 * 【なぜ必要か】
 * CLAUDE.md §2 は「サーバは src/core をそのまま再利用する。ロジックの複製禁止」と定めている。
 * Deno は import に拡張子を要求するため、そのままでは import できない。
 * そこで **手で書き写すのではなく機械的に生成**し、生成物が最新であることを
 * テスト（supabase/functions/_shared/sync.test.ts）で検証する。
 *
 * 使い方: npm run sync:core
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT_DIR = join(ROOT, 'supabase/functions/_shared');

/** 複写する対象。core とプロトコル（秘匿処理を含む）だけ。 */
const SOURCES = [
  'src/core/types.ts',
  'src/core/account.ts',
  'src/core/rules.ts',
  'src/core/game.ts',
  'src/core/index.ts',
  'src/net/protocol.ts',
];

const BANNER = `// ⚠ このファイルは自動生成です。直接編集しないでください。
// 生成元は上記の src/ 配下のファイルです。変更は生成元に加えて \`npm run sync:core\` を実行してください。
// （CLAUDE.md §2「サーバは src/core をそのまま再利用する。ロジックの複製禁止」）
`;

/** 相対 import に .ts を付ける（Deno の要求）。 */
function addExtensions(source) {
  return source.replace(
    /(from\s+|import\s*\()(['"])(\.\.?\/[^'"]+?)\2/g,
    (match, prefix, quote, path) => {
      if (path.endsWith('.ts') || path.endsWith('.js') || path.endsWith('.json')) return match;
      return `${prefix}${quote}${path}.ts${quote}`;
    },
  );
}

export async function generate() {
  const files = new Map();
  for (const rel of SOURCES) {
    const source = await readFile(join(ROOT, rel), 'utf8');
    // src/core/foo.ts -> core/foo.ts, src/net/protocol.ts -> net/protocol.ts
    const outRel = rel.replace(/^src\//, '');
    files.set(outRel, BANNER + addExtensions(source));
  }
  return files;
}

async function main() {
  const files = await generate();
  for (const [rel, content] of files) {
    const out = join(OUT_DIR, rel);
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, content, 'utf8');
    console.log(`generated ${relative(ROOT, out)}`);
  }
  console.log(`\n${files.size} files synced to supabase/functions/_shared/`);
}

if (process.argv[1] && process.argv[1].endsWith('sync-core.mjs')) {
  await main();
}

export { OUT_DIR, readdir };
