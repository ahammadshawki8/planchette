import { useEffect, useState, useRef, type JSX, type ChangeEvent } from 'react';
import { useSeance } from '../engine/context.js';
import { DEFAULT_SETTINGS } from '../data/defaults.js';
import { t } from '../i18n/t.js';
import { QuickPhraseEditor } from './QuickPhraseEditor.js';
import { X } from 'lucide-react';
import styles from './SettingsDrawer.module.css';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onSettingsChange: (patch: Partial<import('../engine/types.js').Settings>) => void;
  onExportData: () => void;
  onImportData: (file: File) => void;
  onDeleteData: () => void;
}

export function SettingsDrawer({
  isOpen,
  onClose,
  onSettingsChange,
  onExportData,
  onImportData,
  onDeleteData,
}: SettingsDrawerProps): JSX.Element | null {
  const settings = useSeance((s) => s.settings);
  const storageAvailable = useSeance((s) => s.storageAvailable);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleDwellChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const value = parseInt(e.target.value, 10);
    onSettingsChange({ dwellMs: Math.max(800, Math.min(2400, value)) });
  };

  const handleInputTypeChange = (e: ChangeEvent<HTMLSelectElement>): void => {
    onSettingsChange({ inputType: e.target.value as 'keyboard' | 'blink' });
  };

  const handleSwitchKeyChange = (e: ChangeEvent<HTMLInputElement>): void => {
    onSettingsChange({ switchKey: e.target.value || ' ' });
  };

  const handleVoiceChange = (e: ChangeEvent<HTMLSelectElement>): void => {
    onSettingsChange({ voiceURI: e.target.value || null });
  };

  const handleSpeechRateChange = (e: ChangeEvent<HTMLInputElement>): void => {
    const value = parseFloat(e.target.value);
    onSettingsChange({ speechRate: Math.max(0.8, Math.min(1.2, value)) });
  };

  const handleCalmModeChange = (e: ChangeEvent<HTMLInputElement>): void => {
    onSettingsChange({ calmMode: e.target.checked });
  };

  const handlePrivacyModeChange = (e: ChangeEvent<HTMLInputElement>): void => {
    onSettingsChange({ privacyMode: e.target.checked });
  };

  const handleQuickPhrasesChange = (phrases: string[]): void => {
    onSettingsChange({ quickPhrases: phrases });
  };

  const handleRestoreDefaults = (): void => {
    onSettingsChange(DEFAULT_SETTINGS);
  };

  const handleExportClick = (): void => {
    onExportData();
  };

  const handleImportClick = (): void => {
    fileInputRef.current?.click();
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
    <div className={styles.overlay} data-switch-ignore="">
      <div className={styles.drawer}>
        <div className={styles.header}>
          <h2 className={styles.heading}>{t('settingsHeading')}</h2>
          <button type="button" className={styles.closeButton} onClick={onClose} aria-label="Close">
            <X size={24} />
          </button>
        </div>

        <div className={styles.content}>
          {!storageAvailable && (
            <div className={styles.notice}>{t('settingsStorageUnavailable')}</div>
          )}

          <div className={styles.field}>
            <label htmlFor="dwellMs" className={styles.label}>
              {t('settingsDwellTime')}
            </label>
            <input
              id="dwellMs"
              type="number"
              min="800"
              max="2400"
              step="100"
              value={settings.dwellMs}
              onChange={handleDwellChange}
              className={styles.input}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="inputType" className={styles.label}>
              {t('settingsInputType')}
            </label>
            <select
              id="inputType"
              value={settings.inputType}
              onChange={handleInputTypeChange}
              className={styles.select}
            >
              <option value="keyboard">{t('setupKeyboard')}</option>
              <option value="blink">{t('setupBlink')}</option>
            </select>
          </div>

          <div className={styles.field}>
            <label htmlFor="switchKey" className={styles.label}>
              {t('settingsSwitchKey')}
            </label>
            <input
              id="switchKey"
              type="text"
              value={settings.switchKey}
              onChange={handleSwitchKeyChange}
              className={styles.input}
            />
          </div>

          <div className={styles.field}>
            <label htmlFor="voice" className={styles.label}>
              {t('settingsVoice')}
            </label>
            {voices.length === 0 ? (
              <div className={styles.notice}>{t('settingsNoVoice')}</div>
            ) : (
              <select
                id="voice"
                value={settings.voiceURI ?? ''}
                onChange={handleVoiceChange}
                className={styles.select}
              >
                <option value="">Default</option>
                {voices.map((voice) => (
                  <option key={voice.voiceURI} value={voice.voiceURI}>
                    {voice.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className={styles.field}>
            <label htmlFor="speechRate" className={styles.label}>
              {t('settingsSpeechRate')}
            </label>
            <input
              id="speechRate"
              type="number"
              min="0.8"
              max="1.2"
              step="0.1"
              value={settings.speechRate}
              onChange={handleSpeechRateChange}
              className={styles.input}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={settings.calmMode}
                onChange={handleCalmModeChange}
                className={styles.checkbox}
              />
              {t('settingsCalmMode')}
            </label>
          </div>

          <div className={styles.field}>
            <label className={styles.checkboxLabel}>
              <input
                type="checkbox"
                checked={settings.privacyMode}
                onChange={handlePrivacyModeChange}
                className={styles.checkbox}
              />
              {t('settingsPrivacyMode')}
            </label>
          </div>

          <div className={styles.field}>
            <div className={styles.label}>{t('settingsQuickPhrases')}</div>
            <QuickPhraseEditor
              phrases={settings.quickPhrases}
              onChange={handleQuickPhrasesChange}
            />
          </div>

          <div className={styles.dataSection}>
            <div className={styles.label}>Data Portability</div>
            <div className={styles.dataButtons}>
              <button type="button" className={styles.dataButton} onClick={handleExportClick}>
                Export my data
              </button>
              <button type="button" className={styles.dataButton} onClick={handleImportClick}>
                Import data
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                className={`${styles.dataButton} ${deleteConfirm ? styles.dangerConfirm : styles.danger}`}
                onClick={handleDeleteClick}
              >
                {deleteConfirm ? 'Press again to confirm' : 'Delete my data'}
              </button>
            </div>
          </div>

          <button type="button" className={styles.restoreButton} onClick={handleRestoreDefaults}>
            {t('settingsRestoreDefaults')}
          </button>
        </div>
      </div>
    </div>
  );
}

function getEnglishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
}
