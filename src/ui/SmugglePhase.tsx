import { availableSmuggles, smugglerOf } from '../core/rules';
import type { GameState } from '../core/types';
import { useGameStore } from '../store/gameStore';
import { formatHiki } from '../theme/format';
import { tauntForSmuggler } from '../theme/taunt';

interface Props {
  state: GameState;
}

/** 各選択肢の性格（CLAUDE.md §1.4 の帰結: 言い当てられたときだけ没収される） */
function hintFor(value: number): string {
  switch (value) {
    case 0:
      return 'どのコールにも一致しない。失うものも得るものもない';
    case 25_000_000:
      return '2,500万と言い当てられたときだけ没収される';
    case 50_000_000:
      return '5,000万と言い当てられたときだけ没収される';
    default:
      return '1億と言い当てられたときだけ没収される。通れば最大の稼ぎ';
  }
}

/** 密輸額の4択（CLAUDE.md §1.3）。残高で選べない選択肢は非活性。 */
export function SmugglePhase({ state }: Props) {
  const submit = useGameStore((s) => s.submitSmuggle);
  const nameOf = useGameStore((s) => s.nameOf);

  const smugglerId = smugglerOf(state);
  const options = availableSmuggles(state);

  return (
    <div className="phase">
      <h2 className="screen-title">{nameOf(smugglerId)} の密輸ターン</h2>
      <p className="note">
        ケースに詰める匹数を選びます。詰めた分だけ相手国口座から減り、通れば自国口座に入ります。
      </p>

      <p className="taunt-inline">{tauntForSmuggler(state, smugglerId)}</p>

      <div className="smuggle-options">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            className={`btn btn-smuggle${o.value === 0 ? ' is-empty' : ''}`}
            disabled={!o.enabled}
            onClick={() => submit(o.value)}
            title={o.reason ?? undefined}
          >
            <span className="smuggle-amount">{formatHiki(o.value)}</span>
            <span className="smuggle-hint">
              {o.enabled ? hintFor(o.value) : (o.reason ?? '選択できません')}
            </span>
          </button>
        ))}
      </div>

      <p className="note">
        残りの原資（自国口座）: <strong>{formatHiki(state.accounts[smugglerId].home)}</strong>
        ／ 運び込んだ額（第三国口座）:{' '}
        <strong>{formatHiki(state.accounts[smugglerId].third)}</strong>
      </p>
    </div>
  );
}
