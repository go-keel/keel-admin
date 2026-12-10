import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import {
  type AvailableFeaturesQuery,
  ensureAvailableFeatures,
} from './availability';

const key = ['app', 'features'];
const queryOf = (
  queryFn: () => Promise<readonly string[] | null>,
): AvailableFeaturesQuery => ({ queryKey: key, queryFn });

describe('ensureAvailableFeatures', () => {
  it('no query configured (the baseline): no restriction', async () => {
    expect(await ensureAvailableFeatures(new QueryClient(), null)).toBeNull();
  });

  it('fetches once, then reads the cache without a request, even when the query is stale by time', async () => {
    const queryFn = vi.fn(async () => ['sms']);
    const qc = new QueryClient({
      defaultOptions: { queries: { staleTime: 0 } },
    });
    const query = queryOf(queryFn);
    expect(await ensureAvailableFeatures(qc, query)).toEqual(['sms']);
    expect(await ensureAvailableFeatures(qc, query)).toEqual(['sms']);
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it('after the derived repo invalidates it (a switch), waits for the new set instead of answering with the old one', async () => {
    const queryFn = vi
      .fn<() => Promise<readonly string[] | null>>()
      .mockResolvedValueOnce(['sms'])
      .mockResolvedValueOnce(['email']);
    const qc = new QueryClient();
    const query = queryOf(queryFn);
    expect(await ensureAvailableFeatures(qc, query)).toEqual(['sms']);
    await qc.invalidateQueries({ queryKey: key });
    expect(await ensureAvailableFeatures(qc, query)).toEqual(['email']);
  });

  it('a failure is thrown to the shell, which shows the retry screen', async () => {
    const query = queryOf(() => Promise.reject(new Error('down')));
    await expect(
      ensureAvailableFeatures(new QueryClient(), query),
    ).rejects.toThrow('down');
  });

  it('accepts only the allowed fields: select is rejected at compile time, since the gate and the menu must read the same data', () => {
    const query: AvailableFeaturesQuery = {
      queryKey: key,
      queryFn: async () => ['sms'],
      // @ts-expect-error select is not allowed
      select: (data) => data,
    };
    expect(query.queryKey).toBe(key);
  });
});
