// apps/possession/tests/AcpClient.test.ts

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { AcpClient } from '../backend/src/acp/AcpClient.js';

class FakeProcess extends EventEmitter {
  stdin = {
    write: vi.fn(),
  };
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  kill = vi.fn();
}

/** Delivers one JSON-RPC message the way kiro-cli does: one JSON object per stdout line. */
function emitLine(proc: FakeProcess, json: string): void {
  proc.stdout.emit('data', Buffer.from(json + '\n'));
}

describe('AcpClient', () => {
  let client: AcpClient;
  let fakeProcess: FakeProcess;

  beforeEach(() => {
    fakeProcess = new FakeProcess();
    client = new AcpClient('fake-kiro-cli', () => fakeProcess, false);
    client.start();
  });

  describe('request', () => {
    it('sends JSON-RPC request and resolves with result', async () => {
      const responsePromise = client.request('test_method', { foo: 'bar' });

      // Wait a tick for the write to happen
      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(fakeProcess.stdin.write).toHaveBeenCalledWith(
        expect.stringContaining('"method":"test_method"'),
        'utf-8',
      );

      // Simulate response
      const responseJson = JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: { success: true },
      });
      emitLine(fakeProcess, responseJson);

      const result = await responsePromise;
      expect(result).toEqual({ success: true });
    });

    it('rejects on JSON-RPC error response', async () => {
      const responsePromise = client.request('failing_method', {});

      await new Promise((resolve) => setTimeout(resolve, 10));

      const errorJson = JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        error: { code: -32600, message: 'Invalid request' },
      });
      emitLine(fakeProcess, errorJson);

      await expect(responsePromise).rejects.toThrow('Invalid request');
    });

    it('times out a request by default, but a prompt turn (timeoutMs: null) waits for its answer', async () => {
      vi.useFakeTimers();
      try {
        const quick = client.request('quick_method', {});
        const turn = client.request('session/prompt', {}, { timeoutMs: null });
        const quickResult = expect(quick).rejects.toThrow('timed out');
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        await quickResult;

        // Ten minutes later (a slow answer to a permission), the turn still completes.
        emitLine(
          fakeProcess,
          JSON.stringify({ jsonrpc: '2.0', id: 2, result: { stopReason: 'end_turn' } }),
        );
        await expect(turn).resolves.toEqual({ stopReason: 'end_turn' });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('onNotification', () => {
    it('calls handler when notification arrives', async () => {
      const handler = vi.fn();
      client.onNotification('test/notification', handler);

      const notificationJson = JSON.stringify({
        jsonrpc: '2.0',
        method: 'test/notification',
        params: { data: 'hello' },
      });
      emitLine(fakeProcess, notificationJson);

      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(handler).toHaveBeenCalledWith({ data: 'hello' });
    });
  });

  describe('onAgentRequest', () => {
    it('calls handler and responds with result', async () => {
      const handler = vi.fn((_method: string, _params: unknown, respond: (r: unknown) => void) => {
        respond({ handled: true });
      });
      client.onAgentRequest(handler);

      const requestJson = JSON.stringify({
        jsonrpc: '2.0',
        id: 42,
        method: 'agent/request',
        params: { action: 'test' },
      });
      emitLine(fakeProcess, requestJson);

      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(handler).toHaveBeenCalled();
      expect(fakeProcess.stdin.write).toHaveBeenCalledWith(
        expect.stringContaining('"id":42'),
        'utf-8',
      );
      expect(fakeProcess.stdin.write).toHaveBeenCalledWith(
        expect.stringContaining('"handled":true'),
        'utf-8',
      );
    });

    it('auto-replies with -32601 for unknown methods when no handler set', async () => {
      const requestJson = JSON.stringify({
        jsonrpc: '2.0',
        id: 99,
        method: 'unknown/method',
        params: {},
      });
      emitLine(fakeProcess, requestJson);

      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(fakeProcess.stdin.write).toHaveBeenCalledWith(
        expect.stringContaining('-32601'),
        'utf-8',
      );
      expect(fakeProcess.stdin.write).toHaveBeenCalledWith(
        expect.stringContaining('Method not found'),
        'utf-8',
      );
    });
  });

  describe('stop', () => {
    it('kills process and rejects pending requests', async () => {
      const responsePromise = client.request('slow_method', {});

      await new Promise((resolve) => setTimeout(resolve, 10));

      client.stop();

      await expect(responsePromise).rejects.toThrow('AcpClient stopped');
      expect(fakeProcess.kill).toHaveBeenCalled();
    });
  });
});
