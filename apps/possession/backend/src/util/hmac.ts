// apps/possession/backend/src/util/hmac.ts

import { createHmac, createHash } from 'node:crypto';

export class HmacVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HmacVerificationError';
  }
}

interface RequestInfo {
  method: string;
  path: string;
  body: string;
}

/**
 * Verify HMAC signature from X-KiroCrew-Proxy header.
 * Format: timestamp:hmac-sha256
 * HMAC computed over: timestamp:METHOD:/api/path[?query]:sha256hex(body)
 * Accepts hex or base64 digests.
 * Throws HmacVerificationError on mismatch or timestamp out of bounds.
 */
export function verifyHmacSignature(
  header: string | undefined,
  secret: string,
  request: RequestInfo,
): void {
  if (header === undefined) {
    throw new HmacVerificationError('Missing X-KiroCrew-Proxy header');
  }

  const parts = header.split(':');
  if (parts.length !== 2 || parts[0] === undefined || parts[1] === undefined) {
    throw new HmacVerificationError('Invalid X-KiroCrew-Proxy header format');
  }

  const timestamp = parseInt(parts[0], 10);
  const receivedHmac = parts[1];

  if (Number.isNaN(timestamp)) {
    throw new HmacVerificationError('Invalid timestamp in X-KiroCrew-Proxy header');
  }

  // Check timestamp within 60 seconds. Crew signs with Unix seconds; accept milliseconds too.
  const now = Date.now();
  const timestampMs = timestamp < 1e12 ? timestamp * 1000 : timestamp;
  if (Math.abs(now - timestampMs) > 60000) {
    throw new HmacVerificationError('Timestamp out of bounds');
  }

  // Compute body hash
  const bodyHash = createHash('sha256').update(request.body, 'utf-8').digest('hex');

  // Compute expected HMAC
  const message = `${timestamp}:${request.method}:${request.path}:${bodyHash}`;
  const expectedHmac = createHmac('sha256', secret).update(message, 'utf-8').digest('hex');

  // Try hex comparison first
  if (receivedHmac.toLowerCase() === expectedHmac.toLowerCase()) {
    return;
  }

  // Try base64 comparison
  const expectedHmacBase64 = Buffer.from(expectedHmac, 'hex').toString('base64');
  if (receivedHmac === expectedHmacBase64) {
    return;
  }

  throw new HmacVerificationError('HMAC signature mismatch');
}
