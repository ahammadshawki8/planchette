// apps/possession/ui/src/App.tsx

import { useCallback, useState, useEffect, useRef, useMemo, type JSX } from 'react';
import { CameraView } from './camera/CameraView.js';
import { ApiClient, type Project, type SessionEvent, type Task } from './api/client.js';
import { Header, type StatusKind, type InputMode } from './brand/Header.js';
import { Board } from './components/Board.js';
import { ProgressCard } from './components/ProgressCard.js';
import { Atmosphere } from './atmosphere/Atmosphere.js';
import { Ghost, type GhostMood } from './guide/Ghost.js';
import styles from './App.module.css';
import { LiveRegion } from './components/LiveRegion.js';
import {
  BlinkAdapter,
  KeyboardAdapter,
  type SignalAdapter,
  type SignalSample,
} from '@planchette/core';
import type { Candidate } from '@planchette/core';

/** One line in the Kiro column: what Kiro said, a tool it ran, a question for you, the end. */
type ActivityItem =
  | { kind: 'say'; text: string }
  | { kind: 'tool'; id: string; title: string; status: string }
  | { kind: 'ask'; title: string }
  | { kind: 'done' };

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
  const [session, setSession] = useState<{ project: string | null; task: string | null }>({
    project: null,
    task: null,
  });
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  // The switch adapter the board runs, so the camera preview can show it and its blink scores.
  const adapterRef = useRef<SignalAdapter | null>(null);
  const sampleListeners = useRef(new Set<(sample: SignalSample) => void>());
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
      setActivity((items) => {
        const last = items[items.length - 1];
        return last?.kind === 'say'
          ? [...items.slice(0, -1), { kind: 'say', text: last.text + event.text }]
          : [...items, { kind: 'say', text: event.text }];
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
      setActivity((items) => {
        const at = items.findIndex((i) => i.kind === 'tool' && i.id === event.toolCallId);
        const previous = at >= 0 ? items[at] : undefined;
        const item: ActivityItem = {
          kind: 'tool',
          id: event.toolCallId,
          // An update may carry only the status; keep the step's title.
          title: event.title !== '' ? event.title : previous?.kind === 'tool' ? previous.title : '',
          status: event.status,
        };
        return at >= 0 ? items.map((i, n) => (n === at ? item : i)) : [...items, item];
      });
      setLiveText(`Tool: ${event.title}`);
    } else if (event.kind === 'permission_request') {
      setState({
        phase: 'PermissionRequest',
        sessionId: event.sessionId,
        requestId: event.requestId,
        params: event,
      });
      setActivity((items) => [...items, { kind: 'ask', title: event.params.toolCall.title }]);
      setLiveText(`Permission requested: ${event.params.toolCall.title}`);
    } else if (event.kind === 'turn_complete') {
      setActivity((items) => [...items, { kind: 'done' }]);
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
      // Show the choice at once; the session itself is ready when the backend says so.
      setSession({ project: project.name, task: null });
      setLiveText(`Creating session for ${projectPath}`);
      apiRef.current?.createSession(projectPath).catch((err: Error) => {
        setSession({ project: null, task: null });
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
            setSession((s) => ({ ...s, task: candidate.label }));
            setActivity([]);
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
    return (): SignalAdapter => {
      const inner =
        effectiveMode === 'camera'
          ? createBlinkAdapter()
          : new KeyboardAdapter({ triggerKey: ' ' });
      adapterRef.current = inner;
      // Share every sample with the camera preview as well as the board.
      return {
        source: inner.source,
        onSample: (handler) => {
          inner.onSample((sample) => {
            handler(sample);
            for (const listener of sampleListeners.current) listener(sample);
          });
        },
        onError: (handler) => {
          inner.onError(handler);
        },
        start: () => inner.start(),
        stop: () => {
          inner.stop();
        },
      };
    };
  }, [inputMode, cameraFallback, createBlinkAdapter]);

  const getCameraStream = useCallback(
    () => (adapterRef.current as { mediaStream?: MediaStream | null } | null)?.mediaStream ?? null,
    [],
  );
  const subscribeSamples = useCallback((listener: (sample: SignalSample) => void) => {
    sampleListeners.current.add(listener);
    return () => {
      sampleListeners.current.delete(listener);
    };
  }, []);
  const cameraOn = inputMode === 'camera' && !cameraFallback;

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
        {/* The strip: Wisp in its corner seat, a tip, and what you are choosing right now. */}
        <section className={styles.strip} aria-label="Guide">
          <Ghost size={60} mood={moodFor(state)} />
          <div className={styles.stripText}>
            <p key={tipFor(state)} className={styles.tip} data-mood={moodFor(state)}>
              {tipFor(state)}
            </p>
            <h2 key={state.phase} className={styles.prompt}>
              {promptFor(state)}
            </h2>
          </div>
        </section>

        <div className={styles.stage}>
          <aside className={styles.side} aria-label="Session">
            <h3 className={styles.heading}>Session</h3>
            <dl className={styles.facts}>
              <div>
                <dt>Project</dt>
                <dd>{session.project ?? 'Not chosen yet'}</dd>
              </div>
              <div>
                <dt>Task</dt>
                <dd>{session.task ?? 'None yet'}</dd>
              </div>
            </dl>
            {familiarSummary !== null && (
              <>
                <h3 className={styles.heading}>Familiar</h3>
                <p className={styles.familiar}>{familiarSummary}</p>
              </>
            )}
            {cameraFallback && (
              <p className={styles.notice}>Camera not available. Using the keyboard switch.</p>
            )}
            {cameraOn && (
              <CameraView
                size="column"
                getStream={getCameraStream}
                subscribe={subscribeSamples}
                threshold={0.5}
              />
            )}
          </aside>

          <section className={styles.panel} aria-label="Choices">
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
            <Board
              candidates={candidates}
              onSelect={handleSelection}
              createAdapter={createAdapter}
              onAdapterError={handleAdapterError}
              specGroups={state.phase === 'SessionIdle' ? specGroups : undefined}
            />
          </section>

          <aside className={styles.side} aria-label="Kiro activity">
            <h3 className={styles.heading}>Kiro</h3>
            <div className={styles.feed}>
              {activity.length === 0 && state.phase !== 'AgentWorking' ? (
                <p className={styles.empty}>Kiro&apos;s steps will show here once a task starts.</p>
              ) : (
                <>
                  {activity.map((item, index) =>
                    item.kind === 'say' ? (
                      <ProgressCard key={index} text={item.text} kind="agent_text" />
                    ) : item.kind === 'tool' ? (
                      <ProgressCard
                        key={item.id}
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
                    ) : item.kind === 'ask' ? (
                      <ProgressCard
                        key={index}
                        text=""
                        title={`Asked to: ${item.title}`}
                        kind="tool_call"
                        status="pending"
                      />
                    ) : (
                      <ProgressCard
                        key={index}
                        text="Turn complete"
                        kind="done"
                        status="completed"
                      />
                    ),
                  )}
                </>
              )}
            </div>
          </aside>
        </div>
      </main>
      <LiveRegion text={liveText} />
    </div>
  );
}

/** Wisp's tip for this moment, in the strip above the prompt. */
function tipFor(state: AppState): string {
  switch (state.phase) {
    case 'NoSession':
      return 'Hold Space, or blink slowly, when your project lights up.';
    case 'SessionIdle':
      return 'Pick a task and I will hand it to Kiro.';
    case 'AgentWorking':
      return 'Kiro is on it. Its steps appear on the right.';
    case 'PermissionRequest':
      return 'Kiro needs your OK before this step.';
    case 'SpellMode':
      return 'Spell your message, then choose SEND.';
    case 'TurnComplete':
      return 'Done. Check what Kiro did, then go back to the tasks.';
    case 'Error':
      return state.error;
  }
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
    case 'NoSession':
      return 'wave';
    case 'SpellMode':
      return 'speaking';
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
