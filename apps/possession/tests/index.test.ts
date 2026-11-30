import { describe, it, expect } from 'vitest';
import { NAME } from '../src/index.js';

describe('possession', () => {
  it('exports NAME', () => {
    expect(NAME).toBe('possession');
  });
});
