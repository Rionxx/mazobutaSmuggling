import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { PigFace } from './art';
import {
  CPU_NAME,
  DEFAULT_NAMES,
  MAX_NAME_LENGTH,
  messageFor,
  validateName,
} from '../players/names';

/** プレイヤー名の登録。CPU対戦では P1 のみ入力させる。 */
export function NamesScreen() {
  const names = useGameStore((s) => s.names);
  const setNames = useGameStore((s) => s.setNames);
  const goSetup = useGameStore((s) => s.goSetup);
  const goTitle = useGameStore((s) => s.goTitle);
  const mode = useGameStore((s) => s.mode);

  const [p1, setP1] = useState(names.P1);
  const [p2, setP2] = useState(names.P2);
  const [errors, setErrors] = useState<{ P1: string | null; P2: string | null }>({
    P1: null,
    P2: null,
  });

  const vsCpu = mode === 'cpu';

  const handleNext = () => {
    const r1 = validateName(p1);
    const r2 = vsCpu ? ({ ok: true, value: names.P2 } as const) : validateName(p2);

    setErrors({
      P1: r1.ok ? null : messageFor(r1.error),
      P2: r2.ok ? null : messageFor(r2.error),
    });
    if (!r1.ok || !r2.ok) return;

    setNames({ P1: r1.value, P2: r2.value });
    goSetup(mode);
  };

  return (
    <div className="screen">
      <h2 className="screen-title">名前を登録する</h2>
      <p className="note">
        登録した名前は、対戦中の表示・煽りテキスト・戦績のすべてに使われます。
        <br />
        {MAX_NAME_LENGTH}文字まで。次回以降も同じ名前が使われます。
      </p>

      <div className="name-row">
        <PigFace kind="buhita" expression="neutral" size={52} decorative />
        <label className="field">
        <span className="field-label">{vsCpu ? 'あなたの名前' : 'プレイヤー1（先攻）'}</span>
        <input
          className="field-input"
          type="text"
          maxLength={MAX_NAME_LENGTH * 2}
          autoComplete="off"
          value={p1}
          placeholder={DEFAULT_NAMES.P1}
          onChange={(e) => {
            setP1(e.target.value);
            setErrors((prev) => ({ ...prev, P1: null }));
          }}
        />
        </label>
      </div>
      {errors.P1 !== null && <p className="error">{errors.P1}</p>}

      {vsCpu ? (
        <div className="name-row">
          <PigFace kind="cpu" expression="neutral" size={52} decorative />
          <p className="note">対戦相手は {CPU_NAME} です。</p>
        </div>
      ) : (
        <>
          <div className="name-row">
            <PigFace kind="tonbi" expression="neutral" size={52} decorative />
            <label className="field">
            <span className="field-label">プレイヤー2（後攻）</span>
            <input
              className="field-input"
              type="text"
              maxLength={MAX_NAME_LENGTH * 2}
              autoComplete="off"
              value={p2}
              placeholder={DEFAULT_NAMES.P2}
              onChange={(e) => {
                setP2(e.target.value);
                setErrors((prev) => ({ ...prev, P2: null }));
              }}
            />
            </label>
          </div>
          {errors.P2 !== null && <p className="error">{errors.P2}</p>}
        </>
      )}

      <button type="button" className="btn btn-primary" onClick={handleNext}>
        ターン数の選択へ
      </button>
      <button type="button" className="btn btn-ghost" onClick={goTitle}>
        タイトルへ戻る
      </button>
    </div>
  );
}
