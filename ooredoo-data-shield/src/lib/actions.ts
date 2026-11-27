'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from './api';
import { useApp } from './app-context';
import type { CtaAction, Run } from './types';

/** Pipeline actions shared by the pipeline page, the guide bar and stage CTAs. */
export function useRunActions() {
  const { run, adoptRun, fail, toast } = useApp();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  const call = useCallback(
    async (name: string, fn: () => Promise<Run>, okMsg?: string): Promise<Run | null> => {
      setBusy(name);
      try {
        const r = await fn();
        adoptRun(r);
        if (okMsg) toast('ok', okMsg);
        return r;
      } catch (e) {
        fail(e);
        return null;
      } finally {
        setBusy(null);
      }
    },
    [adoptRun, fail, toast],
  );

  const id = run?.id;
  const scan = useCallback(() => (id ? call('scan', () => api.scan(id)) : Promise.resolve(null)), [id, call]);
  const recommend = useCallback(
    () => (id ? call('recommend', () => api.recommend(id), 'Protection plan proposed') : Promise.resolve(null)),
    [id, call],
  );
  const cancel = useCallback(() => (id ? call('cancel', () => api.cancel(id), 'Run cancelled') : Promise.resolve(null)), [id, call]);
  const retry = useCallback(() => (id ? call('retry', () => api.retry(id)) : Promise.resolve(null)), [id, call]);
  const revise = useCallback(() => (id ? call('revise', () => api.revise(id)) : Promise.resolve(null)), [id, call]);
  const transform = useCallback(
    (injectFault = false) => (id ? call('transform', () => api.transform(id, injectFault)) : Promise.resolve(null)),
    [id, call],
  );
  const publish = useCallback(
    () => (id ? call('publish', () => api.publish(id), 'Protected dataset published') : Promise.resolve(null)),
    [id, call],
  );

  /** Execute the backend-provided call to action for the current state. */
  const runCta = useCallback(
    async (action: CtaAction) => {
      switch (action) {
        case 'scan':
          await scan();
          router.push('/pipeline?tab=discovery');
          break;
        case 'recommend':
          if (await recommend()) router.push('/review');
          break;
        case 'review':
          router.push('/review');
          break;
        case 'revise':
          await revise();
          router.push('/review');
          break;
        case 'transform':
          router.push('/transform');
          break;
        case 'view_validation':
          router.push('/transform');
          break;
        case 'publish':
        case 'view_destination':
          router.push('/deployment');
          break;
        case 'retry':
          await retry();
          break;
        default:
          break;
      }
    },
    [scan, recommend, revise, retry, router],
  );

  /**
   * One-click demo scenario: creates a real run on the seeded database with the
   * default churn objective and turns the guide on. Nothing is auto-approved.
   */
  const startDemo = useCallback(async () => {
    setBusy('demo');
    try {
      const r = await api.createRun({
        source_id: 'seeded',
        objective: 'churn_analytics',
        destination: { type: 'sqlite' },
        options: { allow_email_recovery: true },
      });
      adoptRun(r);
      router.push('/pipeline');
      return r;
    } catch (e) {
      fail(e);
      return null;
    } finally {
      setBusy(null);
    }
  }, [adoptRun, fail, router]);

  return { busy, scan, recommend, cancel, retry, revise, transform, publish, runCta, startDemo };
}
