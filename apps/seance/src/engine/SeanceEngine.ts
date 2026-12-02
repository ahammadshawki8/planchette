import {
  transition,
  TimerDriver,
  SignalProcessor,
  PersonalCache,
  type Candidate,
  type ChooserState,
  type ChooserConfig,
  type ChooserEvent,
  type ChooserOutput,
  type IntentEvent,
  type SignalAdapter,
  type SignalSample,
  type Predictor,
} from '@planchette/core';
import { EngineStore } from './store.js';
import { prepareCandidates } from './candidates.js';
import { applyCandidate, undoCompose, currentPrefix } from './compose.js';
import type { SpeakOptions, Speaker } from './Speaker.js';
import { validateSettings, type SettingsStorage } from './settings.js';
import { DEFAULT_SETTINGS } from '../data/defaults.js';
import { getBoard } from '../boards/index.js';
import { buildExport, type DataExport } from './personalData.js';
import type { ComposeState, EngineState, Settings, InputType } from './types.js';
import { createTourDriver } from './tourScript.js';

export interface EngineDeps {
  predictor: Predictor;
  speaker: Speaker;
  storage: SettingsStorage;
  createAdapter: (type: InputType | 'scripted') => SignalAdapter;
  /** Monotonic clock for dwell and signal timing. */
  now: () => number;
  /** Wall clock for spoken history (exported to Familiar); defaults to Date.now. */
  wallClock?: () => number;
  setTimeout: (fn: () => void, ms: number) => number;
  clearTimeout: (id: number) => void;
  /** Optional; defaults to the prefers-reduced-motion media query when matchMedia exists. */
  prefersReducedMotion?: () => boolean;
  /** Optional; defaults to checking document.activeElement (REQ-2.8). */
  isSwitchBlocked?: () => boolean;
  /** Optional hook for saving the personal cache after a spoken line (createEngine provides this). */
  savePersonalCache?: () => void;
  /** The predictor's personal cache: spoken lines are recorded into it (C8). */
  personalCache?: PersonalCache;
}

/** True when focus is in a text field or a `[data-switch-ignore]` region (REQ-2.8). */
export function isSwitchIgnoredTarget(el: Element | null): boolean {
  if (el === null) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return el.closest('[data-switch-ignore]') !== null;
}

/** A custom board's slots as a normalized candidate distribution. */
function boardCandidates(id: string): Candidate[] {
  const board = getBoard(id);
  const raw = board.slots.map((slot) => ({
    id: slot.candidateId,
    label: slot.label,
    kind: slot.kind,
    score: board.defaultScores?.[slot.candidateId] ?? 1,
  }));
  const sum = raw.reduce((acc, c) => acc + c.score, 0);
  return raw.map((c) => ({ ...c, score: c.score / sum }));
}

function activeElementBlocksSwitch(): boolean {
  return typeof document !== 'undefined' && isSwitchIgnoredTarget(document.activeElement);
}

function mediaPrefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

interface PendingPrediction {
  requestId: number;
  candidates: Candidate[];
}

export class SeanceEngine {
  public readonly store: EngineStore;
  private nextRequestId = 1;
  private pendingPrediction: PendingPrediction | null = null;
  private timerDriver: TimerDriver | null = null;
  private signalProcessor: SignalProcessor | null = null;
  private currentAdapter: SignalAdapter | null = null;
  private confirmTicks = 0;
  private started = false;
  private blinkThreshold: number | null = null;
  private readonly signalListeners = new Set<(sample: SignalSample) => void>();
  /** While a guided tour talks, the switch belongs to the tour, not the board. */
  private inputPaused = false;

  constructor(private readonly deps: EngineDeps) {
    const initialState = this.createInitialState();
    this.store = new EngineStore(initialState);
  }

  private createInitialState(): EngineState {
    const settings = this.deps.storage.load() ?? DEFAULT_SETTINGS;
    const quickPhrases = settings.quickPhrases;
    const rawCandidates: Candidate[] = [];
    const prepared = prepareCandidates(rawCandidates, quickPhrases);

    const config = this.buildChooserConfig(settings);
    const placeholderState: ChooserState = {
      phase: 'scanning',
      groups: [],
      highlightedGroupIndex: 0,
      dwellMs: config.dwellMs,
      missedCycles: 0,
      history: [],
      chosen: null,
    };
    const output = transition(placeholderState, { kind: 'RESET', candidates: prepared }, config);
    const chooser = output.state;

    return {
      chooser,
      candidates: new Map(prepared.map((c) => [c.id, c])),
      compose: { text: '', undo: [] },
      speak: { status: 'idle', banner: null },
      history: [],
      settings,
      input: { active: settings.inputType, notice: null },
      tour: { running: false, caption: null },
      firstSelectionDone: false,
      storageAvailable: this.deps.storage.available,
      announcement: null,
      partnerUtterance: '',
      activeBoard: 'spirit',
      boardSelections: [],
    };
  }

  private buildChooserConfig(settings: Settings): ChooserConfig {
    const reducedMotion =
      settings.calmMode || (this.deps.prefersReducedMotion ?? mediaPrefersReducedMotion)();

    return {
      // Three groups: fewer switch presses per character than binary halving (benchmark).
      k: 3,
      dwellMs: settings.dwellMs,
      minDwellMs: 800,
      maxDwellMs: 2400,
      dwellDecayMs: 50,
      missedCycleBoostMs: 200,
      controlFloorScore: 0.02,
      reducedMotion,
    };
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    // Load the on-device natural voice in the background, so the first message can use it.
    this.deps.setTimeout(() => {
      this.deps.speaker.warmUp?.(this.speakOptions());
    }, 4000);
    const state = this.store.getSnapshot();
    this.startAdapter(state.settings.inputType);
    this.requestPrediction();
    this.timerDriver = new TimerDriver(
      (event) => {
        this.onTimerEvent(event);
      },
      () => this.store.getSnapshot().chooser.dwellMs,
    );
    this.timerDriver.start();
  }

  stop(): void {
    this.started = false;
    this.timerDriver?.stop();
    this.timerDriver = null;
    this.signalProcessor?.reset();
    this.signalProcessor = null;
    this.currentAdapter?.stop();
    this.currentAdapter = null;
  }

  private startAdapter(type: InputType | 'scripted'): void {
    this.currentAdapter?.stop();
    const adapter = this.deps.createAdapter(type);
    this.currentAdapter = adapter;
    this.signalProcessor =
      this.blinkThreshold !== null && type === 'blink'
        ? new SignalProcessor({ threshold: this.blinkThreshold })
        : new SignalProcessor();
    this.updateState((s) => ({ ...s, input: { active: s.settings.inputType, notice: null } }));

    // A failing camera falls back to the keyboard switch with a visible notice (REQ-2.6).
    adapter.onError((err) => {
      console.error('Input adapter error:', err);
      if (this.currentAdapter !== adapter) return;
      if (type === 'blink') {
        this.startAdapter('keyboard');
        this.updateState((s) => ({
          ...s,
          input: { active: 'keyboard', notice: 'Camera not available. Using the keyboard switch.' },
        }));
      }
    });

    this.currentAdapter.onSample((sample: SignalSample) => {
      for (const listener of this.signalListeners) listener(sample);
      if (this.inputPaused) return;
      if ((this.deps.isSwitchBlocked ?? activeElementBlocksSwitch)()) return;
      const intent = this.signalProcessor?.processSample(sample, this.deps.now());
      if (intent) {
        this.onIntent(intent);
      }
    });

    adapter.start().catch((err: unknown) => {
      console.error('Adapter failed to start:', err);
      if (this.currentAdapter !== adapter || type === 'keyboard') return;
      this.startAdapter('keyboard');
      this.updateState((s) => ({
        ...s,
        input: { active: 'keyboard', notice: 'Input device not available. Using keyboard.' },
      }));
    });
  }

  /** Raw switch or blink samples, for the camera preview's blink meter. Returns unsubscribe. */
  subscribeSignal(listener: (sample: SignalSample) => void): () => void {
    this.signalListeners.add(listener);
    return () => {
      this.signalListeners.delete(listener);
    };
  }

  /** Hands the switch to (true) or back from (false) the guided tour. */
  setInputPaused(paused: boolean): void {
    this.inputPaused = paused;
  }

  /** The camera stream while blink input runs, otherwise null. */
  cameraStream(): MediaStream | null {
    const adapter = this.currentAdapter as { mediaStream?: MediaStream | null } | null;
    return adapter?.mediaStream ?? null;
  }

  /** The score at which a blink counts as a selection. */
  blinkThresholdValue(): number {
    return this.blinkThreshold ?? 0.5;
  }

  /** Applies a blink threshold from camera calibration (REQ-2.4). */
  setBlinkThreshold(threshold: number): void {
    this.blinkThreshold = threshold;
    if (this.started && this.store.getSnapshot().settings.inputType === 'blink') {
      this.startAdapter('blink');
    }
  }

  private onIntent(intent: IntentEvent): void {
    if (intent.kind === 'SELECT') {
      this.dispatch({ kind: 'SELECT', confirmedIntentional: true });
      this.updateState((s) => ({ ...s, firstSelectionDone: true }));
    } else if (intent.kind === 'UNDO') {
      const state = this.store.getSnapshot();
      if (state.speak.status === 'confirming') {
        this.cancelConfirmation();
      } else if (state.chooser.phase === 'descending') {
        // Backing out of a group (for example after an accidental press) steps up one level and
        // leaves the text alone.
        this.dispatch({ kind: 'UNDO' });
      } else {
        this.dispatch({ kind: 'UNDO' });
        this.updateState((s) => ({ ...s, compose: undoCompose(s.compose) }));
        this.pendingPrediction = null;
      }
    }
  }

  private dispatch(event: ChooserEvent): void {
    const state = this.store.getSnapshot();
    const config = this.buildChooserConfig(state.settings);
    const prevPhase = state.chooser.phase;
    const output = transition(state.chooser, event, config);

    this.handleOutput(output, prevPhase);
    // A selection, undo or new distribution starts a fresh full dwell, so the newly highlighted
    // group is never cut short by a tick that was already scheduled.
    // Not while a tick is being handled: TimerDriver schedules the next tick after its callback
    // returns, and resetting inside the callback would leave two tick chains running.
    if (event.kind !== 'DWELL_TICK' && !this.inTick) this.timerDriver?.reset();
  }

  private handleOutput(output: ChooserOutput, prevPhase: string): void {
    if (output.kind === 'STATE_CHANGED') {
      const newPhase = output.state.phase;
      this.updateState((s) => ({ ...s, chooser: output.state }));

      if (newPhase === 'confirming' && prevPhase !== 'confirming') {
        this.confirmTicks = 0;
        this.updateState((s) => ({ ...s, speak: { status: 'confirming', banner: null } }));
        this.prepareSpeech();
      }

      if (prevPhase === 'undo_window' && newPhase === 'scanning' && this.pendingPrediction) {
        const pending = this.pendingPrediction;
        this.pendingPrediction = null;
        this.applyPrepared(pending.candidates);
      }
    } else if (output.kind === 'CHOSEN') {
      this.updateState((s) => ({ ...s, chooser: output.state }));
      this.handleChosen(output.candidate);
    }
  }

  private handleChosen(candidate: Candidate): void {
    const state = this.store.getSnapshot();
    const isCustomBoard = state.activeBoard !== 'spirit';

    if (candidate.id === 'control:SPEAK') {
      this.confirmTicks = 0;

      const textToSpeak = isCustomBoard
        ? getBoard(state.activeBoard).compose(state.boardSelections)
        : state.compose.text;

      if (textToSpeak.trim().length === 0) {
        this.updateState((s) => ({
          ...s,
          speak: { status: 'idle', banner: 'Nothing to say yet' },
        }));
        if (!isCustomBoard) {
          this.requestPrediction();
        }
      } else {
        const displayText = this.capitalizeFirst(textToSpeak);
        void this.deps.speaker
          .speak(displayText, this.speakOptions())
          .then(() => {
            // Speech completed
          })
          .catch((err) => {
            console.error('Speech failed:', err);
          });
        this.updateState((s) => ({
          ...s,
          speak: { status: 'speaking', banner: displayText },
          history: [
            { text: displayText, atMs: (this.deps.wallClock ?? Date.now)() },
            ...s.history,
          ].slice(0, 20),
          compose: { text: '', undo: [] },
          boardSelections: [],
          partnerUtterance: '',
        }));

        // Record the spoken line into the personal cache (C8)
        if (!state.tour.running) {
          const cache = this.deps.personalCache;
          if (cache) {
            const words = displayText.split(/\s+/).filter((w) => w.length > 0);
            words.forEach((word) => {
              cache.record({
                id: `word:${word.toLowerCase()}`,
                label: word,
                kind: 'word',
                score: 1,
              });
            });
            cache.record({
              id: `phrase:${displayText}`,
              label: displayText,
              kind: 'phrase',
              score: 1,
            });
            this.deps.savePersonalCache?.();
          }
        }

        this.requestPrediction();
      }
    } else if (candidate.id === 'control:BACKSPACE' && isCustomBoard) {
      const newSelections = [...state.boardSelections];
      newSelections.pop();
      this.updateState((s) => ({ ...s, boardSelections: newSelections }));
      this.announceCandidate(candidate);
      this.requestPrediction();
    } else if (isCustomBoard) {
      this.updateState((s) => ({
        ...s,
        boardSelections: [...s.boardSelections, candidate.id],
      }));
      this.announceCandidate(candidate);
      this.requestPrediction();
    } else {
      const newCompose = applyCandidate(state.compose, candidate);
      this.updateState((s) => ({ ...s, compose: newCompose }));
      this.announceCandidate(candidate);
      this.requestPrediction();
    }
  }

  private capitalizeFirst(text: string): string {
    const sentences = text.split('. ');
    return sentences
      .map((s) => {
        const trimmed = s.trim();
        if (trimmed.length === 0) return '';
        return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
      })
      .join('. ');
  }

  private announceCandidate(candidate: Candidate): void {
    const text = candidate.label === ' ' ? 'SPACE' : candidate.label;
    this.updateState((s) => ({
      ...s,
      announcement: { text, seq: (s.announcement?.seq ?? 0) + 1 },
    }));
  }

  /** Timer events: counts DWELL_TICKs during the speak confirmation (REQ-3.3). */
  private inTick = false;

  private onTimerEvent(event: ChooserEvent): void {
    this.inTick = true;
    try {
      this.handleTimerEvent(event);
    } finally {
      this.inTick = false;
    }
  }

  private handleTimerEvent(event: ChooserEvent): void {
    if (event.kind === 'DWELL_TICK' && this.store.getSnapshot().speak.status === 'confirming') {
      this.confirmTicks++;
      if (this.confirmTicks >= 3) {
        this.cancelConfirmation();
        return;
      }
    }
    this.dispatch(event);
  }

  private cancelConfirmation(): void {
    this.confirmTicks = 0;
    const state = this.store.getSnapshot();
    const pending = this.pendingPrediction;
    this.pendingPrediction = null;
    this.updateState((s) => ({ ...s, speak: { status: 'idle', banner: null } }));
    if (pending) {
      this.applyPrepared(pending.candidates);
    } else if (state.chooser.phase === 'confirming') {
      this.dispatch({ kind: 'CANDIDATES', candidates: Array.from(state.candidates.values()) });
    }
  }

  /**
   * Never dispatches CANDIDATES during the undo window or a speak confirmation (P-SEA-8):
   * the result waits as pending and is applied when that window ends.
   */
  private deliverPrediction(requestId: number, prepared: Candidate[]): void {
    const state = this.store.getSnapshot();
    // A letter prediction that lands after the user switched to a custom board is dropped.
    const forCustom = prepared.every((c) => !c.id.startsWith('char:'));
    if ((state.activeBoard !== 'spirit') !== forCustom) return;
    if (state.chooser.phase === 'undo_window' || state.speak.status === 'confirming') {
      this.pendingPrediction = { requestId, candidates: prepared };
      return;
    }
    this.pendingPrediction = null;
    this.applyPrepared(prepared);
  }

  /** Puts a prepared distribution on the board and rescans it. */
  private applyPrepared(prepared: Candidate[]): void {
    this.updateState((s) => ({ ...s, candidates: new Map(prepared.map((c) => [c.id, c])) }));
    this.dispatch({ kind: 'CANDIDATES', candidates: prepared });
  }

  private requestPrediction(): void {
    const state = this.store.getSnapshot();
    if (state.activeBoard !== 'spirit') {
      // Custom boards have fixed slots: rescan them instead of predicting letters.
      this.deliverPrediction(this.nextRequestId++, boardCandidates(state.activeBoard));
      return;
    }
    const prefix = currentPrefix(state.compose.text);
    const requestId = this.nextRequestId++;

    this.deps.predictor
      .predict({
        prefix,
        // The core contract: the text before the current word (the prefix is passed separately).
        sentenceSoFar: state.compose.text.slice(0, state.compose.text.length - prefix.length),
        partnerUtterance: state.partnerUtterance,
        hourOfDay: new Date().getHours(),
        privacy: state.settings.privacyMode,
      })
      .then((raw) => {
        if (requestId < this.nextRequestId - 1) {
          return;
        }
        this.deliverPrediction(requestId, prepareCandidates(raw, state.settings.quickPhrases));
      })
      .catch((err: unknown) => {
        console.error('Prediction failed:', err);
        this.deliverPrediction(requestId, prepareCandidates([], state.settings.quickPhrases));
      });
  }

  selectSlot(id: string): void {
    const state = this.store.getSnapshot();
    const candidate = state.candidates.get(id);
    if (!candidate) return;
    if (id !== 'control:SPEAK' && state.speak.status === 'confirming') {
      // Choosing anything else abandons the pending speak confirmation.
      this.cancelConfirmation();
    }

    if (id === 'control:SPEAK' && state.speak.status !== 'confirming') {
      this.confirmTicks = 0;
      this.updateState((s) => ({ ...s, speak: { status: 'confirming', banner: null } }));
      this.prepareSpeech();
    } else {
      this.handleChosen(candidate);
    }
  }

  setSettings(patch: Partial<Settings>): void {
    const state = this.store.getSnapshot();
    const newSettings = validateSettings({ ...state.settings, ...patch });
    // Do not persist settings during the tour
    if (!state.tour.running) {
      this.deps.storage.save(newSettings);
    }
    this.updateState((s) => ({
      ...s,
      settings: newSettings,
      chooser:
        newSettings.dwellMs !== state.settings.dwellMs
          ? { ...s.chooser, dwellMs: newSettings.dwellMs }
          : s.chooser,
    }));
    const inputChanged =
      newSettings.inputType !== state.settings.inputType ||
      newSettings.switchKey !== state.settings.switchKey;
    if (this.started && inputChanged) {
      this.startAdapter(newSettings.inputType);
    }
    // Saved phrases live on the board: show an edited list right away, not after the next choice.
    const phrasesChanged =
      JSON.stringify(newSettings.quickPhrases) !== JSON.stringify(state.settings.quickPhrases);
    if (this.started && phrasesChanged) {
      this.requestPrediction();
    }
  }

  /** The user's data for "Export my data" (S9). */
  exportPersonalData(): DataExport {
    const cache = this.deps.personalCache ?? new PersonalCache();
    return buildExport(this.store.getSnapshot(), cache.serialize());
  }

  /** Restores an import (already validated by parseImport): settings, history and adaptation. */
  importPersonalData(data: DataExport): void {
    this.setSettings({ ...data.settings, quickPhrases: data.quickPhrases });
    this.updateState((s) => ({ ...s, history: data.history.slice(0, 20) }));
    this.deps.personalCache?.restore(data.personal);
    this.deps.savePersonalCache?.();
  }

  /** "Delete my data": forget spoken history and personal adaptation, restore default settings. */
  resetPersonalData(): void {
    this.deps.personalCache?.clear();
    this.deps.savePersonalCache?.();
    this.setSettings(DEFAULT_SETTINGS);
    this.updateState((s) => ({ ...s, history: [] }));
  }

  setPartnerUtterance(text: string): void {
    this.updateState((s) => ({ ...s, partnerUtterance: text }));
    this.requestPrediction();
  }

  setBoard(id: string): void {
    // Dynamic import would be async, so we need to import at the top instead
    // The import is added at the top of the file
    const board = getBoard(id);
    this.updateState((s) => ({
      ...s,
      activeBoard: board.id,
      boardSelections: [],
      compose: { text: '', undo: [] },
    }));

    this.pendingPrediction = null;
    if (board.id !== 'spirit') {
      this.applyPrepared(boardCandidates(board.id));
    } else {
      this.requestPrediction();
    }
  }

  private savedTourState: {
    settings: Settings;
    compose: ComposeState;
    adapterType: InputType | 'scripted';
  } | null = null;

  private tourCleanup: (() => void) | null = null;

  private speakOptions(): SpeakOptions {
    const { settings } = this.store.getSnapshot();
    return {
      voiceURI: settings.voiceURI,
      rate: settings.speechRate,
      privacy: settings.privacyMode,
    };
  }

  /** The first GOODBYE: start getting the voice ready so the second one speaks at once. */
  private prepareSpeech(): void {
    const state = this.store.getSnapshot();
    const text =
      state.activeBoard !== 'spirit'
        ? getBoard(state.activeBoard).compose(state.boardSelections)
        : state.compose.text;
    if (text.trim().length > 0) {
      this.deps.speaker.prepare?.(this.capitalizeFirst(text), this.speakOptions());
    }
  }

  /** Speaks a short sample with the current voice settings (the Test button in Settings). */
  testVoice(): void {
    void this.deps.speaker
      .speak('Hello. This is how my voice sounds.', this.speakOptions())
      .catch(() => undefined);
  }

  startTour(): void {
    if (this.store.getSnapshot().tour.running) return;

    const state = this.store.getSnapshot();
    // Save current settings, composition, and adapter type
    this.savedTourState = {
      settings: { ...state.settings },
      compose: { ...state.compose },
      adapterType: state.input.active,
    };

    // Set tour dwell time and reset composition
    const tourSettings = validateSettings({ ...state.settings, dwellMs: 900 });
    this.updateState((s) => ({
      ...s,
      settings: tourSettings,
      chooser: { ...s.chooser, dwellMs: tourSettings.dwellMs },
      compose: { text: '', undo: [] },
      tour: { running: true, caption: null },
    }));

    // Switch to the scripted adapter
    this.startAdapter('scripted');

    // The scripted adapter emits nothing, so a real switch cannot disturb the tour.
    this.tourCleanup = createTourDriver(this, 'i want water', (fn, ms) => {
      const id = this.deps.setTimeout(fn, ms);
      return () => {
        this.deps.clearTimeout(id);
      };
    });
  }

  endTour(): void {
    if (!this.store.getSnapshot().tour.running) return;

    // Clean up the tour driver
    this.tourCleanup?.();
    this.tourCleanup = null;

    const saved = this.savedTourState;
    if (saved) {
      // Restore settings, composition, and adapter
      this.savedTourState = null;
      this.updateState((s) => ({
        ...s,
        settings: saved.settings,
        chooser: { ...s.chooser, dwellMs: saved.settings.dwellMs },
        compose: saved.compose,
        speak: { status: 'idle', banner: null },
        tour: { running: false, caption: null },
      }));
      this.startAdapter(saved.adapterType);
    } else {
      this.updateState((s) => ({ ...s, tour: { running: false, caption: null } }));
    }
  }

  /** Updates the tour caption (called by the tour driver). */
  /** The tour's switch: one SELECT intent, exactly as a held switch would produce. */
  tourSelect(): void {
    if (!this.store.getSnapshot().tour.running) return;
    this.onIntent({ kind: 'SELECT', timestampMs: this.deps.now(), holdDurationMs: 400 });
  }

  setTourCaption(caption: string | null): void {
    this.updateState((s) => ({ ...s, tour: { ...s.tour, caption } }));
  }

  private updateState(updater: (s: EngineState) => EngineState): void {
    const current = this.store.getSnapshot();
    const next = updater(current);
    this.store.set(next);
  }
}
