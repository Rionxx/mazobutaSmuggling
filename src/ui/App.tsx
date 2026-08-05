import { useGameStore } from '../store/gameStore';
import { GameScreen } from './GameScreen';
import { SetupScreen } from './SetupScreen';
import { TitleScreen } from './TitleScreen';

export function App() {
  const screen = useGameStore((s) => s.screen);

  return (
    <main className="app">
      {screen === 'title' && <TitleScreen />}
      {screen === 'setup' && <SetupScreen />}
      {screen === 'game' && <GameScreen />}
    </main>
  );
}
