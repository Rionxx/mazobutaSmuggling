/**
 * ケース（密輸に使うアタッシュケース）のイラスト。オリジナル SVG。
 *
 * 封をした状態と開けた状態を持ち、開けたときだけ中身の豚が見える。
 * 「中身が分からない」という体験の核なので、封の状態では
 * **中身を示す要素を一切描かない**。
 */

interface Props {
  /** 'sealed' = 封印済み（中身は描かない） / 'open' = 開封済み */
  state?: 'sealed' | 'open';
  /** 開封時に見える豚の数の目安（0〜3）。0 なら空っぽの演出 */
  cargo?: 0 | 1 | 2 | 3;
  size?: number;
  className?: string;
}

export function Briefcase({ state = 'sealed', cargo = 2, size = 96, className }: Props) {
  const open = state === 'open';

  return (
    <svg
      width={size}
      height={size * 0.78}
      viewBox="0 0 128 100"
      className={className}
      role="presentation"
      aria-hidden="true"
    >
      {/* 取っ手 */}
      <path
        d="M52 26 Q52 14 64 14 Q76 14 76 26"
        fill="none"
        stroke="#6b5750"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* 蓋（開封時は奥へ倒れる） */}
      <g transform={open ? 'translate(0 -18) rotate(-14 64 34)' : ''}>
        <rect x="18" y="26" width="92" height="26" rx="5" fill="#4a3a34" />
        <rect x="18" y="26" width="92" height="26" rx="5" fill="none" stroke="#2a1f1c" strokeWidth="2" />
        {/* 留め具 */}
        <rect x="38" y="44" width="12" height="9" rx="2" fill="#c9a227" />
        <rect x="78" y="44" width="12" height="9" rx="2" fill="#c9a227" />
      </g>

      {/* 本体 */}
      <rect x="18" y="48" width="92" height="40" rx="6" fill="#5b4740" />
      <rect x="18" y="48" width="92" height="40" rx="6" fill="none" stroke="#2a1f1c" strokeWidth="2" />

      {/* 中身（開封時のみ） */}
      {open && cargo > 0 && (
        <g>
          {Array.from({ length: cargo }, (_, i) => (
            <CargoPig key={i} x={40 + i * 24} y={66} />
          ))}
        </g>
      )}
      {open && cargo === 0 && (
        <text
          x="64"
          y="72"
          textAnchor="middle"
          fill="#9b8c85"
          fontSize="13"
          fontFamily="system-ui, sans-serif"
        >
          からっぽ
        </text>
      )}

      {/* 封印（未開封のみ）。中身を推測させる要素は描かない */}
      {!open && (
        <g>
          <rect x="34" y="60" width="60" height="14" rx="3" fill="#c95a75" opacity="0.9" />
          <text
            x="64"
            y="70"
            textAnchor="middle"
            fill="#2a1f1c"
            fontSize="9"
            letterSpacing="2"
            fontFamily="system-ui, sans-serif"
          >
            封印
          </text>
        </g>
      )}
    </svg>
  );
}

/** ケースに詰められた豚。丸っこく、無防備に */
function CargoPig({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="0" rx="9" ry="8" fill="#f2a7b4" />
      <ellipse cx="0" cy="2" rx="4" ry="3" fill="#dd8b9c" />
      <circle cx="-3.5" cy="-3" r="1.3" fill="#3a2226" />
      <circle cx="3.5" cy="-3" r="1.3" fill="#3a2226" />
      <path d="M-7 -6 L-9 -11 L-4 -8 Z" fill="#dd8b9c" />
      <path d="M7 -6 L9 -11 L4 -8 Z" fill="#dd8b9c" />
    </g>
  );
}
