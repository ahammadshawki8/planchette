import { useEffect, useState, type JSX } from 'react';
import { EngineProvider, useSeance } from './engine/context.js';
import { Header } from './brand/Header.js';
import { Board } from './board/Board.js';
import { ComposeBar } from './compose/ComposeBar.js';
import { PartnerQuestion } from './compose/PartnerQuestion.js';
import { SpokenBanner } from './compose/SpokenBanner.js';
import { LiveRegion } from './compose/LiveRegion.js';
import { SetupPanel, type SetupChoice } from './setup/SetupPanel.js';
import { SettingsDrawer } from './settings/SettingsDrawer.js';
import { TourOverlay } from './tour/TourOverlay.js';
import type { Settings } from './engine/types.js';
import { createBrowserEngine } from './engine/createEngine.js';

export function App(): JSX.Element {
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Created once per mount; the engine owns its store, predictor, speaker and input adapters.
  const [engine] = useState(createBrowserEngine);

  useEffect(() => {
    engine.start();

    const params = new URLSearchParams(window.location.search);
    const boardId = params.get('board');
    if (boardId) {
      engine.setBoard(boardId);
    }

    if (params.get('tour') === '1') {
      engine.startTour();
    }

    return () => {
      engine.stop();
    };
  }, [engine]);

  const handleSettingsChange = (patch: Partial<Settings>): void => {
    engine.setSettings(patch);
  };

  const handleSetupComplete = (choice: SetupChoice): void => {
    if (choice.blinkThreshold !== null) {
      engine.setBlinkThreshold(choice.blinkThreshold);
    }
    engine.setSettings({
      setupDone: true,
      inputType: choice.inputType,
      calmMode: choice.calmMode,
    });
  };

  const handleTourStart = (): void => {
    engine.startTour();
  };

  const handleTourEnd = (): void => {
    engine.endTour();
  };

  const handleSelectSlot = (id: string): void => {
    engine.selectSlot(id);
  };

  const handleBoardChange = (boardId: string): void => {
    engine.setBoard(boardId);
  };

  return (
    <EngineProvider store={engine.store}>
      <AppContent
        settingsOpen={settingsOpen}
        onSettingsOpen={() => {
          setSettingsOpen(true);
        }}
        onSettingsClose={() => {
          setSettingsOpen(false);
        }}
        onSettingsChange={handleSettingsChange}
        onSetupComplete={handleSetupComplete}
        onTourStart={handleTourStart}
        onTourEnd={handleTourEnd}
        onSelectSlot={handleSelectSlot}
        onBoardChange={handleBoardChange}
        onPartnerTranscript={(text) => {
          engine.setPartnerUtterance(text);
        }}
      />
    </EngineProvider>
  );
}

interface AppContentProps {
  settingsOpen: boolean;
  onSettingsOpen: () => void;
  onSettingsClose: () => void;
  onSettingsChange: (patch: Partial<Settings>) => void;
  onSetupComplete: (choice: SetupChoice) => void;
  onTourStart: () => void;
  onTourEnd: () => void;
  onSelectSlot: (id: string) => void;
  onBoardChange: (boardId: string) => void;
  onPartnerTranscript: (text: string) => void;
}

function AppContent({
  settingsOpen,
  onSettingsOpen,
  onSettingsClose,
  onSettingsChange,
  onSetupComplete,
  onTourStart,
  onTourEnd,
  onSelectSlot,
  onBoardChange,
  onPartnerTranscript,
}: AppContentProps): JSX.Element {
  const setupDone = useSeance((s) => s.settings.setupDone);
  const firstSelectionDone = useSeance((s) => s.firstSelectionDone);
  const calmMode = useSeance((s) => s.settings.calmMode);
  const switchKey = useSeance((s) => s.settings.switchKey);
  const activeBoard = useSeance((s) => s.activeBoard);

  useEffect(() => {
    if (calmMode) {
      document.documentElement.setAttribute('data-mode', 'calm');
    } else {
      document.documentElement.removeAttribute('data-mode');
    }
  }, [calmMode]);

  return (
    <>
      <Header
        firstSelectionDone={firstSelectionDone}
        activeBoard={activeBoard}
        onTourClick={onTourStart}
        onSettingsClick={onSettingsOpen}
        onBoardChange={onBoardChange}
      />
      <Board onSelectSlot={onSelectSlot} />
      <PartnerQuestion />
      <ComposeBar onPartnerTranscript={onPartnerTranscript} />
      <SpokenBanner />
      <LiveRegion />
      {!setupDone && <SetupPanel onComplete={onSetupComplete} switchKey={switchKey} />}
      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={onSettingsClose}
        onSettingsChange={onSettingsChange}
      />
      <TourOverlay onEnd={onTourEnd} />
    </>
  );
}
