import { describe, expect, it } from 'vitest';
import { createHash, createHmac } from 'node:crypto';
import { verifyHmacSignature, HmacVerificationError } from '../backend/src/util/hmac.js';

/** Signs like Kiro Crew's gateway (kiro_crew/apps/proxy_auth.py): Unix seconds, hex digest. */
function crewSign(
  secret: string,
  method: string,
  target: string,
  body: string,
  ts: number,
): string {
  const bodyHash = createHash('sha256').update(body, 'utf-8').digest('hex');
  const mac = createHmac('sha256', secret)
    .update(`${String(ts)}:${method}:${target}:${bodyHash}`, 'utf-8')
    .digest('hex');
  return `${String(ts)}:${mac}`;
}

describe('verifyHmacSignature (Kiro Crew proxy signature)', () => {
  const secret = 'per-app-secret';
  const now = Math.floor(Date.now() / 1000);

  it('accepts a request signed by the Crew gateway', () => {
    const header = crewSign(secret, 'POST', '/api/prompt', '{"taskId":"T-1"}', now);
    expect(() => {
      verifyHmacSignature(header, secret, {
        method: 'POST',
        path: '/api/prompt',
        body: '{"taskId":"T-1"}',
      });
    }).not.toThrow();
  });

  it('rejects a changed body, a changed target, a stale timestamp and a missing header', () => {
    const header = crewSign(secret, 'GET', '/api/tasks?x=1', '', now);
    const check = (h: string | undefined, path: string, body = ''): void => {
      verifyHmacSignature(h, secret, { method: 'GET', path, body });
    };
    expect(() => {
      check(header, '/api/tasks?x=1', 'tampered');
    }).toThrow(HmacVerificationError);
    expect(() => {
      check(header, '/api/tasks?x=2');
    }).toThrow(HmacVerificationError);
    expect(() => {
      check(crewSign(secret, 'GET', '/api/tasks', '', now - 120), '/api/tasks');
    }).toThrow(HmacVerificationError);
    expect(() => {
      check(undefined, '/api/tasks');
    }).toThrow(HmacVerificationError);
  });
});
