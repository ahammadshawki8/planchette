import { useState, type JSX, type ChangeEvent } from 'react';
import { t } from '../i18n/t.js';
import { Plus, Edit, Trash2, ChevronUp, ChevronDown } from 'lucide-react';
import styles from './QuickPhraseEditor.module.css';

interface QuickPhraseEditorProps {
  phrases: string[];
  onChange: (phrases: string[]) => void;
}

export function QuickPhraseEditor({ phrases, onChange }: QuickPhraseEditorProps): JSX.Element {
  const [editIndex, setEditIndex] = useState<number | null>(null);
  const [editValue, setEditValue] = useState('');

  // A new phrase is a draft row until it is saved: an empty phrase is never stored.
  const handleAdd = (): void => {
    if (phrases.length >= 8) return;
    setEditIndex(phrases.length);
    setEditValue('');
  };

  const handleEdit = (index: number): void => {
    setEditIndex(index);
    setEditValue(phrases[index] ?? '');
  };

  const handleSaveEdit = (): void => {
    if (editIndex === null) return;
    const trimmed = editValue.trim();
    if (trimmed.length === 0 || trimmed.length > 60) return;
    const newPhrases = [...phrases];
    if (editIndex >= phrases.length) newPhrases.push(trimmed);
    else newPhrases[editIndex] = trimmed;
    onChange(newPhrases);
    setEditIndex(null);
    setEditValue('');
  };

  const handleCancelEdit = (): void => {
    setEditIndex(null);
    setEditValue('');
  };

  const handleDelete = (index: number): void => {
    const newPhrases = phrases.filter((_, i) => i !== index);
    onChange(newPhrases);
    if (editIndex === index) {
      setEditIndex(null);
      setEditValue('');
    }
  };

  const handleMoveUp = (index: number): void => {
    if (index === 0) return;
    const newPhrases = [...phrases];
    [newPhrases[index - 1], newPhrases[index]] = [newPhrases[index]!, newPhrases[index - 1]!];
    onChange(newPhrases);
  };

  const handleMoveDown = (index: number): void => {
    if (index === phrases.length - 1) return;
    const newPhrases = [...phrases];
    [newPhrases[index], newPhrases[index + 1]] = [newPhrases[index + 1]!, newPhrases[index]!];
    onChange(newPhrases);
  };

  const handleEditChange = (e: ChangeEvent<HTMLInputElement>): void => {
    setEditValue(e.target.value);
  };

  return (
    <div className={styles.editor}>
      <div className={styles.limit}>{t('quickPhrasesLimit')}</div>
      <div className={styles.list}>
        {phrases.map((phrase, i) => (
          <div key={i} className={styles.item}>
            {editIndex === i ? (
              <div className={styles.editRow}>
                <input
                  type="text"
                  value={editValue}
                  onChange={handleEditChange}
                  maxLength={60}
                  className={styles.editInput}
                  autoFocus
                />
                <button type="button" className={styles.iconButton} onClick={handleSaveEdit}>
                  Save
                </button>
                <button type="button" className={styles.iconButton} onClick={handleCancelEdit}>
                  Cancel
                </button>
              </div>
            ) : (
              <div className={styles.itemRow}>
                <span className={styles.phraseText}>{phrase}</span>
                <div className={styles.itemButtons}>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => {
                      handleEdit(i);
                    }}
                    aria-label={t('quickPhrasesEdit')}
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    onClick={() => {
                      handleDelete(i);
                    }}
                    aria-label={t('quickPhrasesDelete')}
                  >
                    <Trash2 size={16} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    disabled={i === 0}
                    onClick={() => {
                      handleMoveUp(i);
                    }}
                    aria-label="Move up"
                  >
                    <ChevronUp size={16} />
                  </button>
                  <button
                    type="button"
                    className={styles.iconButton}
                    disabled={i === phrases.length - 1}
                    onClick={() => {
                      handleMoveDown(i);
                    }}
                    aria-label="Move down"
                  >
                    <ChevronDown size={16} />
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
        {editIndex === phrases.length && (
          <div className={styles.item}>
            <div className={styles.editRow}>
              <input
                type="text"
                value={editValue}
                onChange={handleEditChange}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveEdit();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    handleCancelEdit();
                  }
                }}
                maxLength={60}
                placeholder="New phrase"
                aria-label="New phrase"
                className={styles.editInput}
                autoFocus
              />
              <button type="button" className={styles.iconButton} onClick={handleSaveEdit}>
                Save
              </button>
              <button type="button" className={styles.iconButton} onClick={handleCancelEdit}>
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
      {phrases.length < 8 && editIndex !== phrases.length && (
        <button type="button" className={styles.addButton} onClick={handleAdd}>
          <Plus size={16} />
          {t('quickPhrasesAdd')}
        </button>
      )}
    </div>
  );
}
