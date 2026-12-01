'use client';

import { useEffect, useState } from 'react';

import { ar } from '../copy/ar';

/** The non-standard but widely supported install prompt event (Chrome/Android). */
interface BeforeInstallPromptEvent extends Event {
  readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
  prompt: () => Promise<void>;
}

const STORAGE_KEY = 'kayyal:install-hint-hidden';

type Variant = 'hidden' | 'prompt' | 'ios';

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent);
}

function alreadyInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.matchMedia?.('(display-mode: standalone)').matches === true) return true;
  return (navigator as { standalone?: boolean }).standalone === true;
}

function wasDismissed(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * One calm, dismissible card that helps the owner install Kiyyal on the phone
 * home screen. Purely informational; it never blocks and never re-asks once
 * dismissed. Android/Chrome gets the native prompt, iOS Safari gets the two
 * manual steps (PWA_RULES targets: Chrome/Android primary, iOS graceful).
 */
export function InstallHint() {
  const [variant, setVariant] = useState<Variant>('hidden');
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if (wasDismissed() || alreadyInstalled()) return;
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setDeferred(event as BeforeInstallPromptEvent);
      setVariant('prompt');
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    if (isIosSafari()) setVariant('ios');
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  }, []);

  const hide = (remember: boolean) => {
    if (remember) {
      try { globalThis.localStorage?.setItem(STORAGE_KEY, '1'); } catch { /* storage unavailable: hint may reappear */ }
    }
    setVariant('hidden');
  };

  if (variant === 'hidden') return null;

  const install = async () => {
    if (!deferred) return;
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      hide(choice.outcome === 'accepted');
    } catch {
      hide(false);
    }
  };

  return (
    <section aria-label={ar.installHint.title} className="install-hint" role="note">
      <div className="install-hint__text">
        <strong>{ar.installHint.title}</strong>
        <p>{variant === 'ios' ? ar.installHint.iosBody : ar.installHint.body}</p>
      </div>
      <div className="install-hint__actions">
        {variant === 'prompt' ? (
          <button className="install-hint__install" onClick={() => { void install(); }} type="button">
            {ar.installHint.install}
          </button>
        ) : null}
        <button className="install-hint__later" onClick={() => hide(true)} type="button">
          {ar.installHint.later}
        </button>
      </div>
    </section>
  );
}
