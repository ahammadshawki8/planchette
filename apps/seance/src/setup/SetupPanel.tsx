import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type JSX } from 'react';
import {
  BlinkAdapter,
  Calibration,
  KeyboardAdapter,
  SignalProcessor,
  type CalibrationState,
  type SignalAdapter,
  type SignalSample,
} from '@planchette/core';
import { Camera, Check, Cpu, Keyboard, X } from 'lucide-react';
import { Ghost } from '../guide/Ghost.js';
import { CameraView } from '../camera/CameraView.js';
import { t } from '../i18n/t.js';
import { serialSwitch, type SerialSwitch } from '../hardware/serialSwitch.js';
import type { InputType } from '../engine/types.js';
import styles from './SetupPanel.module.css';

export interface SetupChoice {
  inputType: InputType;
  /** Threshold from a successful camera calibration, otherwise null. */
  blinkThreshold: number | null;
  calmMode: boolean;
  /** True when setup ran to the end (not skipped): offer the guided tour next. */
  offerTour?: boolean;
}

export interface SetupPanelProps {
  onComplete: (choice: SetupChoice) => void;
  switchKey?: string;
  /** Injected for tests; defaults to the real core adapters. */
  createSwitchAdapter?: (switchKey: string) => SignalAdapter;
  createBlinkAdapter?: () => SignalAdapter;
  /** Calibration gives up after this long (REQ-2.5). */
  calibrationTimeoutMs?: number;
  /** The Arduino switch (injected for tests). */
  hardware?: SerialSwitch;
}

type Step = 'input' | 'hardware' | 'switchTest' | 'camera' | 'calmMode';
const MIN_CONFIDENCE = 0.5;
const defaultSwitchAdapter = (key: string): SignalAdapter =>
  new KeyboardAdapter({ triggerKey: key });
const defaultBlinkAdapter = (): SignalAdapter => new BlinkAdapter();

export function SetupPanel({
  onComplete,
  switchKey = ' ',
  createSwitchAdapter = defaultSwitchAdapter,
  createBlinkAdapter = defaultBlinkAdapter,
  calibrationTimeoutMs = 20000,
  hardware = serialSwitch,
}: SetupPanelProps): JSX.Element {
  const hardwareStatus = useSyncExternalStore(hardware.subscribe, hardware.getStatus);
  const [step, setStep] = useState<Step>('input');
  const [inputType, setInputType] = useState<InputType>('keyboard');
  const [switchTestDone, setSwitchTestDone] = useState(false);
  const [calibration, setCalibration] = useState<CalibrationState | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [calm, setCalm] = useState(false);
  const stepRef = useRef<HTMLDivElement>(null);
  // The calibrating camera, shared with the live preview.
  const cameraRef = useRef<SignalAdapter | null>(null);
  const sampleListeners = useRef(new Set<(sample: SignalSample) => void>());
  const getCameraStream = useCallback(
    () => (cameraRef.current as { mediaStream?: MediaStream | null } | null)?.mediaStream ?? null,
    [],
  );
  const subscribeSamples = useCallback((listener: (sample: SignalSample) => void) => {
    sampleListeners.current.add(listener);
    return () => {
      sampleListeners.current.delete(listener);
    };
  }, []);

  // Move focus into each new step so Space never re-activates the previous button.
  useEffect(() => {
    stepRef.current?.focus();
  }, [step]);

  // Switch test: one SELECT intent from the switch completes it.
  useEffect(() => {
    if (step !== 'switchTest') return undefined;
    const adapter = createSwitchAdapter(switchKey);
    const processor = new SignalProcessor();
    adapter.onSample((sample) => {
      const intent = processor.processSample(sample, performance.now());
      if (intent?.kind === 'SELECT') setSwitchTestDone(true);
    });
    void adapter.start();
    return () => {
      adapter.stop();
    };
  }, [step, switchKey, createSwitchAdapter]);

  // Camera calibration: baseline, three blinks, confidence (REQ-2.4, REQ-2.5).
  useEffect(() => {
    if (step !== 'camera') return undefined;
    const adapter = createBlinkAdapter();
    cameraRef.current = adapter;
    const cal = new Calibration();
    let finished = false;
    const timer = window.setTimeout(() => {
      if (finished) return;
      cal.failWithTimeout();
      setCalibration(cal.getCalibrationState());
    }, calibrationTimeoutMs);
    adapter.onError(() => {
      setCameraError(true);
    });
    adapter.onSample((sample) => {
      for (const listener of sampleListeners.current) listener(sample);
      if (finished) return;
      const state = cal.processSample(sample);
      if (state.phase === 'done' || state.phase === 'error') finished = true;
      setCalibration(state);
    });
    void adapter.start();
    return () => {
      window.clearTimeout(timer);
      adapter.stop();
      cameraRef.current = null;
    };
  }, [step, attempt, createBlinkAdapter, calibrationTimeoutMs]);

  const confidence = calibration?.result?.confidence ?? null;
  const calibrated = calibration?.phase === 'done' && (confidence ?? 0) >= MIN_CONFIDENCE;
  const calibrationFailed =
    cameraError ||
    calibration?.phase === 'error' ||
    (calibration?.phase === 'done' && (confidence ?? 0) < MIN_CONFIDENCE);

  const finish = (): void => {
    const threshold = inputType === 'blink' ? (calibration?.result?.threshold ?? null) : null;
    onComplete({ inputType, blinkThreshold: threshold, calmMode: calm, offerTour: true });
  };

  const useKeyboard = (): void => {
    setInputType('keyboard');
    setCameraError(false);
    setCalibration(null);
    setStep('switchTest');
  };

  const tryAgain = (): void => {
    setCameraError(false);
    setCalibration(null);
    setAttempt((n) => n + 1);
  };

  const stepIndex = step === 'input' ? 0 : step === 'calmMode' ? 2 : 1;
  const percent = Math.round((confidence ?? 0) * 100);

  return (
    <div className={styles.scrim} data-switch-ignore="">
      <section
        className={styles.card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-heading"
      >
        <header className={styles.head}>
          <Ghost size={44} mood={step === 'camera' && !calibrationFailed ? 'thinking' : 'idle'} />
          <div className={styles.titles}>
            <h2 id="setup-heading" className={styles.heading}>
              {t('setupHeading')}
            </h2>
            <p className={styles.greeting}>Hi, I am your guide. This takes a minute.</p>
          </div>
          <ol className={styles.progress} aria-label={`Step ${String(stepIndex + 1)} of 3`}>
            {[0, 1, 2].map((i) => (
              <li key={i} data-state={i < stepIndex ? 'done' : i === stepIndex ? 'now' : 'next'} />
            ))}
          </ol>
        </header>

        <div ref={stepRef} tabIndex={-1} className={styles.step}>
          {step === 'input' && (
            <>
              <p className={styles.prompt}>{t('setupChooseInput')}</p>
              <div className={styles.choices}>
                <button
                  type="button"
                  className={styles.choice}
                  onClick={() => {
                    setInputType('keyboard');
                    setStep('switchTest');
                  }}
                >
                  <Keyboard size={22} aria-hidden="true" className={styles.choiceIcon} />
                  <span className={styles.choiceTitle}>{t('setupKeyboard')}</span>
                  <span className={styles.choiceText}>
                    Hold Space, a switch or any key for half a second.
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.choice}
                  onClick={() => {
                    setInputType('blink');
                    setStep('camera');
                  }}
                >
                  <Camera size={22} aria-hidden="true" className={styles.choiceIcon} />
                  <span className={styles.choiceTitle}>{t('setupBlink')}</span>
                  <span className={styles.choiceText}>
                    A long, deliberate blink selects. Video stays on this device.
                  </span>
                </button>
                <button
                  type="button"
                  className={styles.choice}
                  disabled={hardwareStatus.state === 'unsupported'}
                  onClick={() => {
                    setInputType('keyboard');
                    setStep(hardwareStatus.state === 'connected' ? 'switchTest' : 'hardware');
                  }}
                >
                  <Cpu size={22} aria-hidden="true" className={styles.choiceIcon} />
                  <span className={styles.choiceTitle}>Arduino switch</span>
                  <span className={styles.choiceText}>
                    {hardwareStatus.state === 'unsupported'
                      ? 'A button or sensor on a USB board. Needs Chrome or Edge on a computer.'
                      : 'A button, pedal or touchless sensor on a USB board.'}
                  </span>
                </button>
              </div>
            </>
          )}

          {step === 'hardware' && (
            <>
              <p className={styles.prompt}>Plug in the board, then connect it.</p>
              <p className={styles.choiceText}>
                Upload hardware/arduino/planchette-switch to it once (see the README). Wire a button
                between pin 2 and GND, or an IR sensor to pin 3.
              </p>
              {hardwareStatus.state === 'error' && hardwareStatus.message !== null && (
                <p className={styles.choiceText} role="alert">
                  Could not use the board: {hardwareStatus.message}
                </p>
              )}
              <div className={styles.row}>
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => {
                    setStep('input');
                  }}
                >
                  Back
                </button>
                <button
                  type="button"
                  className={styles.primary}
                  disabled={hardwareStatus.state === 'connecting'}
                  onClick={() => {
                    hardware.setKey(switchKey);
                    void hardware.connect().then(() => {
                      if (hardware.getStatus().state === 'connected') setStep('switchTest');
                    });
                  }}
                >
                  {hardwareStatus.state === 'connecting'
                    ? 'Choose the board...'
                    : 'Connect Arduino'}
                </button>
              </div>
            </>
          )}

          {step === 'switchTest' && (
            <>
              <p className={styles.prompt}>{t('setupSwitchTest')}</p>
              {switchTestDone ? (
                <>
                  <p className={styles.success} role="status">
                    <Check size={20} aria-hidden="true" />
                    {t('setupSwitchTestSuccess')}
                  </p>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => {
                      setStep('calmMode');
                    }}
                  >
                    {t('setupNext')}
                  </button>
                </>
              ) : (
                <p className={styles.waiting}>
                  <span className={styles.pulse} aria-hidden="true" />
                  {t('setupWaiting')}
                </p>
              )}
            </>
          )}

          {step === 'camera' && (
            <>
              {calibrationFailed ? (
                <>
                  <p className={styles.error} role="alert">
                    <X size={20} aria-hidden="true" />
                    {cameraError ? t('setupCameraFallback') : t('setupCalibrationLow')}
                  </p>
                  <div className={styles.row}>
                    <button type="button" className={styles.secondary} onClick={tryAgain}>
                      {t('setupTryAgain')}
                    </button>
                    <button type="button" className={styles.primary} onClick={useKeyboard}>
                      {t('setupUseKeyboard')}
                    </button>
                  </div>
                </>
              ) : calibrated ? (
                <>
                  <p className={styles.prompt}>{t('setupCameraConfidence')}</p>
                  <div
                    className={styles.meter}
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-label={t('setupCameraConfidence')}
                  >
                    <span className={styles.meterFill} style={{ width: `${String(percent)}%` }} />
                    <strong className={styles.meterValue}>{percent}%</strong>
                  </div>
                  <button
                    type="button"
                    className={styles.primary}
                    onClick={() => {
                      setStep('calmMode');
                    }}
                  >
                    {t('setupNext')}
                  </button>
                </>
              ) : (
                <>
                  <CameraView
                    size="large"
                    getStream={getCameraStream}
                    subscribe={subscribeSamples}
                    threshold={0.5}
                  />
                  <p className={styles.waiting}>
                    <span className={styles.pulse} aria-hidden="true" />
                    {calibration?.phase === 'blinks'
                      ? t('setupCameraBlink')
                      : t('setupCameraBaseline')}
                  </p>
                </>
              )}
            </>
          )}

          {step === 'calmMode' && (
            <>
              <label className={styles.toggle}>
                <input
                  type="checkbox"
                  className={styles.switch}
                  checked={calm}
                  onChange={(e) => {
                    setCalm(e.target.checked);
                  }}
                />
                <span className={styles.toggleText}>
                  <span className={styles.choiceTitle}>{t('setupCalmMode')}</span>
                  <span className={styles.choiceText}>
                    Black and white, no glow and no motion. You can change it in Settings.
                  </span>
                </span>
              </label>
              <button type="button" className={styles.primary} onClick={finish}>
                {t('setupDone')}
              </button>
            </>
          )}
        </div>

        <footer className={styles.foot}>
          <button
            type="button"
            className={styles.skip}
            onClick={() => {
              onComplete({ inputType: 'keyboard', blinkThreshold: null, calmMode: false });
            }}
          >
            {t('setupSkip')}
          </button>
          <span className={styles.footNote}>Starts with the keyboard switch</span>
        </footer>
      </section>
    </div>
  );
}
