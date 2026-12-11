import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getAvailableFeatures,
  setAvailableFeatures,
  subscribeAvailableFeatures,
} from './availability';

afterEach(() => setAvailableFeatures(null));

describe('available features', () => {
  it('starts from initialAvailableFeatures: the baseline means no restriction', () => {
    expect(getAvailableFeatures()).toBeNull();
  });

  it('a new set is read back and notifies subscribers; the same set does not', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAvailableFeatures(listener);
    const set = ['sms'];
    setAvailableFeatures(set);
    setAvailableFeatures(set);
    expect(getAvailableFeatures()).toBe(set);
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    setAvailableFeatures(['email']);
    expect(listener).toHaveBeenCalledTimes(1);
  });
});
