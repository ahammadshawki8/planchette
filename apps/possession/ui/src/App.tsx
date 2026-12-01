// apps/possession/ui/src/App.tsx

import { useCallback, useState, useEffect, useRef, useMemo, type JSX } from 'react';
import { ApiClient, type Project, type SessionEvent, type Task } from './api/client.js';
import { Header, type StatusKind, type InputMode } from './brand/Header.js';
import { Board } from './components/Board.js';
import { ProgressCard } from './components/ProgressCard.js';
import { Atmosphere } from './atmosphere/Atmosphere.js';
import { Ghost, type GhostMood } from './guide/Ghost.js';
import styles from './App.module.css';
import { LiveRegion } from './components/LiveRegion.js';
import { BlinkAdapter, KeyboardAdapter, type SignalAdapter } from '@planchette/core';
import type { Candidate } from '@planchette/core';

type ProgressItem =
  | { kind: 'agent_text'; text: string }
  | { kind: 'tool_call'; toolCallId: string; title: string; status: string };

interface SpecGroup {
  specName: string;
  tasks: Task[];
}

type AppState =
  | { phase: 'NoSession'; projects: Project[] }
  | { phase: 'SessionIdle'; sessionId: string; tasks: Task[] }
  | {
      phase: 'AgentWorking';
      sessionId: string;
      progress: ProgressItem[];
      currentAgentText: string;
    }
  | {
      phase: 'PermissionRequest';
      sessionId: string;
      requestId: string;
      params: SessionEvent & { kind: 'permission_request' };
    }
  | { phase: 'SpellMode'; sessionId: string; text: string }
  | { phase: 'TurnComplete'; sessionId: string; tasks: Task[]; stopReason: string }
  | { phase: 'Error'; error: string };

export interface AppProps {
  ctx?: { fetch?: typeof fetch };
  /** Injected for tests; defaults to the core camera BlinkAdapter. */
  createBlinkAdapter?: () => SignalAdapter;
}

const defaultBlinkAdapter = (): SignalAdapter => new BlinkAdapter();

export function App({ ctx, createBlinkAdapter = defaultBlinkAdapter }: AppProps): JSX.Element {
  const [state, setState] = useState<AppState>({ phase: 'NoSession', projects: [] });
  const [liveText, setLiveText] = useState('');
  const [familiarSummary, setFamiliarSummary] = useState<string | null>(null);
  const [inputMode, setInputMode] = useState<InputMode>(() => {
    const stored = localStorage.getItem('possession:v1:input');
    return stored === 'camera' ? 'camera' : 'keyboard';
  });
  const [cameraFallback, setCameraFallback] = useState(false);
  const apiRef = useRef<ApiClient | null>(null);
  const unsubscribeRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    apiRef.current = new ApiClient(ctx);

    apiRef.current
      .getProjects()
      .then((projects) => {
        setState({ phase: 'NoSession', projects });
      })
      .catch((err: Error) => {
        setState({ phase: 'Error', error: err.message });
      });

    apiRef.current
      .getFamiliarSummary()
      .then((summary) => {
        setFamiliarSummary(summary);
      })
      .catch(() => {
        setFamiliarSummary(null);
      });

    return () => {
      unsubscribeRef.current?.();
    };
  }, [ctx]);

  useEffect(() => {
    if (apiRef.current === null) {
      return;
    }

    unsubscribeRef.current = apiRef.current.subscribeEvents((event) => {
      handleEvent(event);
    });

    return () => {
      unsubscribeRef.current?.();
    };
  }, []);

  const handleEvent = (event: SessionEvent): void => {
    if (event.kind === 'session_ready') {
      apiRef.current
        ?.getTasks()
        .then((tasks) => {
          setState({ phase: 'SessionIdle', sessionId: event.sessionId, tasks });
          setLiveText('Session ready. Choose a task or action.');
        })
        .catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
    } else if (event.kind === 'agent_message') {
      setState((prev) => {
        if (prev.phase === 'AgentWorking') {
          return {
            ...prev,
            currentAgentText: prev.currentAgentText + event.text,
          };
        }
        return {
          phase: 'AgentWorking',
          sessionId: event.sessionId,
          progress: [],
          currentAgentText: event.text,
        };
      });
      setLiveText('Agent is working');
    } else if (event.kind === 'tool_call') {
      setState((prev) => {
        if (prev.phase === 'AgentWorking') {
          const existingIndex = prev.progress.findIndex(
            (item) => item.kind === 'tool_call' && item.toolCallId === event.toolCallId,
          );
          let newProgress: ProgressItem[];

          if (prev.currentAgentText.trim() !== '') {
            const merged = { kind: 'agent_text' as const, text: prev.currentAgentText };
            if (existingIndex >= 0) {
              newProgress = [...prev.progress];
              newProgress[existingIndex] = {
                kind: 'tool_call',
                toolCallId: event.toolCallId,
                title: event.title,
                status: event.status,
              };
            } else {
              newProgress = [
                ...prev.progress,
                merged,
                {
                  kind: 'tool_call',
                  toolCallId: event.toolCallId,
                  title: event.title,
                  status: event.status,
                },
              ];
            }
          } else {
            if (existingIndex >= 0) {
              newProgress = [...prev.progress];
              newProgress[existingIndex] = {
                kind: 'tool_call',
                toolCallId: event.toolCallId,
                title: event.title,
                status: event.status,
              };
            } else {
              newProgress = [
                ...prev.progress,
                {
                  kind: 'tool_call',
                  toolCallId: event.toolCallId,
                  title: event.title,
                  status: event.status,
                },
              ];
            }
          }

          return { ...prev, progress: newProgress, currentAgentText: '' };
        }
        return prev;
      });
      setLiveText(`Tool: ${event.title}`);
    } else if (event.kind === 'permission_request') {
      setState({
        phase: 'PermissionRequest',
        sessionId: event.sessionId,
        requestId: event.requestId,
        params: event,
      });
      setLiveText(`Permission requested: ${event.params.toolCall.title}`);
    } else if (event.kind === 'turn_complete') {
      apiRef.current
        ?.getTasks()
        .then((tasks) => {
          setState({
            phase: 'TurnComplete',
            sessionId: event.sessionId,
            tasks,
            stopReason: event.stopReason,
          });
          setLiveText('Turn complete');
        })
        .catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
    } else if (event.kind === 'error') {
      setState({ phase: 'Error', error: event.error });
      setLiveText(`Error: ${event.error}`);
    }
  };

  const handleSelection = (candidate: Candidate): void => {
    if (state.phase === 'NoSession') {
      const project = state.projects.find((p) => `project:${p.path}` === candidate.id);
      if (project === undefined) return;
      const projectPath = project.path;
      apiRef.current
        ?.createSession(projectPath)
        .then(() => {
          setLiveText(`Creating session for ${projectPath}`);
        })
        .catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
    } else if (state.phase === 'SessionIdle' || state.phase === 'TurnComplete') {
      const tasks = state.phase === 'SessionIdle' ? state.tasks : state.tasks;
      if (candidate.id === 'cancel_turn') {
        apiRef.current?.cancel().catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
      } else if (candidate.id === 'ask_something') {
        setState({ phase: 'SpellMode', sessionId: state.sessionId, text: '' });
        setLiveText('Spell mode');
      } else if (candidate.id.startsWith('task_')) {
        const taskId = candidate.id.slice(5);
        apiRef.current
          ?.sendPrompt({ taskId })
          .then(() => {
            setState({
              phase: 'AgentWorking',
              sessionId: state.sessionId,
              progress: [],
              currentAgentText: '',
            });
            setLiveText(`Starting task ${taskId}`);
          })
          .catch((err: Error) => {
            setState({ phase: 'Error', error: err.message });
          });
      } else if (candidate.id === 'back_to_tasks') {
        setState({ phase: 'SessionIdle', sessionId: state.sessionId, tasks });
      }
    } else if (state.phase === 'AgentWorking') {
      if (candidate.id === 'cancel_turn') {
        apiRef.current?.cancel().catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
      }
    } else if (state.phase === 'SpellMode') {
      if (candidate.id === 'SEND') {
        const text = state.text.trim();
        if (text === '') {
          setLiveText('Nothing to send');
          return;
        }
        apiRef.current
          ?.sendPrompt({ text })
          .then(() => {
            setState({
              phase: 'AgentWorking',
              sessionId: state.sessionId,
              progress: [],
              currentAgentText: '',
            });
            setLiveText(`Sent: ${text}`);
          })
          .catch((err: Error) => {
            setState({ phase: 'Error', error: err.message });
          });
      } else if (candidate.id === 'BACK') {
        setState({ ...state, text: state.text.slice(0, -1) });
        setLiveText('Backspace');
      } else if (candidate.id === 'SPACE') {
        setState({ ...state, text: state.text + ' ' });
        setLiveText('Space');
      } else if (candidate.id === 'CANCEL') {
        apiRef.current
          ?.getTasks()
          .then((tasks) => {
            setState({ phase: 'SessionIdle', sessionId: state.sessionId, tasks });
            setLiveText('Cancelled spell mode');
          })
          .catch((err: Error) => {
            setState({ phase: 'Error', error: err.message });
          });
      } else if (candidate.id.startsWith('quick_')) {
        const text = candidate.label;
        apiRef.current
          ?.sendPrompt({ text })
          .then(() => {
            setState({
              phase: 'AgentWorking',
              sessionId: state.sessionId,
              progress: [],
              currentAgentText: '',
            });
            setLiveText(`Sent: ${text}`);
          })
          .catch((err: Error) => {
            setState({ phase: 'Error', error: err.message });
          });
      } else if (candidate.label.length === 1) {
        setState({ ...state, text: state.text + candidate.label.toLowerCase() });
        setLiveText(candidate.label);
      }
    } else if (state.phase === 'PermissionRequest') {
      const optionId = candidate.id;
      // Leave the permission screen at once so a further press cannot answer the same request.
      setState({
        phase: 'AgentWorking',
        sessionId: state.sessionId,
        progress: [],
        currentAgentText: '',
      });
      apiRef.current
        ?.respondPermission(state.requestId, optionId)
        .then(() => {
          setLiveText(`Permission ${candidate.label}`);
        })
        .catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
    }
  };

  const candidates = getCandidates(state);
  const specGroups = getSpecGroups(state);
  const status = getStatus(state);

  const handleInputModeChange = (mode: InputMode): void => {
    setInputMode(mode);
    localStorage.setItem('possession:v1:input', mode);
    setCameraFallback(false);
  };

  const createAdapter = useMemo(() => {
    const effectiveMode = cameraFallback ? 'keyboard' : inputMode;
    return (): SignalAdapter =>
      effectiveMode === 'camera' ? createBlinkAdapter() : new KeyboardAdapter({ triggerKey: ' ' });
  }, [inputMode, cameraFallback, createBlinkAdapter]);

  const handleAdapterError = useCallback(() => {
    setCameraFallback(true);
    setLiveText('Camera not available. Using the keyboard switch.');
  }, []);

  return (
    <div className={styles.app} data-possession="">
      <Atmosphere />
      <Header
        status={status}
        inputMode={cameraFallback ? 'keyboard' : inputMode}
        onInputModeChange={handleInputModeChange}
      />
      <main className={styles.main}>
        {cameraFallback && (
          <p className={styles.notice}>Camera not available. Using the keyboard switch.</p>
        )}
        {familiarSummary !== null && (
          <p className={styles.familiar}>
            <span className={styles.familiarLabel}>Familiar</span>
            <span>{familiarSummary}</span>
          </p>
        )}

        <div className={styles.guide}>
          <Ghost size={56} mood={moodFor(state)} />
          <h2 key={state.phase} className={styles.prompt}>
            {promptFor(state)}
          </h2>
        </div>

        {state.phase === 'SpellMode' && (
          <div className={styles.message}>
            {state.text !== '' ? (
              state.text
            ) : (
              <span className={styles.placeholder}>Your message to Kiro</span>
            )}
            <span className={styles.caret} aria-hidden="true" />
          </div>
        )}

        {state.phase === 'PermissionRequest' && (
          <p className={styles.permission}>{state.params.params.toolCall.title}</p>
        )}

        {state.phase === 'AgentWorking' && (
          <div className={styles.feed}>
            {state.progress.map((item, index) =>
              item.kind === 'agent_text' ? (
                <ProgressCard key={index} text={item.text} kind="agent_text" status="in_progress" />
              ) : (
                <ProgressCard
                  key={item.toolCallId}
                  text=""
                  title={item.title}
                  kind="tool_call"
                  status={
                    item.status === 'pending'
                      ? 'pending'
                      : item.status === 'in_progress'
                        ? 'in_progress'
                        : item.status === 'completed'
                          ? 'completed'
                          : 'failed'
                  }
                />
              ),
            )}
            {state.currentAgentText.trim() !== '' && (
              <ProgressCard text={state.currentAgentText} kind="agent_text" status="in_progress" />
            )}
          </div>
        )}

        {state.phase === 'TurnComplete' && (
          <div className={styles.feed}>
            <ProgressCard text="Turn complete" kind="done" status="completed" />
          </div>
        )}

        <Board
          candidates={candidates}
          onSelect={handleSelection}
          createAdapter={createAdapter}
          onAdapterError={handleAdapterError}
          specGroups={state.phase === 'SessionIdle' ? specGroups : undefined}
        />
      </main>
      <LiveRegion text={liveText} />
    </div>
  );
}

/** The guide's mood follows Kiro: thinking while it works, alert when it needs you. */
function moodFor(state: AppState): GhostMood {
  switch (state.phase) {
    case 'AgentWorking':
      return 'thinking';
    case 'PermissionRequest':
    case 'Error':
      return 'alert';
    case 'TurnComplete':
      return 'happy';
    default:
      return 'idle';
  }
}

/** One plain sentence above the options: what the person is choosing right now. */
function promptFor(state: AppState): string {
  switch (state.phase) {
    case 'NoSession':
      return 'Choose a project';
    case 'SessionIdle':
      return 'Choose a task for Kiro';
    case 'AgentWorking':
      return 'Kiro is working';
    case 'PermissionRequest':
      return 'Kiro asks for permission';
    case 'SpellMode':
      return 'Spell a message for Kiro';
    case 'TurnComplete':
      return 'Kiro finished this turn';
    case 'Error':
      return 'Something went wrong';
  }
}

function getStatus(state: AppState): StatusKind {
  if (state.phase === 'NoSession') return 'no_project';
  if (
    state.phase === 'SessionIdle' ||
    state.phase === 'TurnComplete' ||
    state.phase === 'SpellMode'
  )
    return 'ready';
  if (state.phase === 'AgentWorking') return 'working';
  if (state.phase === 'PermissionRequest') return 'waiting';
  return 'ready';
}

function getSpecGroups(state: AppState): SpecGroup[] {
  if (state.phase === 'SessionIdle') {
    const tasksBySpec = new Map<string, Task[]>();
    for (const task of state.tasks) {
      const list = tasksBySpec.get(task.specName) ?? [];
      list.push(task);
      tasksBySpec.set(task.specName, list);
    }
    return Array.from(tasksBySpec.entries()).map(([specName, tasks]) => ({ specName, tasks }));
  }
  return [];
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

function getCandidates(state: AppState): Candidate[] {
  if (state.phase === 'NoSession') {
    return state.projects.map((project) => ({
      id: `project:${project.path}`,
      label: project.name,
      kind: 'control' as const,
      score: 1.0,
    }));
  }

  if (state.phase === 'SessionIdle') {
    const tasksBySpec = new Map<string, Task[]>();
    for (const task of state.tasks) {
      const list = tasksBySpec.get(task.specName) ?? [];
      list.push(task);
      tasksBySpec.set(task.specName, list);
    }

    const taskCandidates: Candidate[] = [];
    for (const [, tasks] of tasksBySpec) {
      for (const task of tasks) {
        taskCandidates.push({
          id: `task_${task.taskId}`,
          label: `${task.taskId}: ${task.title}`,
          kind: 'control',
          score: 1.0,
        });
      }
    }

    return [
      ...taskCandidates,
      { id: 'ask_something', label: 'Ask Kiro something', kind: 'control', score: 0.5 },
      { id: 'cancel_turn', label: 'Cancel turn', kind: 'control', score: 0.3 },
    ];
  }

  if (state.phase === 'SpellMode') {
    const letters: Candidate[] = LETTERS.map((letter) => ({
      id: `letter_${letter}`,
      label: letter.toUpperCase(),
      kind: 'control' as const,
      score: 0.5,
    }));

    return [
      ...letters,
      { id: 'SPACE', label: 'SPACE', kind: 'control', score: 0.8 },
      { id: 'BACK', label: 'BACK', kind: 'control', score: 0.7 },
      { id: 'SEND', label: 'SEND', kind: 'control', score: 0.9 },
      { id: 'quick_Yes', label: 'Yes', kind: 'control', score: 1.0 },
      { id: 'quick_No', label: 'No', kind: 'control', score: 0.95 },
      { id: 'quick_Continue', label: 'Continue', kind: 'control', score: 0.85 },
      { id: 'quick_Stop', label: 'Stop', kind: 'control', score: 0.75 },
      { id: 'CANCEL', label: 'Cancel', kind: 'control', score: 0.4 },
    ];
  }

  if (state.phase === 'AgentWorking') {
    return [
      { id: 'cancel_turn', label: 'Cancel turn', kind: 'control', score: 1.0 },
      { id: 'keep_watching', label: 'Keep watching', kind: 'control', score: 0.5 },
    ];
  }

  if (state.phase === 'TurnComplete') {
    return [{ id: 'back_to_tasks', label: 'Back to tasks', kind: 'control', score: 1.0 }];
  }

  if (state.phase === 'PermissionRequest') {
    return state.params.params.options.map((opt) => ({
      id: opt.optionId,
      label: opt.name,
      kind: 'control' as const,
      score: opt.kind === 'allow_once' ? 1.0 : opt.kind === 'reject_once' ? 0.8 : 0.6,
    }));
  }

  return [{ id: 'error', label: `Error: ${state.error}`, kind: 'control', score: 1.0 }];
}
