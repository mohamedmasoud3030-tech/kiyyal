'use client';

import Link from 'next/link';

import { ar, type AppRole } from '../copy/ar';
import { requireInjectedRole } from '../requiredRole';
import { isSetupComplete, useSetupStatus } from '../hooks/useSetupStatus';
import { PageContainer } from './PageContainer';
import { PageHeader } from './PageHeader';
import { Section } from './Section';
import { StatePanel } from './StatePanel';

interface NextStepView {
  readonly key: 'parties' | 'purchase';
  readonly href: string;
  readonly done: boolean;
}

/**
 * Guided first-run page. Setup completion is the server's setup status, so a
 * yard that finished the wizard reads as ready here and on the today screen.
 * Parties and the first purchase are offered as optional next steps: they make
 * the books sharper, they are not a gate.
 */
export function FirstRunContent({ role }: { readonly role?: AppRole }) {
  const resolvedRole = requireInjectedRole(role);
  const state = useSetupStatus();

  if (resolvedRole !== 'owner') {
    return (
      <PageContainer>
        <StatePanel description={ar.firstRun.ownerOnly} headingLevel={1} title={ar.firstRun.title} />
      </PageContainer>
    );
  }

  if (state.status === 'loading') {
    return (
      <PageContainer>
        <StatePanel description={ar.firstRun.description} headingLevel={1} title={ar.common.loading} />
      </PageContainer>
    );
  }
  if (state.status === 'error') {
    return (
      <PageContainer>
        <StatePanel description={ar.firstRun.statusError} headingLevel={1} title={ar.firstRun.title} tone="warning" />
      </PageContainer>
    );
  }

  const { setup } = state;

  if (!isSetupComplete(setup)) {
    return (
      <PageContainer>
        <PageHeader
          description={ar.firstRun.setupPendingDescription}
          eyebrow={ar.firstRun.eyebrow}
          title={ar.firstRun.setupPendingTitle}
        />
        <Section title={ar.firstRun.setupPendingTitle}>
          <div className="first-run-done">
            <p>{ar.firstRun.setupPendingDescription}</p>
            <Link className="first-run-done__action" href="/setup" prefetch={false}>{ar.firstRun.finishSetupAction}</Link>
          </div>
        </Section>
      </PageContainer>
    );
  }

  const nextSteps: readonly NextStepView[] = [
    { key: 'parties', href: '/parties', done: setup.partiesCount > 0 },
    { key: 'purchase', href: '/purchase', done: setup.hasPurchase },
  ];

  return (
    <PageContainer>
      <PageHeader
        description={ar.firstRun.description}
        eyebrow={ar.firstRun.eyebrow}
        title={ar.firstRun.title}
      />
      <Section title={ar.firstRun.allDoneTitle}>
        <div className="first-run-done">
          <p>{ar.firstRun.allDoneDescription}</p>
          <Link className="first-run-done__action" href="/today" prefetch={false}>{ar.firstRun.allDoneAction}</Link>
        </div>
      </Section>
      <Section title={ar.firstRun.nextStepsTitle}>
        <p className="first-run-next-steps__lead">{ar.firstRun.nextStepsDescription}</p>
        <ol className="first-run-steps">
          {nextSteps.map((step) => {
            const copy = ar.firstRun.steps[step.key];
            return (
              <li className={`first-run-step${step.done ? ' first-run-step--done' : ''}`} key={step.key}>
                <div className="first-run-step__body">
                  <h2>{copy.title}</h2>
                  <p>{copy.description}</p>
                </div>
                {step.done ? (
                  <span className="first-run-step__state">{ar.firstRun.stepDone}</span>
                ) : (
                  <Link className="first-run-step__action" href={step.href} prefetch={false}>
                    {copy.action}
                    <span className="first-run-step__optional">{ar.firstRun.optionalLabel}</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </Section>
    </PageContainer>
  );
}
