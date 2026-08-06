import { useGameStore } from '../store/gameStore';
import { AudioControl } from './AudioControl';
import { Tutorial } from '../tutorial/Tutorial';
import { GameScreen } from './GameScreen';
import { NamesScreen } from './NamesScreen';
import { RoomScreen } from './RoomScreen';
import { SetupScreen } from './SetupScreen';
import { TitleScreen } from './TitleScreen';

export function App() {
  const screen = useGameStore((s) => s.screen);

  return (
    <main className="app">
      <AudioControl />
      {screen === 'title' && <TitleScreen />}
      {screen === 'names' && <NamesScreen />}
      {screen === 'setup' && <SetupScreen />}
      {screen === 'game' && <GameScreen />}
      {screen === 'tutorial' && <Tutorial />}
      {screen === 'room' && <RoomScreen />}
    </main>
  );
}
