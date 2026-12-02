import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SettingsDrawer } from '../src/settings/SettingsDrawer.js';
import { QuickPhraseEditor } from '../src/settings/QuickPhraseEditor.js';
import { EngineProvider } from '../src/engine/context.js';
import { SeanceEngine, type EngineDeps } from '../src/engine/SeanceEngine.js';
import type { Candidate, Predictor, SignalAdapter } from '@planchette/core';
import type { SettingsStorage } from '../src/engine/settings.js';
import type { Settings } from '../src/engine/types.js';

class StubPredictor implements Predictor {
  predict(): Promise<Candidate[]> {
    return Promise.resolve([]);
  }
}

class StubStorage implements SettingsStorage {
  available = true;
  data: Settings | null = null;
  load(): Settings | null {
    return this.data;
  }
  save(s: Settings): void {
    this.data = s;
  }
}

class StubAdapter implements SignalAdapter {
  readonly source = 'keyboard' as const;
  start(): Promise<void> {
    return Promise.resolve();
  }
  stop(): void {}
  onSample(): void {}
  onError(): void {}
}

function createTestEngine(): SeanceEngine {
  const deps: EngineDeps = {
    predictor: new StubPredictor(),
    speaker: { available: true, voices: () => [], speak: vi.fn(() => Promise.resolve()) },
    storage: new StubStorage(),
    createAdapter: () => new StubAdapter(),
    now: () => Date.now(),
    setTimeout: (fn, ms) => window.setTimeout(fn, ms),
    clearTimeout: (id) => {
      window.clearTimeout(id);
    },
  };
  return new SeanceEngine(deps);
}

function stubResizeObserver(): void {
  vi.stubGlobal(
    'ResizeObserver',
    vi.fn(() => ({
      observe: vi.fn(),
      unobserve: vi.fn(),
      disconnect: vi.fn(),
    })),
  );
}

function restoreResizeObserver(): void {
  vi.unstubAllGlobals();
}

beforeEach(() => {
  stubResizeObserver();
});

afterEach(() => {
  restoreResizeObserver();
});

describe('SettingsDrawer', () => {
  it('clamps dwell time to its range', () => {
    const engine = createTestEngine();
    const onClose = vi.fn();
    const onSettingsChange = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <SettingsDrawer
          isOpen={true}
          onClose={onClose}
          onSettingsChange={onSettingsChange}
          onExportData={vi.fn()}
          onImportData={vi.fn()}
          onDeleteData={vi.fn()}
        />
      </EngineProvider>,
    );

    const dwellInput = screen.getByLabelText<HTMLInputElement>(/Dwell time/i);

    // Set to a value below the minimum
    fireEvent.change(dwellInput, { target: { value: '500' } });

    expect(onSettingsChange).toHaveBeenCalledWith({ dwellMs: 800 });

    // Set to a value above the maximum
    fireEvent.change(dwellInput, { target: { value: '5000' } });

    expect(onSettingsChange).toHaveBeenCalledWith({ dwellMs: 2400 });
  });

  it('closes the drawer when Escape is pressed', () => {
    const engine = createTestEngine();
    const onClose = vi.fn();
    const onSettingsChange = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <SettingsDrawer
          isOpen={true}
          onClose={onClose}
          onSettingsChange={onSettingsChange}
          onExportData={vi.fn()}
          onImportData={vi.fn()}
          onDeleteData={vi.fn()}
        />
      </EngineProvider>,
    );

    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape' });
    window.dispatchEvent(escapeEvent);

    expect(onClose).toHaveBeenCalled();
  });

  it('shows only English voices in the voice list', () => {
    // Mock speechSynthesis.getVoices to return a mix of English and non-English voices
    const mockVoices = [
      { lang: 'en-US', name: 'Voice 1', voiceURI: 'voice1', localService: true, default: false },
      { lang: 'es-ES', name: 'Voice 2', voiceURI: 'voice2', localService: true, default: false },
      { lang: 'en-GB', name: 'Voice 3', voiceURI: 'voice3', localService: true, default: false },
    ] as SpeechSynthesisVoice[];

    vi.stubGlobal('speechSynthesis', {
      getVoices: () => mockVoices,
    });

    const engine = createTestEngine();
    const onClose = vi.fn();
    const onSettingsChange = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <SettingsDrawer
          isOpen={true}
          onClose={onClose}
          onSettingsChange={onSettingsChange}
          onExportData={vi.fn()}
          onImportData={vi.fn()}
          onDeleteData={vi.fn()}
        />
      </EngineProvider>,
    );

    const voiceSelect = screen.getByLabelText<HTMLSelectElement>(/Voice/i);
    const options = Array.from(voiceSelect.options).map((opt) => opt.text);

    expect(options).toContain('Voice 1');
    expect(options).toContain('Voice 3');
    expect(options).not.toContain('Voice 2');

    vi.unstubAllGlobals();
  });

  it('calls onSettingsChange with restore defaults', () => {
    const engine = createTestEngine();
    const onClose = vi.fn();
    const onSettingsChange = vi.fn();

    render(
      <EngineProvider store={engine.store}>
        <SettingsDrawer
          isOpen={true}
          onClose={onClose}
          onSettingsChange={onSettingsChange}
          onExportData={vi.fn()}
          onImportData={vi.fn()}
          onDeleteData={vi.fn()}
        />
      </EngineProvider>,
    );

    const restoreButton = screen.getByRole('button', { name: /Restore defaults/i });
    fireEvent.click(restoreButton);

    expect(onSettingsChange).toHaveBeenCalledWith(
      expect.objectContaining({
        version: 1,
        dwellMs: 1200,
        inputType: 'keyboard',
      }),
    );
  });
});

describe('QuickPhraseEditor', () => {
  it('respects the 8 phrases limit', () => {
    const onChange = vi.fn();
    const phrases = [
      'Phrase 1',
      'Phrase 2',
      'Phrase 3',
      'Phrase 4',
      'Phrase 5',
      'Phrase 6',
      'Phrase 7',
      'Phrase 8',
    ];

    render(<QuickPhraseEditor phrases={phrases} onChange={onChange} />);

    // The Add button should not be present when there are 8 phrases
    expect(screen.queryByRole('button', { name: /Add phrase/i })).not.toBeInTheDocument();
  });

  it('respects the 60 characters limit per phrase', () => {
    const onChange = vi.fn();
    const phrases = ['Short phrase'];

    render(<QuickPhraseEditor phrases={phrases} onChange={onChange} />);

    const editButton = screen.getByLabelText('Edit');
    fireEvent.click(editButton);

    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(input.maxLength).toBe(60);
  });

  it('allows adding a new phrase', () => {
    const onChange = vi.fn();
    const phrases = ['Phrase 1'];

    render(<QuickPhraseEditor phrases={phrases} onChange={onChange} />);

    const addButton = screen.getByRole('button', { name: /Add phrase/i });
    fireEvent.click(addButton);
    // Nothing is stored until the new phrase is saved; an empty phrase is never stored.
    expect(onChange).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: 'New phrase' }), {
      target: { value: 'Turn on the fan' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save/i }));
    expect(onChange).toHaveBeenCalledWith(['Phrase 1', 'Turn on the fan']);
  });

  it('allows editing a phrase', () => {
    const onChange = vi.fn();
    const phrases = ['Old phrase'];

    render(<QuickPhraseEditor phrases={phrases} onChange={onChange} />);

    const editButton = screen.getByLabelText('Edit');
    fireEvent.click(editButton);

    const input = screen.getByRole<HTMLInputElement>('textbox');
    fireEvent.change(input, { target: { value: 'New phrase' } });

    const saveButton = screen.getByRole('button', { name: /Save/i });
    fireEvent.click(saveButton);

    expect(onChange).toHaveBeenCalledWith(['New phrase']);
  });

  it('allows deleting a phrase', () => {
    const onChange = vi.fn();
    const phrases = ['Phrase 1', 'Phrase 2'];

    render(<QuickPhraseEditor phrases={phrases} onChange={onChange} />);

    const deleteButtons = screen.getAllByLabelText('Delete');
    deleteButtons[0]?.click();

    expect(onChange).toHaveBeenCalledWith(['Phrase 2']);
  });

  it('allows reordering phrases', () => {
    const onChange = vi.fn();
    const phrases = ['Phrase 1', 'Phrase 2', 'Phrase 3'];

    render(<QuickPhraseEditor phrases={phrases} onChange={onChange} />);

    // Move the second phrase up
    const moveUpButtons = screen.getAllByLabelText('Move up');
    moveUpButtons[1]?.click();

    expect(onChange).toHaveBeenCalledWith(['Phrase 2', 'Phrase 1', 'Phrase 3']);

    // Move the first phrase down
    const moveDownButtons = screen.getAllByLabelText('Move down');
    moveDownButtons[0]?.click();

    expect(onChange).toHaveBeenCalledWith(['Phrase 2', 'Phrase 1', 'Phrase 3']);
  });
});
