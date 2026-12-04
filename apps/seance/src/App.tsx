import { useCallback, useEffect, useState, useSyncExternalStore, type JSX } from 'react';
import { EngineProvider, useSeance } from './engine/context.js';
import { Header } from './brand/Header.js';
import { Board } from './board/Board.js';
import { ComposeBar } from './compose/ComposeBar.js';
import { GuideAvatar, GuideLine } from './guide/GuideLine.js';
import { CameraPopout, CameraView, type CameraViewProps } from './camera/CameraView.js';
import { SwitchMonitor } from './hardware/SwitchMonitor.js';
import { serialSwitch } from './hardware/serialSwitch.js';
import { SpokenBanner } from './compose/SpokenBanner.js';
import { LiveRegion } from './compose/LiveRegion.js';
import { SetupPanel, type SetupChoice } from './setup/SetupPanel.js';
import { SettingsDrawer } from './settings/SettingsDrawer.js';
import { TourOverlay } from './tour/TourOverlay.js';
import type { Settings } from './engine/types.js';
import { createBrowserEngine } from './engine/createEngine.js';
import { parseImport } from './engine/personalData.js';
import { Atmosphere } from './atmosphere/Atmosphere.js';
import { GuidedTour } from './tour/GuidedTour.js';
import { installAudioUnlock, whenAudioReady } from './sound/audio.js';
import { Ambience } from './sound/ambience.js';
import styles from './App.module.css';

const TOUR_SEEN_KEY = 'planchette:v1:tourSeen';

/** Whether this browser has already been through Wisp's tour (first visits start with it). */
function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

function markTourSeen(): void {
  try {
    localStorage.setItem(TOUR_SEEN_KEY, '1');
  } catch {
    // Storage unavailable: the tour simply shows again next time.
  }
}

export function App(): JSX.Element {
  const [settingsOpen, setSettingsOpen] = useState(false);
  // A first visit starts with Wisp's tour (setup follows it); the Tour button replays it anytime.
  const [guidedTour, setGuidedTour] = useState(
    () => !tourSeen() && new URLSearchParams(window.location.search).get('tour') !== '1',
  );
  const [importError, setImportError] = useState<string | null>(null);
  // Created once per mount; the engine owns its store, predictor, speaker and input adapters.
  const [engine] = useState(createBrowserEngine);

  useEffect(() => {
    installAudioUnlock();
  }, []);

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
    if (choice.offerTour === true && !tourSeen()) setGuidedTour(true);
  };

  // The Tour button opens Wisp's guided tour; its last step can run the self-playing demo.
  const handleTourStart = (): void => {
    setGuidedTour(true);
  };
  const pauseInput = useCallback(
    (paused: boolean) => {
      engine.setInputPaused(paused);
    },
    [engine],
  );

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

  const getCameraStream = useCallback(() => engine.cameraStream(), [engine]);
  const subscribeSignal = useCallback<CameraViewProps['subscribe']>(
    (listener) => engine.subscribeSignal(listener),
    [engine],
  );

  return (
    <EngineProvider store={engine.store}>
      <AppContent
        tourOpen={guidedTour}
        camera={{
          getStream: getCameraStream,
          subscribe: subscribeSignal,
          threshold: engine.blinkThresholdValue(),
        }}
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
      {guidedTour && (
        <GuidedTour
          onClose={() => {
            markTourSeen();
            setGuidedTour(false);
          }}
          onShowDemo={() => {
            engine.startTour();
          }}
          pauseInput={pauseInput}
          subscribe={subscribeSignal}
        />
      )}
    </EngineProvider>
  );
}

interface AppContentProps {
  /** While the tour runs, setup waits: a first visit is tour first, then setup. */
  tourOpen: boolean;
  camera: CameraViewProps;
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
  tourOpen,
  camera,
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
  const blinkActive = useSeance((s) => s.input.active === 'blink');
  const switchConnected =
    useSyncExternalStore(serialSwitch.subscribe, serialSwitch.getStatus).state === 'connected';
  const [cameraLarge, setCameraLarge] = useState(false);

  // Background sound: eerie by default, a soft pad in calm mode, off in Settings.
  const ambientSound = useSeance((s) => s.settings.ambientSound);
  const [ambience] = useState(() => new Ambience());
  useEffect(() => {
    if (!ambientSound) {
      ambience.stop();
      return undefined;
    }
    return whenAudioReady(() => {
      ambience.start(calmMode ? 'calm' : 'eerie');
    });
  }, [ambientSound, calmMode, ambience]);
  useEffect(
    () => () => {
      ambience.stop();
    },
    [ambience],
  );

  useEffect(() => {
    if (calmMode) {
      document.documentElement.setAttribute('data-mode', 'calm');
    } else {
      document.documentElement.removeAttribute('data-mode');
    }
  }, [calmMode]);

  return (
    <div className={styles.app}>
      <Atmosphere />
      <Header
        firstSelectionDone={firstSelectionDone}
        activeBoard={activeBoard}
        onTourClick={onTourStart}
        onSettingsClick={onSettingsOpen}
        onBoardChange={onBoardChange}
      />
      <main className={styles.main}>
        <section className={styles.message} aria-label="Message" data-tour="message">
          <GuideAvatar />
          <div className={styles.messageBody}>
            <GuideLine />
            <ComposeBar onPartnerTranscript={onPartnerTranscript} />
            <SpokenBanner />
          </div>
        </section>
        {blinkActive && cameraLarge && (
          <CameraPopout
            {...camera}
            onClose={() => {
              setCameraLarge(false);
            }}
          />
        )}
        <Board
          onSelectSlot={onSelectSlot}
          savedFooter={
            blinkActive || switchConnected ? (
              <>
                {blinkActive && (
                  <CameraView
                    {...camera}
                    size="column"
                    label="Camera preview; click for a larger view"
                    onClick={() => {
                      setCameraLarge((v) => !v);
                    }}
                  />
                )}
                {switchConnected && <SwitchMonitor />}
              </>
            ) : undefined
          }
        />
      </main>
      <LiveRegion />
      {!setupDone && !tourOpen && <SetupPanel onComplete={onSetupComplete} switchKey={switchKey} />}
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
