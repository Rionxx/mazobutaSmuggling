/**
 * タイトル画面のイラスト（オリジナル SVG）。
 *
 * 国境の検問所を挟んで、密輸人と査察官が向かい合う構図。
 * ゲームの構造（1人が運び、1人が疑う）をそのまま絵にしている。
 */

import { PigFace } from './PigFace';

export function TitleArt({ className }: { className?: string }) {
  return (
    <div className={className}>
      <svg viewBox="0 0 320 140" role="presentation" aria-hidden="true" className="title-art-svg">
        {/* 夜空と月 */}
        <defs>
          <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#241b26" />
            <stop offset="100%" stopColor="#16100f" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="320" height="140" fill="url(#sky)" />
        <circle cx="264" cy="30" r="15" fill="#e8b45c" opacity="0.85" />
        <circle cx="258" cy="26" r="14" fill="#16100f" opacity="0.9" />

        {/* 星 */}
        <g fill="#f3ece8" opacity="0.5">
          <circle cx="34" cy="22" r="1.2" />
          <circle cx="72" cy="38" r="0.9" />
          <circle cx="130" cy="18" r="1.1" />
          <circle cx="196" cy="30" r="0.9" />
          <circle cx="300" cy="60" r="1" />
        </g>

        {/* 地面 */}
        <rect x="0" y="112" width="320" height="28" fill="#2c2320" />
        <line x1="0" y1="112" x2="320" y2="112" stroke="#3d312d" strokeWidth="2" />

        {/* 検問所の遮断機 */}
        <rect x="154" y="60" width="7" height="52" fill="#6b5750" />
        <g transform="rotate(-14 158 66)">
          <rect x="158" y="62" width="118" height="8" rx="3" fill="#e0e0e0" />
          <rect x="158" y="62" width="20" height="8" fill="#c95a75" />
          <rect x="198" y="62" width="20" height="8" fill="#c95a75" />
          <rect x="238" y="62" width="20" height="8" fill="#c95a75" />
        </g>

        {/* 検問所の小屋 */}
        <rect x="120" y="76" width="30" height="36" fill="#3a2f2b" />
        <rect x="126" y="84" width="18" height="14" fill="#e8b45c" opacity="0.35" />
      </svg>

      {/* キャラクターは SVG コンポーネントを重ねて配置する */}
      <div className="title-art-cast">
        <figure className="cast-member">
          <PigFace kind="buhita" expression="sly" size={68} title="密輸人" />
          <figcaption>運ぶ者</figcaption>
        </figure>
        <span className="cast-versus" aria-hidden="true">
          対
        </span>
        <figure className="cast-member">
          <PigFace kind="tonbi" expression="angry" size={68} title="査察官" />
          <figcaption>疑う者</figcaption>
        </figure>
      </div>
    </div>
  );
}
