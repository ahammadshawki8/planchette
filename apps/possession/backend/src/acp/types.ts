// apps/possession/backend/src/acp/types.ts

export interface JsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number;
  method: string;
  params?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number;
  result?: unknown;
  error?: JsonRpcError;
}

export interface JsonRpcNotification {
  jsonrpc: '2.0';
  method: string;
  params?: unknown;
}

export interface JsonRpcError {
  code: number;
  message: string;
  data?: unknown;
}

export interface InitializeParams {
  protocolVersion: number;
  clientCapabilities: {
    fs: {
      readTextFile: boolean;
      writeTextFile: boolean;
    };
    terminal: boolean;
  };
  clientInfo: {
    name: string;
    version: string;
  };
}

export interface InitializeResult {
  agentCapabilities: Record<string, unknown>;
  agentInfo: Record<string, unknown>;
}

export interface SessionNewParams {
  cwd: string;
  mcpServers: Array<Record<string, unknown>>;
}

export interface SessionNewResult {
  sessionId: string;
}

export interface SessionPromptParams {
  sessionId: string;
  prompt?: Array<{ type: string; text: string }>;
  content?: Array<{ type: string; text: string }>;
}

export interface SessionPromptResult {
  stopReason: string;
}

export interface SessionCancelParams {
  sessionId: string;
}

export type SessionUpdateKind =
  | 'user_message_chunk'
  | 'agent_message_chunk'
  | 'agent_thought_chunk'
  | 'tool_call'
  | 'tool_call_update'
  | 'available_commands_update'
  | 'current_mode_update'
  | 'config_option_update'
  | 'session_info_update';

export interface SessionUpdate {
  sessionUpdate: SessionUpdateKind;
  content?: { type: string; text: string };
  toolCallId?: string;
  [key: string]: unknown;
}

export interface SessionUpdateParams {
  sessionId: string;
  update: SessionUpdate;
}

export interface ToolCall {
  toolCallId: string;
  title: string;
  status: string;
}

export interface PermissionOption {
  optionId: string;
  name: string;
  kind: 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always';
}

export interface SessionRequestPermissionParams {
  sessionId: string;
  toolCall: ToolCall;
  options: PermissionOption[];
}

export interface PermissionOutcome {
  outcome: 'selected' | 'cancelled';
  optionId?: string;
}

export interface SessionRequestPermissionResult {
  outcome: PermissionOutcome;
}
