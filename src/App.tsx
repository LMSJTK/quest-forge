import { StandaloneGameView } from '@studio/StandaloneGameView';
import { StudioShell } from '@studio/StudioShell';

export function App() {
  const isPlayMode = import.meta.env.VITE_BUILD_MODE === 'play';
  if (isPlayMode) {
    return <StandaloneGameView />;
  }
  return <StudioShell />;
}

export default App;
