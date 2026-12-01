// apps/possession/tests/AcpClient.test.ts

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { AcpClient } from '../backend/src/acp/AcpClient.js';

// Mock child_process
class FakeProcess extends EventEmitter {
  stdin = {
    write: vi.fn(),
  };
  stdout = new EventEmitter();
  stderr = new EventEmitter();
  kill = vi.fn();
}

vi.mock('node:child_process', () => ({
  spawn: vi.fn(() => new FakeProcess()),
}));

describe('AcpClient', () => {
  let client: AcpClient;
  let fakeProcess: FakeProcess;

  beforeEach(async () => {
    const { spawn } = await import('node:child_process');
    client = new AcpClient('fake-kiro-cli');
    client.start();
    fakeProcess = (spawn as ReturnType<typeof vi.fn>).mock.results[0]?.value as FakeProcess;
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
      fakeProcess.stdout.emit('line', responseJson);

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
      fakeProcess.stdout.emit('line', errorJson);

      await expect(responsePromise).rejects.toThrow('Invalid request');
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
      fakeProcess.stdout.emit('line', notificationJson);

      await new Promise((resolve) => setTimeout(resolve, 10));

      expect(handler).toHaveBeenCalledWith({ data: 'hello' });
    });
  });

  describe('onAgentRequest', () => {
    it('calls handler and responds with result', async () => {
      const handler = vi.fn((method, params, respond, respondError) => {
        respond({ handled: true });
      });
      client.onAgentRequest(handler);

      const requestJson = JSON.stringify({
        jsonrpc: '2.0',
        id: 42,
        method: 'agent/request',
        params: { action: 'test' },
      });
      fakeProcess.stdout.emit('line', requestJson);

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
      fakeProcess.stdout.emit('line', requestJson);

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
