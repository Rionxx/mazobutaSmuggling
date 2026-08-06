/**
 * キャラクターの顔（オリジナル SVG）。
 *
 * ラスター画像を持たず、すべて手描きのベクタで構成する。
 * 権利の問題がなく、拡大しても劣化せず、バンドルもほぼ増えない。
 *
 * CLAUDE.md §1.7:「キャラクターは完全オリジナル。露悪的すぎず、コミカルに」
 * 表情は目・眉・口の3要素だけで作り分け、崩れた顔や過度な戯画化は避けている。
 */

export type PigKind = 'buhita' | 'tonbi' | 'cpu';
export type Expression = 'neutral' | 'smug' | 'worried' | 'shock' | 'angry' | 'sly';

interface Palette {
  readonly skin: string;
  readonly shade: string;
  readonly snout: string;
  readonly ink: string;
}

/** 3人を色で見分けられるようにする（形も少しずつ変えている） */
const PALETTES: Record<PigKind, Palette> = {
  // ブヒ田: 温かみのある桜色。実直そうな顔立ち
  buhita: { skin: '#f2a7b4', shade: '#dd8b9c', snout: '#e08fa0', ink: '#3a2226' },
  // トン尾: 少し青みがかった藤色。とぼけた印象
  tonbi: { skin: '#cf95b6', shade: '#b87ba1', snout: '#c07fa8', ink: '#331f2c' },
  // 豚長官: 金属質のグレー。生き物というより装置
  cpu: { skin: '#a8bac7', shade: '#8b9dab', snout: '#93a6b4', ink: '#222c33' },
};

interface Props {
  kind: PigKind;
  expression?: Expression;
  /** ピクセル単位の一辺 */
  size?: number;
  className?: string;
  /** 装飾用途なら true（読み上げから外す） */
  decorative?: boolean;
  title?: string;
}

export function PigFace({
  kind,
  expression = 'neutral',
  size = 56,
  className,
  decorative = false,
  title,
}: Props) {
  const p = PALETTES[kind];
  const label = title ?? '';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={className}
      role={decorative ? 'presentation' : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : label}
    >
      {!decorative && label !== '' && <title>{label}</title>}

      {/* 耳 */}
      <path d="M22 30 L16 12 L38 22 Z" fill={p.shade} />
      <path d="M78 30 L84 12 L62 22 Z" fill={p.shade} />

      {/* 顔 */}
      <ellipse cx="50" cy="54" rx="34" ry="31" fill={p.skin} />

      {/* 頬（丸みを出す影） */}
      <ellipse cx="24" cy="62" rx="7" ry="5" fill={p.shade} opacity="0.5" />
      <ellipse cx="76" cy="62" rx="7" ry="5" fill={p.shade} opacity="0.5" />

      <Eyes expression={expression} ink={p.ink} kind={kind} />

      {/* 鼻（豚の象徴。ここは全員共通で大きく） */}
      <ellipse cx="50" cy="63" rx="16" ry="12" fill={p.snout} />
      <ellipse cx="50" cy="63" rx="16" ry="12" fill="none" stroke={p.ink} strokeWidth="1.4" opacity="0.35" />
      <ellipse cx="43.5" cy="63" rx="3" ry="4.5" fill={p.ink} opacity="0.72" />
      <ellipse cx="56.5" cy="63" rx="3" ry="4.5" fill={p.ink} opacity="0.72" />

      <Mouth expression={expression} ink={p.ink} />
      <Accessory kind={kind} ink={p.ink} />
    </svg>
  );
}

function Eyes({
  expression,
  ink,
  kind,
}: {
  expression: Expression;
  ink: string;
  kind: PigKind;
}) {
  // 豚長官だけは片目がレンズ（機械であることを示す）
  const lens = kind === 'cpu';

  switch (expression) {
    case 'smug':
      // 半眼。見下している
      return (
        <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M30 44 Q37 40 44 44" />
          <path d="M56 44 Q63 40 70 44" />
        </g>
      );
    case 'sly':
      // 片目だけ細める
      return (
        <g stroke={ink} strokeWidth="3" strokeLinecap="round" fill="none">
          <path d="M30 45 Q37 41 44 45" />
          <circle cx="63" cy="43" r="4.5" fill={ink} stroke="none" />
        </g>
      );
    case 'worried':
      // 小さい目 + ハの字の眉
      return (
        <g>
          <circle cx="37" cy="45" r="3.4" fill={ink} />
          <circle cx="63" cy="45" r="3.4" fill={ink} />
          <g stroke={ink} strokeWidth="2.6" strokeLinecap="round" fill="none" opacity="0.85">
            <path d="M29 36 L44 40" />
            <path d="M71 36 L56 40" />
          </g>
        </g>
      );
    case 'shock':
      // 見開いた目
      return (
        <g>
          <circle cx="37" cy="44" r="7.5" fill="#fff" />
          <circle cx="63" cy="44" r="7.5" fill="#fff" />
          <circle cx="37" cy="45" r="3.6" fill={ink} />
          <circle cx="63" cy="45" r="3.6" fill={ink} />
        </g>
      );
    case 'angry':
      return (
        <g>
          <circle cx="37" cy="46" r="4.2" fill={ink} />
          <circle cx="63" cy="46" r="4.2" fill={ink} />
          <g stroke={ink} strokeWidth="3" strokeLinecap="round">
            <path d="M29 37 L44 42" />
            <path d="M71 37 L56 42" />
          </g>
        </g>
      );
    default:
      return (
        <g>
          <circle cx="37" cy="44" r="4.6" fill={ink} />
          {lens ? (
            <>
              <circle cx="63" cy="44" r="8" fill="none" stroke={ink} strokeWidth="2.4" />
              <circle cx="63" cy="44" r="3.4" fill={ink} />
            </>
          ) : (
            <circle cx="63" cy="44" r="4.6" fill={ink} />
          )}
        </g>
      );
  }
}

function Mouth({ expression, ink }: { expression: Expression; ink: string }) {
  const common = {
    stroke: ink,
    strokeWidth: 2.6,
    strokeLinecap: 'round' as const,
    fill: 'none',
    opacity: 0.85,
  };
  switch (expression) {
    case 'smug':
    case 'sly':
      // 片側だけ上がった笑み
      return <path d="M38 77 Q48 82 62 76" {...common} />;
    case 'worried':
      return <path d="M40 80 Q50 75 60 80" {...common} />;
    case 'shock':
      return <ellipse cx="50" cy="79" rx="6" ry="4.5" fill={ink} opacity="0.8" />;
    case 'angry':
      return <path d="M39 80 Q50 74 61 80" {...common} />;
    default:
      return <path d="M40 77 Q50 81 60 77" {...common} />;
  }
}

/** 3人を形でも区別する小物 */
function Accessory({ kind, ink }: { kind: PigKind; ink: string }) {
  if (kind === 'buhita') {
    // 中折れ帽。密輸人らしい古風な出で立ち
    return (
      <g>
        <path d="M20 24 Q50 6 80 24 L80 27 Q50 20 20 27 Z" fill={ink} opacity="0.82" />
        <rect x="14" y="24" width="72" height="5" rx="2.5" fill={ink} opacity="0.9" />
      </g>
    );
  }
  if (kind === 'tonbi') {
    // 蝶ネクタイ
    return (
      <g fill={ink} opacity="0.8">
        <path d="M50 88 L38 82 L38 94 Z" />
        <path d="M50 88 L62 82 L62 94 Z" />
        <circle cx="50" cy="88" r="3" />
      </g>
    );
  }
  // 豚長官: アンテナと基板のライン
  return (
    <g stroke={ink} strokeWidth="2.4" strokeLinecap="round" fill="none" opacity="0.8">
      <path d="M50 24 L50 12" />
      <circle cx="50" cy="9" r="3.2" fill={ink} />
      <path d="M18 52 L10 52" />
      <path d="M82 52 L90 52" />
    </g>
  );
}
