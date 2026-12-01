import { useEffect, useRef, useState, type JSX } from 'react';
import {
  BlinkAdapter,
  Calibration,
  KeyboardAdapter,
  SignalProcessor,
  type CalibrationState,
  type SignalAdapter,
} from '@planchette/core';
import { Check, X } from 'lucide-react';
import { t } from '../i18n/t.js';
import type { InputType } from '../engine/types.js';
import styles from './SetupPanel.module.css';

export interface SetupChoice {
  inputType: InputType;
  /** Threshold from a successful camera calibration, otherwise null. */
  blinkThreshold: number | null;
  calmMode: boolean;
}

export interface SetupPanelProps {
  onComplete: (choice: SetupChoice) => void;
  switchKey?: string;
  /** Injected for tests; defaults to the real core adapters. */
  createSwitchAdapter?: (switchKey: string) => SignalAdapter;
  createBlinkAdapter?: () => SignalAdapter;
  /** Calibration gives up after this long (REQ-2.5). */
  calibrationTimeoutMs?: number;
}

type Step = 'input' | 'switchTest' | 'camera' | 'calmMode';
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
}: SetupPanelProps): JSX.Element {
  const [step, setStep] = useState<Step>('input');
  const [inputType, setInputType] = useState<InputType>('keyboard');
  const [switchTestDone, setSwitchTestDone] = useState(false);
  const [calibration, setCalibration] = useState<CalibrationState | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [calm, setCalm] = useState(false);
  const stepRef = useRef<HTMLDivElement>(null);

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
      if (finished) return;
      const state = cal.processSample(sample);
      if (state.phase === 'done' || state.phase === 'error') finished = true;
      setCalibration(state);
    });
    void adapter.start();
    return () => {
      window.clearTimeout(timer);
      adapter.stop();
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
    onComplete({ inputType, blinkThreshold: threshold, calmMode: calm });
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

  return (
    <aside className={styles.panel} data-switch-ignore="" aria-labelledby="setup-heading">
      <div className={styles.content}>
        <h2 id="setup-heading" className={styles.heading}>
          {t('setupHeading')}
        </h2>

        <div ref={stepRef} tabIndex={-1} className={styles.step}>
          {step === 'input' && (
            <>
              <p className={styles.prompt}>{t('setupChooseInput')}</p>
              <div className={styles.buttons}>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    setInputType('keyboard');
                    setStep('switchTest');
                  }}
                >
                  {t('setupKeyboard')}
                </button>
                <button
                  type="button"
                  className={styles.button}
                  onClick={() => {
                    setInputType('blink');
                    setStep('camera');
                  }}
                >
                  {t('setupBlink')}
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
                    <Check size={24} aria-hidden="true" />
                    {t('setupSwitchTestSuccess')}
                  </p>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => {
                      setStep('calmMode');
                    }}
                  >
                    {t('setupNext')}
                  </button>
                </>
              ) : (
                <p className={styles.waiting}>{t('setupWaiting')}</p>
              )}
            </>
          )}

          {step === 'camera' && (
            <>
              {calibrationFailed ? (
                <>
                  <p className={styles.error} role="alert">
                    <X size={24} aria-hidden="true" />
                    {cameraError ? t('setupCameraFallback') : t('setupCalibrationLow')}
                  </p>
                  <div className={styles.buttons}>
                    <button type="button" className={styles.button} onClick={tryAgain}>
                      {t('setupTryAgain')}
                    </button>
                    <button type="button" className={styles.button} onClick={useKeyboard}>
                      {t('setupUseKeyboard')}
                    </button>
                  </div>
                </>
              ) : calibrated ? (
                <>
                  <p className={styles.prompt}>{t('setupCameraConfidence')}</p>
                  <div
                    className={styles.confidence}
                    role="meter"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round((confidence ?? 0) * 100)}
                    aria-label={t('setupCameraConfidence')}
                  >
                    {Math.round((confidence ?? 0) * 100)}%
                  </div>
                  <button
                    type="button"
                    className={styles.button}
                    onClick={() => {
                      setStep('calmMode');
                    }}
                  >
                    {t('setupNext')}
                  </button>
                </>
              ) : (
                <p className={styles.prompt}>
                  {calibration?.phase === 'blinks'
                    ? t('setupCameraBlink')
                    : t('setupCameraBaseline')}
                </p>
              )}
            </>
          )}

          {step === 'calmMode' && (
            <>
              <label className={styles.prompt}>
                <input
                  type="checkbox"
                  checked={calm}
                  onChange={(e) => {
                    setCalm(e.target.checked);
                  }}
                />{' '}
                {t('setupCalmMode')}
              </label>
              <div className={styles.buttons}>
                <button type="button" className={styles.button} onClick={finish}>
                  {t('setupDone')}
                </button>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          className={styles.skipButton}
          onClick={() => {
            onComplete({ inputType: 'keyboard', blinkThreshold: null, calmMode: false });
          }}
        >
          {t('setupSkip')}
        </button>
      </div>
    </aside>
  );
}
