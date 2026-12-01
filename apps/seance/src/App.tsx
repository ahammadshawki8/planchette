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
import { parseImport } from './engine/personalData.js';
import styles from './App.module.css';

export function App(): JSX.Element {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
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

  const handleExportData = (): void => {
    const data = engine.exportPersonalData();
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'planchette-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportData = (file: File): void => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const result = parseImport(text);
      if (result.ok) {
        engine.importPersonalData(result.data);
        setImportError(null);
        setSettingsOpen(false);
      } else {
        setImportError(result.error);
      }
    };
    reader.onerror = () => {
      setImportError('Failed to read file');
    };
    reader.readAsText(file);
  };

  const handleDeleteData = (): void => {
    // Clear all planchette:v1:* keys
    const keys = Object.keys(localStorage);
    keys.forEach((key) => {
      if (key.startsWith('planchette:v1:')) {
        localStorage.removeItem(key);
      }
    });

    engine.resetPersonalData();

    setSettingsOpen(false);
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
        onExportData={handleExportData}
        onImportData={handleImportData}
        onDeleteData={handleDeleteData}
        onTestVoice={() => {
          engine.testVoice();
        }}
        importError={importError}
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
  onExportData: () => void;
  onImportData: (file: File) => void;
  onDeleteData: () => void;
  onTestVoice: () => void;
  importError: string | null;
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
  onExportData,
  onImportData,
  onDeleteData,
  onTestVoice,
  importError,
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
    <div className={styles.app}>
      <Header
        firstSelectionDone={firstSelectionDone}
        activeBoard={activeBoard}
        onTourClick={onTourStart}
        onSettingsClick={onSettingsOpen}
        onBoardChange={onBoardChange}
      />
      <main className={styles.main}>
        <section className={styles.message} aria-label="Message">
          <PartnerQuestion />
          <ComposeBar onPartnerTranscript={onPartnerTranscript} />
          <SpokenBanner />
        </section>
        <Board onSelectSlot={onSelectSlot} />
      </main>
      <LiveRegion />
      {!setupDone && <SetupPanel onComplete={onSetupComplete} switchKey={switchKey} />}
      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={onSettingsClose}
        onSettingsChange={onSettingsChange}
        onExportData={onExportData}
        onImportData={onImportData}
        onDeleteData={onDeleteData}
        onTestVoice={onTestVoice}
      />
      {importError && (
        <div className={styles.toast} role="alert">
          {importError}
        </div>
      )}
      <TourOverlay onEnd={onTourEnd} />
    </div>
  );
}
