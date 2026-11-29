/** @vitest-environment jsdom */
import { act, type ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from '../../src/ui/components/AppShell';
import { InstallHint } from '../../src/ui/components/InstallHint';
import { ar } from '../../src/ui/copy/ar';

vi.mock('next/link', () => ({ default: (props: ComponentProps<'a'>) => <a {...props} /> }));

const originalUserAgent = window.navigator.userAgent;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.defineProperty(window.navigator, 'userAgent', { value: originalUserAgent, configurable: true });
  globalThis.localStorage?.clear();
});

function stubIos() {
  Object.defineProperty(window.navigator, 'userAgent', {
    value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    configurable: true,
  });
}

function stubStandalone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(display-mode: standalone)',
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function fireInstallPrompt(outcome: 'accepted' | 'dismissed' = 'accepted') {
  const event = new Event('beforeinstallprompt') as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: string }>;
  };
  event.prompt = vi.fn(async () => undefined);
  event.userChoice = Promise.resolve({ outcome });
  act(() => { window.dispatchEvent(event); });
  return event;
}

describe('home-screen install hint', () => {
  it('stays hidden on a desktop browser with no install prompt', () => {
    render(<InstallHint />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('stays hidden when the app is already installed (standalone)', () => {
    stubStandalone();
    render(<InstallHint />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('shows the manual two-step guidance on iOS Safari', () => {
    stubIos();
    render(<InstallHint />);
    expect(screen.getByRole('note').textContent).toContain(ar.installHint.iosBody);
    expect(screen.queryByRole('button', { name: ar.installHint.install })).toBeNull();
  });

  it('offers the native prompt when the browser fires beforeinstallprompt', async () => {
    render(<InstallHint />);
    const event = fireInstallPrompt('accepted');
    const button = screen.getByRole('button', { name: ar.installHint.install });
    fireEvent.click(button);
    await waitFor(() => expect(event.prompt).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('note')).toBeNull());
    expect(globalThis.localStorage.getItem('kayyal:install-hint-hidden')).toBe('1');
  });

  it('remembers "later" and never re-asks', () => {
    stubIos();
    render(<InstallHint />);
    fireEvent.click(screen.getByRole('button', { name: ar.installHint.later }));
    expect(screen.queryByRole('note')).toBeNull();
    cleanup();
    render(<InstallHint />);
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('appears inside the app shell on /today only', () => {
    stubIos();
    render(<AppShell role="owner" activePath="/today"><p>content</p></AppShell>);
    expect(screen.getByLabelText(ar.installHint.title)).toBeTruthy();
    cleanup();
    render(<AppShell role="owner" activePath="/cash"><p>content</p></AppShell>);
    expect(screen.queryByLabelText(ar.installHint.title)).toBeNull();
  });
});
