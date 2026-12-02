import { describe, expect, it } from 'vitest';
import { ENGINE_PLACEHOLDER } from '../index';

describe('project scaffold smoke test', () => {
  it('engine module imports without DOM usage', () => {
    expect(ENGINE_PLACEHOLDER).toBe(true);
  });
});
