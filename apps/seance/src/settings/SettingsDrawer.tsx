import { useEffect, useState, useRef, type JSX, type ChangeEvent, type ReactNode } from 'react';
import { useSeance } from '../engine/context.js';
import { DEFAULT_SETTINGS } from '../data/defaults.js';
import { AI_VOICES, AI_VOICE_PREFIX, LOCAL_VOICES, LOCAL_VOICE_PREFIX } from '../engine/voices.js';
import { t } from '../i18n/t.js';
import { QuickPhraseEditor } from './QuickPhraseEditor.js';
import { HardwareSwitch } from './HardwareSwitch.js';
import { Download, Trash2, Upload, Volume2, X } from 'lucide-react';
import styles from './SettingsDrawer.module.css';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsChange: (patch: Partial<import('../engine/types.js').Settings>) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
  onDeleteData: () => void;
  /** Speaks a short sample with the current voice settings. */
  onTestVoice?: () => void;
}

function keyName(key: string): string {
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  return key;
}

export function SettingsDrawer({
  isOpen,
  onClose,
  onSettingsChange,
  onExportData,
  onImportData,
  onDeleteData,
  onTestVoice,
}: SettingsDrawerProps): JSX.Element | null {
  const settings = useSeance((s) => s.settings);
  const storageAvailable = useSeance((s) => s.storageAvailable);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [capturingKey, setCapturingKey] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Stay on screen while the drawer slides out; unmount when the exit has played.
  const [rendered, setRendered] = useState(isOpen);
  if (isOpen && !rendered) setRendered(true);
  const closing = !isOpen && rendered;
  useEffect(() => {
    if (!closing) return undefined;
    const timer = window.setTimeout(() => {
      setRendered(false);
    }, 320);
    return () => {
      window.clearTimeout(timer);
    };
  }, [closing]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent): void => {
      if (!isOpen) return;
      if (capturingKey) {
        e.preventDefault();
        if (e.key !== 'Escape') onSettingsChange({ switchKey: e.key });
        setCapturingKey(false);
        return;
      }
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose, capturingKey, onSettingsChange]);

  if (!isOpen && !rendered) return null;

  const handleDwellChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const value = parseInt(e.target.value, 10);
    onSettingsChange({ dwellMs: Math.max(800, Math.min(2400, value)) });
  };

  const handleSpeechRateChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const value = parseFloat(e.target.value);
    onSettingsChange({ speechRate: Math.max(0.8, Math.min(1.2, value)) });
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (file) {
      onImportData(file);
      // Reset so the same file can be re-imported
      e.target.value = '';
    }
  };

  const handleDeleteClick = (): void => {
    if (deleteConfirm) {
      onDeleteData();
      setDeleteConfirm(false);
    } else {
      setDeleteConfirm(true);
    }
  };

  const voices = getEnglishVoices();

  return (
    <div className={styles.overlay} data-switch-ignore="" data-closing={closing}>
      <button type="button" className={styles.backdrop} aria-label="Close" onClick={onClose} />
      <aside className={styles.drawer} aria-labelledby="settings-heading">
        <header className={styles.header}>
          <h2 id="settings-heading" className={styles.heading}>
            {t('settingsHeading')}
          </h2>
          <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </header>

        <div className={styles.content}>
          {!storageAvailable && (
            <div className={styles.notice}>{t('settingsStorageUnavailable')}</div>
          )}

          <Section title="Scanning">
            <div className={styles.field}>
              <div className={styles.fieldHead}>
                <label htmlFor="dwellMs">{t('settingsDwellTime')}</label>
                <output htmlFor="dwellMs" className={styles.value}>
                  {(settings.dwellMs / 1000).toFixed(1)} s per group
                </output>
              </div>
              <input
                id="dwellMs"
                type="range"
                min="800"
                max="2400"
                step="100"
                value={settings.dwellMs}
                onChange={handleDwellChange}
                className={styles.range}
              />
              <p className={styles.hint}>
                Starting speed; it adapts between 0.8 and 2.4 s as you use it.
              </p>
            </div>

            <div className={styles.row}>
              <span id="inputTypeLabel">{t('settingsInputType')}</span>
              <div className={styles.segmented} role="radiogroup" aria-labelledby="inputTypeLabel">
                {(['keyboard', 'blink'] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    role="radio"
                    aria-checked={settings.inputType === type}
                    onClick={() => {
                      onSettingsChange({ inputType: type });
                    }}
                  >
                    {type === 'keyboard' ? 'Switch' : 'Blink'}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.row}>
              <span id="switchKeyLabel">{t('settingsSwitchKey')}</span>
              <button
                type="button"
                className={styles.keyButton}
                aria-labelledby="switchKeyLabel"
                aria-describedby="switchKeyValue"
                data-capturing={capturingKey}
                onClick={() => {
                  setCapturingKey(true);
                }}
              >
                <span id="switchKeyValue">
                  {capturingKey ? 'Press a key' : keyName(settings.switchKey)}
                </span>
              </button>
            </div>
          </Section>

          <Section title="Hardware switch">
            <HardwareSwitch
              switchKey={settings.switchKey}
              onConnected={() => {
                if (settings.inputType !== 'keyboard') onSettingsChange({ inputType: 'keyboard' });
              }}
            />
          </Section>

          <Section title="Voice">
            <div className={styles.field}>
              <label htmlFor="voice" className={styles.fieldHead}>
                {t('settingsVoice')}
              </label>
              <div className={styles.voiceRow}>
                <select
                  id="voice"
                  value={settings.voiceURI ?? ''}
                  onChange={(e) => {
                    onSettingsChange({ voiceURI: e.target.value || null });
                  }}
                  className={styles.select}
                >
                  <option value="">Automatic (most natural available)</option>
                  <optgroup label="Natural AI voices">
                    {AI_VOICES.map((v) => (
                      <option key={v.id} value={`${AI_VOICE_PREFIX}${v.id}`}>
                        {v.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Natural voices made on this device">
                    {LOCAL_VOICES.map((v) => (
                      <option key={v.id} value={`${LOCAL_VOICE_PREFIX}${v.id}`}>
                        {v.name}
                      </option>
                    ))}
                  </optgroup>
                  {voices.length > 0 && (
                    <optgroup label="Voices on this device">
                      {voices.map((voice) => (
                        <option key={voice.voiceURI} value={voice.voiceURI}>
                          {voice.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {onTestVoice !== undefined && (
                  <button type="button" className={styles.iconButton} onClick={onTestVoice}>
                    <Volume2 size={18} aria-hidden="true" />
                    <span>Test</span>
                  </button>
                )}
              </div>
              <p className={styles.hint}>
                AI voices need a connection. When they cannot be used, the natural voice made on
                this device takes over; it also works in privacy mode.
              </p>
            </div>

            <div className={styles.field}>
              <div className={styles.fieldHead}>
                <label htmlFor="speechRate">{t('settingsSpeechRate')}</label>
                <output htmlFor="speechRate" className={styles.value}>
                  {settings.speechRate.toFixed(1)}x
                </output>
              </div>
              <input
                id="speechRate"
                type="range"
                min="0.8"
                max="1.2"
                step="0.1"
                value={settings.speechRate}
                onChange={handleSpeechRateChange}
                className={styles.range}
              />
            </div>
          </Section>

          <Section title="Sound">
            <Toggle
              checked={settings.ambientSound}
              onChange={(v) => {
                onSettingsChange({ ambientSound: v });
              }}
              label="Background sound"
              hint="A quiet, eerie ambience; soft and pleasant in calm mode."
            />
            <Toggle
              checked={settings.guideVoice}
              onChange={(v) => {
                onSettingsChange({ guideVoice: v });
              }}
              label="Wisp's humming"
              hint="Wisp hums along while it talks you through the tour."
            />
          </Section>

          <Section title="Display and privacy">
            <Toggle
              checked={settings.calmMode}
              onChange={(v) => {
                onSettingsChange({ calmMode: v });
              }}
              label={t('settingsCalmMode')}
              hint="Black and white, no glow and no motion."
            />
            <Toggle
              checked={settings.privacyMode}
              onChange={(v) => {
                onSettingsChange({ privacyMode: v });
              }}
              label={t('settingsPrivacyMode')}
              hint="Nothing you write leaves this device. AI suggestions and speech turn off."
            />
          </Section>

          <Section title={t('settingsQuickPhrases')}>
            <QuickPhraseEditor
              phrases={settings.quickPhrases}
              onChange={(phrases) => {
                onSettingsChange({ quickPhrases: phrases });
              }}
            />
          </Section>

          <Section title="Your data">
            <p className={styles.hint}>
              Settings, recent lines and what Planchette has learned stay in this browser.
            </p>
            <div className={styles.dataButtons}>
              <button type="button" className={styles.dataButton} onClick={onExportData}>
                <Download size={16} aria-hidden="true" />
                Export my data
              </button>
              <button
                type="button"
                className={styles.dataButton}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} aria-hidden="true" />
                Import data
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                hidden
              />
              <button
                type="button"
                className={styles.dataButton}
                data-danger={deleteConfirm ? 'confirm' : 'true'}
                onClick={handleDeleteClick}
              >
                <Trash2 size={16} aria-hidden="true" />
                {deleteConfirm ? 'Press again to confirm' : 'Delete my data'}
              </button>
            </div>
          </Section>

          <button
            type="button"
            className={styles.restoreButton}
            onClick={() => {
              onSettingsChange(DEFAULT_SETTINGS);
            }}
          >
            {t('settingsRestoreDefaults')}
          </button>
        </div>
      </aside>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      <div className={styles.group}>{children}</div>
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint: string;
}): JSX.Element {
  return (
    <label className={styles.toggle}>
      <span className={styles.toggleText}>
        <span>{label}</span>
        <span className={styles.hint}>{hint}</span>
      </span>
      <input
        type="checkbox"
        className={styles.switch}
        checked={checked}
        onChange={(e) => {
          onChange(e.target.checked);
        }}
      />
    </label>
  );
}

function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
}
