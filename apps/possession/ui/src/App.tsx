// apps/possession/ui/src/App.tsx

import { useState, useEffect, useRef, type JSX } from 'react';
import { ApiClient, type Project, type SessionEvent, type Task } from './api/client.js';
import { Board } from './components/Board.js';
import { LiveRegion } from './components/LiveRegion.js';
import type { Candidate } from '@planchette/core';

type AppState =
  | { phase: 'NoSession'; projects: Project[] }
  | { phase: 'SessionIdle'; sessionId: string; tasks: Task[] }
  | { phase: 'AgentWorking'; sessionId: string; agentText: string }
  | {
      phase: 'PermissionRequest';
      sessionId: string;
      requestId: string;
      params: SessionEvent & { kind: 'permission_request' };
    }
  | { phase: 'AgentQuestion'; sessionId: string; question: string }
  | { phase: 'Error'; error: string };

export interface AppProps {
  ctx?: { fetch?: typeof fetch };
}

export function App({ ctx }: AppProps): JSX.Element {
  const [state, setState] = useState<AppState>({ phase: 'NoSession', projects: [] });
  const [liveText, setLiveText] = useState('');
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
      setState({ phase: 'AgentWorking', sessionId: event.sessionId, agentText: event.text });
      setLiveText('Agent is working');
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
          setState({ phase: 'SessionIdle', sessionId: event.sessionId, tasks });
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
    } else if (state.phase === 'SessionIdle') {
      if (candidate.id === 'cancel_turn') {
        apiRef.current?.cancel().catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
      } else if (candidate.id === 'ask_something') {
        setState({
          phase: 'AgentQuestion',
          sessionId: state.sessionId,
          question: 'What would you like to ask?',
        });
      } else if (candidate.id.startsWith('task_')) {
        const taskId = candidate.label.split(':')[0];
        if (taskId !== undefined) {
          apiRef.current
            ?.sendPrompt({ taskId })
            .then(() => {
              setState({ phase: 'AgentWorking', sessionId: state.sessionId, agentText: '' });
              setLiveText(`Starting task ${taskId}`);
            })
            .catch((err: Error) => {
              setState({ phase: 'Error', error: err.message });
            });
        }
      }
    } else if (state.phase === 'PermissionRequest') {
      const optionId = candidate.id;
      apiRef.current
        ?.respondPermission(state.requestId, optionId)
        .then(() => {
          setLiveText(`Permission ${candidate.label}`);
        })
        .catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
    } else if (state.phase === 'AgentQuestion') {
      const text = candidate.label;
      apiRef.current
        ?.sendPrompt({ text })
        .then(() => {
          setState({ phase: 'AgentWorking', sessionId: state.sessionId, agentText: '' });
          setLiveText(`Sent: ${text}`);
        })
        .catch((err: Error) => {
          setState({ phase: 'Error', error: err.message });
        });
    }
  };

  const candidates = getCandidates(state);

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <Board candidates={candidates} onSelect={handleSelection} />
      <LiveRegion text={liveText} />
    </div>
  );
}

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
    const taskCandidates: Candidate[] = state.tasks.map((task) => ({
      id: `task_${task.taskId}`,
      label: `${task.taskId}: ${task.title}`,
      kind: 'control' as const,
      score: 1.0,
    }));

    return [
      ...taskCandidates,
      { id: 'ask_something', label: 'Ask Kiro something', kind: 'control', score: 0.5 },
      { id: 'cancel_turn', label: 'Cancel turn', kind: 'control', score: 0.3 },
    ];
  }

  if (state.phase === 'AgentWorking') {
    return [{ id: 'working', label: 'Agent is working...', kind: 'control', score: 1.0 }];
  }

  if (state.phase === 'PermissionRequest') {
    return state.params.params.options.map((opt) => ({
      id: opt.optionId,
      label: opt.name,
      kind: 'control' as const,
      score: opt.kind === 'allow_once' ? 1.0 : opt.kind === 'reject_once' ? 0.8 : 0.6,
    }));
  }

  if (state.phase === 'AgentQuestion') {
    return [
      { id: 'yes', label: 'Yes', kind: 'control', score: 1.0 },
      { id: 'no', label: 'No', kind: 'control', score: 0.9 },
      { id: 'continue', label: 'Continue', kind: 'control', score: 0.7 },
      { id: 'stop', label: 'Stop', kind: 'control', score: 0.5 },
    ];
  }

  return [{ id: 'error', label: `Error: ${state.error}`, kind: 'control', score: 1.0 }];
}
