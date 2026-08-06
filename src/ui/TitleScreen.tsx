import { useState } from 'react';
import { useGameStore } from '../store/gameStore';
import { clearRecords, loadRecords } from '../history/storage';
import { Standings } from './Standings';
import { TitleArt } from './art';
import { hasSeenTutorial } from '../tutorial/seen';

export function TitleScreen() {
  const goNames = useGameStore((s) => s.goNames);
  const goTutorial = useGameStore((s) => s.goTutorial);
  const goRoom = useGameStore((s) => s.goRoom);
  const firstVisit = !hasSeenTutorial();
  const [records, setRecords] = useState(loadRecords);

  return (
    <div className="screen title-screen">
      <TitleArt className="title-art" />

      <header className="title-header">
        <p className="title-sub">豚は国境を越える</p>
        <h1 className="title-main">マゾ豚密輸ゲーム</h1>
        <p className="title-lead">
          ケースに詰めた豚を通すか、通さないか。
          <br />
          読み違えた方が、より多くの豚を失う。
        </p>
      </header>

      {firstVisit && (
        <div className="first-visit">
          <p>はじめてですか？ 2分の研修でルールが分かります。</p>
          <button type="button" className="btn btn-primary" onClick={goTutorial}>
            遊び方を見る（推奨）
          </button>
        </div>
      )}

      <div className="menu">
        <button type="button" className={firstVisit ? 'btn' : 'btn btn-primary'} onClick={() => goNames('pvp')}>
          2人で対戦（パス＆プレイ）
        </button>
        <button type="button" className="btn" onClick={goRoom}>
          オンラインで対戦
          <span className="btn-sub">ルームコードで別端末と</span>
        </button>
        <button type="button" className="btn" onClick={() => goNames('cpu')}>
          CPUと対戦
        </button>
        {!firstVisit && (
          <button type="button" className="btn btn-ghost" onClick={goTutorial}>
            遊び方（チュートリアル）
          </button>
        )}
      </div>

      <Standings
        records={records}
        onClear={() => {
          clearRecords();
          setRecords([]);
        }}
      />
    </div>
  );
}
