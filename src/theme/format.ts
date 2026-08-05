/**
 * 金額表示の整形。単位は「匹」（CLAUDE.md §1.6）。
 * 億 / 万 区切りで、0 の桁は出力しない。小数点は絶対に出さない。
 * core には依存するが core を変更しない（表示層ヘルパ）。
 */

const OKU = 100_000_000;
const MAN = 10_000;

/** ロケール非依存のカンマ区切り。 */
function withComma(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/**
 * 125_000_000 → "1億2,500万匹"
 * 100_000_000 → "1億匹"
 * 25_000_001  → "2,500万1匹"
 * 0           → "0匹"
 */
export function formatHiki(amount: number): string {
  return `${formatNumber(amount)}匹`;
}

/** 単位「匹」を付けない整形。 */
export function formatNumber(amount: number): string {
  if (!Number.isFinite(amount)) return '0';
  const negative = amount < 0;
  const n = Math.abs(Math.trunc(amount));

  if (n === 0) return '0';

  const oku = Math.floor(n / OKU);
  const rest = n % OKU;
  const man = Math.floor(rest / MAN);
  const sub = rest % MAN;

  let out = '';
  if (oku > 0) out += `${withComma(oku)}億`;
  if (man > 0) out += `${withComma(man)}万`;
  if (sub > 0) out += withComma(sub);

  return negative ? `-${out}` : out;
}

/** 入力欄用: カンマ抜きの生の整数文字列。 */
export function toRawInput(amount: number): string {
  return String(Math.trunc(amount));
}

/**
 * 入力文字列を匹数へ。全角数字・カンマ・空白を許容する。
 * 解釈できない場合は null（呼び出し側で core のバリデーションに渡す前に弾く）。
 */
export function parseHikiInput(raw: string): number | null {
  const normalized = raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[,\s，]/g, '')
    .trim();
  if (normalized === '') return null;
  if (!/^\d+$/.test(normalized)) return null;
  const n = Number(normalized);
  return Number.isSafeInteger(n) ? n : null;
}
