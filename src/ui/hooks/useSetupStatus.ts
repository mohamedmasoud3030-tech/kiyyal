'use client';

import { useEffect, useState } from 'react';

/**
 * First-run readiness. The single source of truth for "the yard is set up" is
 * the server's own setup status (`/api/setup/status`, the FR-15 wizard state):
 * name, starter materials and opening cash. The counts below only describe the
 * optional next steps a new yard is nudged toward (parties, first purchase);
 * they never decide whether setup is complete.
 */
export interface SetupStatus {
  readonly yardComplete: boolean;
  readonly materialsCount: number;
  readonly partiesCount: number;
  readonly hasPurchase: boolean;
}

export type SetupStatusState =
  | { readonly status: 'loading' }
  | { readonly status: 'error' }
  | { readonly status: 'loaded'; readonly setup: SetupStatus };

export function isSetupComplete(setup: SetupStatus): boolean {
  return setup.yardComplete;
}

async function readCount(response: Response): Promise<number> {
  if (!response.ok) throw new Error('setup_unavailable');
  const payload = await response.json() as { data?: unknown };
  if (!Array.isArray(payload.data)) throw new Error('setup_shape');
  return payload.data.length;
}

/** The optional-step counts must never turn a configured yard back into "unfinished". */
async function optionalCount(response: Response): Promise<number> {
  try {
    return await readCount(response);
  } catch {
    return 0;
  }
}

async function readYardComplete(response: Response): Promise<boolean> {
  if (!response.ok) throw new Error('setup_unavailable');
  const payload = await response.json() as { data?: { complete?: unknown } };
  if (typeof payload.data?.complete !== 'boolean') throw new Error('setup_shape');
  return payload.data.complete;
}

/**
 * Read-only first-run check. It issues no mutation, and it fails closed: if the
 * authoritative setup status cannot be read, callers show the Arabic error
 * state instead of guessing that the yard is ready.
 */
export function useSetupStatus(): SetupStatusState {
  const [state, setState] = useState<SetupStatusState>({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    const init: RequestInit = { credentials: 'same-origin', cache: 'no-store', signal: controller.signal };
    void Promise.all([
      fetch('/api/setup/status', init),
      fetch('/api/materials', init),
      fetch('/api/parties', init),
      fetch('/api/transactions?type=purchase&limit=1', init),
    ])
      .then(async ([statusResponse, materialsResponse, partiesResponse, purchasesResponse]) => {
        const yardComplete = await readYardComplete(statusResponse);
        const [materialsCount, partiesCount, purchasesCount] = await Promise.all([
          optionalCount(materialsResponse),
          optionalCount(partiesResponse),
          optionalCount(purchasesResponse),
        ]);
        setState({
          status: 'loaded',
          setup: { yardComplete, materialsCount, partiesCount, hasPurchase: purchasesCount > 0 },
        });
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setState({ status: 'error' });
      });
    return () => controller.abort();
  }, []);
  return state;
}
