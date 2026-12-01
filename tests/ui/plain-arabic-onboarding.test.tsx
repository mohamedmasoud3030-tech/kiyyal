/** @vitest-environment jsdom */
import type { ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { guideForPath, PageGuide } from '../../src/ui/components/PageGuide';
import { FirstRunBanner } from '../../src/ui/components/FirstRunBanner';
import { FirstRunContent } from '../../src/ui/components/FirstRunContent';
import { AppShell } from '../../src/ui/components/AppShell';
import { ar } from '../../src/ui/copy/ar';

vi.mock('next/link', () => ({ default: (props: ComponentProps<'a'>) => <a {...props} /> }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); globalThis.localStorage?.clear(); });

function stubSetupFetch({ complete = false, materials = 0, parties = 0, purchases = 0 } = {}) {
  vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
    const url = String(input);
    if (url.includes('/api/setup/status')) {
      return { ok: true, json: async () => ({ data: { complete, yard_name: 'ساحة جوال', materials_count: materials, opening_cash_posted: false } }) };
    }
    const count = url.includes('/api/materials') ? materials : url.includes('/api/parties') ? parties : purchases;
    return { ok: true, json: async () => ({ data: Array.from({ length: count }, () => ({})) }) };
  }));
}

describe('plain-Arabic page guide', () => {
  it('maps every main route to exactly one Egyptian-Arabic line, with detail fallbacks', () => {
    for (const path of ['/today', '/purchase', '/sale', '/payment', '/expense', '/inventory', '/materials', '/parties', '/cash', '/history', '/reports', '/directory', '/users', '/settings', '/regrade', '/start']) {
      expect(guideForPath(path), path).toBeTruthy();
    }
    expect(guideForPath('/parties/abc-123')).toBe(ar.guides.detailLines['/parties']);
    expect(guideForPath('/transactions/xyz/receipt')).toBe(ar.guides.detailLines['/transactions']);
    expect(guideForPath('/login')).toBeNull();
  });

  it('renders the guide once and hides it after dismissal', () => {
    render(<PageGuide activePath="/purchase" />);
    expect(screen.getByRole('note').textContent).toContain(ar.guides.lines['/purchase']);
    fireEvent.click(screen.getByRole('button', { name: ar.guides.dismiss }));
    expect(screen.queryByRole('note')).toBeNull();
    cleanup();
    render(<PageGuide activePath="/purchase" />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('shows the guide inside the app shell for the active page', () => {
    render(<AppShell role="owner" activePath="/cash"><p>content</p></AppShell>);
    expect(screen.getByRole('note').textContent).toContain(ar.guides.lines['/cash']);
  });
});

describe('guided first-run flow', () => {
  it('treats the wizard state as the only setup gate: a configured yard reads ready with no parties and no purchase', async () => {
    stubSetupFetch({ complete: true, materials: 5, parties: 0, purchases: 0 });
    render(<FirstRunBanner />);
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalledTimes(4));
    expect(screen.queryByText(ar.firstRun.bannerTitle)).toBeNull();
  });

  it('shows the today banner linking to /start only while the wizard state says setup is unfinished', async () => {
    stubSetupFetch({ complete: false, materials: 0, parties: 0, purchases: 0 });
    render(<FirstRunBanner />);
    const link = await screen.findByRole('link', { name: ar.firstRun.bannerAction });
    expect(link.getAttribute('href')).toBe('/start');
  });

  it('points an unfinished yard at the setup wizard instead of a checklist', async () => {
    stubSetupFetch({ complete: false, materials: 2, parties: 0, purchases: 0 });
    render(<FirstRunContent role="owner" />);
    const action = await screen.findByRole('link', { name: ar.firstRun.finishSetupAction });
    expect(action.getAttribute('href')).toBe('/setup');
    expect(screen.queryByRole('link', { name: ar.firstRun.steps.purchase.action })).toBeNull();
  });

  it('shows a ready yard with parties and the first purchase as optional next steps, never as unfinished setup', async () => {
    stubSetupFetch({ complete: true, materials: 5, parties: 0, purchases: 0 });
    render(<FirstRunContent role="owner" />);
    await screen.findByText(ar.firstRun.allDoneDescription);
    expect(screen.getByText(ar.firstRun.nextStepsTitle)).toBeTruthy();
    expect(screen.getByText(ar.firstRun.nextStepsDescription)).toBeTruthy();
    expect(screen.getAllByText(ar.firstRun.optionalLabel).length).toBe(2);
    expect(screen.getByRole('link', { name: new RegExp(ar.firstRun.steps.parties.action) }).getAttribute('href')).toBe('/parties');
    expect(screen.getByRole('link', { name: new RegExp(ar.firstRun.steps.purchase.action) }).getAttribute('href')).toBe('/purchase');
    expect(screen.queryByText(ar.firstRun.stepPending)).toBeNull();
  });

  it('keeps optional steps marked done once the yard has parties and a purchase', async () => {
    stubSetupFetch({ complete: true, materials: 5, parties: 3, purchases: 1 });
    render(<FirstRunContent role="owner" />);
    await screen.findByText(ar.firstRun.allDoneDescription);
    expect(screen.queryByText(ar.firstRun.optionalLabel)).toBeNull();
    expect(screen.getAllByText(ar.firstRun.stepDone).length).toBe(2);
  });

  it('keeps operators out of the owner setup flow', async () => {
    stubSetupFetch({ complete: false, materials: 0, parties: 0, purchases: 0 });
    render(<FirstRunContent role="operator" />);
    await screen.findByText(ar.firstRun.ownerOnly);
    expect(screen.queryByRole('link', { name: ar.firstRun.finishSetupAction })).toBeNull();
  });

  it('fails closed with an Arabic explanation when the authoritative setup status cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
      if (String(input).includes('/api/setup/status')) return { ok: false, json: async () => ({}) };
      return { ok: true, json: async () => ({ data: [] }) };
    }));
    render(<FirstRunContent role="owner" />);
    await screen.findByText(ar.firstRun.statusError);
  });

  it('does not let a failing optional count hide the ready state', async () => {
    vi.stubGlobal('fetch', vi.fn(async (input: unknown) => {
      const url = String(input);
      if (url.includes('/api/setup/status')) return { ok: true, json: async () => ({ data: { complete: true } }) };
      if (url.includes('/api/parties')) return { ok: false, json: async () => ({}) };
      return { ok: true, json: async () => ({ data: [] }) };
    }));
    render(<FirstRunContent role="owner" />);
    await screen.findByText(ar.firstRun.allDoneDescription);
  });
});
