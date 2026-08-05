import { useState } from 'react';
import { maxSmuggleFor, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import type { GameMode } from '../appTypes';
import { formatHiki, parseHikiInput } from '../theme/format';
import { nameOf } from '../theme/players';
import { tauntForSmuggler } from '../theme/taunt';

interface Props {
  state: GameState;
  mode: GameMode;
}

/** 密輸額の入力（0〜1億匹・1匹単位・相手国口座が上限） */
export function SmugglePhase({ state, mode }: Props) {
  const submit = useGameStore((s) => s.submitSmuggle);
  const [raw, setRaw] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  const smugglerId = smugglerOf(state);
  const max = maxSmuggleFor(state);
  const parsed = parseHikiInput(raw);

  const handleSubmit = () => {
    if (parsed === null) {
      setLocalError('金額は 0 以上の整数（1匹単位）で入力してください。');
      return;
    }
    setLocalError(null);
    submit(parsed);
  };

  const quickAmounts = [0, 25_000_000, 25_000_001, 50_000_000, 50_000_001, max].filter(
    (n, i, arr) => n <= max && arr.indexOf(n) === i,
  );

  return (
    <div className="phase">
      <h2 className="screen-title">
        {nameOf(smugglerId, mode)} の密輸ターン
      </h2>
      <p className="note">
        相手国口座から <strong>{formatHiki(max)}</strong> までケースに詰められます。
        <br />
        入力したら端末を相手に渡します。<strong>この画面を見られないように。</strong>
      </p>

      <p className="taunt-inline">{tauntForSmuggler(state, smugglerId)}</p>

      <label className="field">
        <span className="field-label">ケースに詰める匹数</span>
        <input
          className="field-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={raw}
          placeholder="0"
          onChange={(e) => {
            setRaw(e.target.value);
            setLocalError(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSubmit();
          }}
        />
      </label>

      <p className="preview">{parsed === null ? '—' : formatHiki(parsed)}</p>

      <div className="quick-row">
        {quickAmounts.map((n) => (
          <button key={n} type="button" className="btn btn-chip" onClick={() => setRaw(String(n))}>
            {formatHiki(n)}
          </button>
        ))}
      </div>

      {localError !== null && <p className="error">{localError}</p>}

      <button type="button" className="btn btn-primary" onClick={handleSubmit}>
        ケースを閉じて渡す
      </button>
    </div>
  );
}
