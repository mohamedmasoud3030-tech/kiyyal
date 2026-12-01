/** @vitest-environment jsdom */
import type { ComponentProps } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SetupContent } from '../../src/ui/components/SetupContent';
import { ar } from '../../src/ui/copy/ar';

vi.mock('next/link', () => ({ default: (props: ComponentProps<'a'>) => <a {...props} /> }));

const incompleteStatus = { data: { complete: false, yard_name: '', materials_count: 0, opening_cash_posted: false } };
const completeStatus = { data: { complete: true, yard_name: 'ساحة', materials_count: 3, opening_cash_posted: true } };

function mockFetch(statusPayload: unknown, postOk = true, withMaterials = false) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/setup/status') {
      return new Response(JSON.stringify(statusPayload), { status: 200 });
    }
    if (url === '/api/setup' && init?.method === 'POST') {
      if (!postOk) {
        return new Response(JSON.stringify({ error: { code: 'conflict', message: 'تم إعداد الساحة بالفعل' } }), { status: 409 });
      }
      return new Response(JSON.stringify({
        yard_name: 'ساحة الاختبار', materials_created: 5,
        ...(withMaterials ? {
          materials: ar.setup.starterMaterials.map((name, index) => ({ id: `material-id-${index + 1}`, display_name: name })),
        } : {}),
        opening_cash_posted: false, opening_cash_amount: '0.00', idempotent_replay: false,
      }), { status: 201 });
    }
    if (url === '/api/stock/movements' && init?.method === 'POST') {
      return new Response(JSON.stringify({
        id: 'tx-1', number: '1', kind: 'opening', direction: 'in', quantity_kg: '1250.5',
        cost_per_kg: null, reason: null, business_date: '2026-11-29', idempotent_replay: false,
      }), { status: 201 });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
}

beforeEach(() => {
  document.cookie = 'kayyal_csrf=test-token';
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('SetupContent', () => {
  it('blocks operators before any data request', () => {
    const fetchMock = mockFetch(incompleteStatus);
    vi.stubGlobal('fetch', fetchMock);
    render(<SetupContent role="operator" />);
    expect(screen.getByText(ar.setup.forbiddenDescription)).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('offers the normal screens when the yard is already configured', async () => {
    vi.stubGlobal('fetch', mockFetch(completeStatus));
    render(<SetupContent role="owner" />);
    expect(await screen.findByText(ar.setup.alreadyCompleteTitle)).toBeTruthy();
  });

  it('walks the five steps and posts yard, starter materials and opening cash once', async () => {
    const fetchMock = mockFetch(incompleteStatus);
    vi.stubGlobal('fetch', fetchMock);
    render(<SetupContent role="owner" />);

    // Step 1: yard name is required before advancing.
    fireEvent.click(await screen.findByText(ar.setup.nextAction));
    expect(screen.queryByText(ar.setup.materialsStepTitle)).toBeNull();
    fireEvent.change(screen.getByLabelText(new RegExp(ar.setup.yardNameLabel)), { target: { value: 'ساحة الاختبار' } });
    fireEvent.click(screen.getByText(ar.setup.nextAction));

    // Step 2: the five starter materials are prefilled and editable.
    expect(await screen.findByText(ar.setup.materialsStepTitle)).toBeTruthy();
    const nameInputs = screen.getAllByLabelText(new RegExp(ar.setup.materialNameLabel));
    expect(nameInputs.length).toBe(ar.setup.starterMaterials.length);
    fireEvent.click(screen.getByText(ar.setup.nextAction));

    // Step 3: opening cash, zero is a valid explicit choice (left empty = 0).
    expect(await screen.findByText(ar.setup.cashStepTitle)).toBeTruthy();
    fireEvent.click(screen.getByText(ar.setup.nextAction));

    // Step 4: optional opening stock, skipped here.
    expect(await screen.findByText(ar.setup.openingStockStepTitle)).toBeTruthy();
    fireEvent.click(screen.getByText(ar.setup.nextAction));

    // Step 5: review then start.
    expect(await screen.findByText(ar.setup.reviewStepTitle)).toBeTruthy();
    fireEvent.click(screen.getByText(ar.setup.startAction));

    await waitFor(() => {
      const postCall = fetchMock.mock.calls.find(([input]) => String(input) === '/api/setup');
      expect(postCall).toBeTruthy();
      const body = JSON.parse(String((postCall![1] as RequestInit).body)) as {
        yard_name: string; materials: unknown[]; opening_cash: string;
      };
      expect(body.yard_name).toBe('ساحة الاختبار');
      expect(body.materials.length).toBe(ar.setup.starterMaterials.length);
      expect(body.opening_cash).toBe('0');
    });
    expect(await screen.findByText(ar.setup.doneTitle)).toBeTruthy();
  });

  it('surfaces a server refusal instead of pretending success', async () => {
    const fetchMock = mockFetch(incompleteStatus, false);
    vi.stubGlobal('fetch', fetchMock);
    render(<SetupContent role="owner" />);
    fireEvent.change(await screen.findByLabelText(new RegExp(ar.setup.yardNameLabel)), { target: { value: 'ساحة الاختبار' } });
    fireEvent.click(screen.getByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.startAction));
    await waitFor(() => expect(screen.queryByText(ar.setup.doneTitle)).toBeNull());
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('posts optional opening stock per material with its own idempotency key', async () => {
    const fetchMock = mockFetch(incompleteStatus, true, true);
    vi.stubGlobal('fetch', fetchMock);
    render(<SetupContent role="owner" />);
    fireEvent.change(await screen.findByLabelText(new RegExp(ar.setup.yardNameLabel)), { target: { value: 'ساحة الاختبار' } });
    fireEvent.click(screen.getByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.nextAction));

    // Opening stock: only the first material gets a quantity.
    expect(await screen.findByText(ar.setup.openingStockStepTitle)).toBeTruthy();
    const quantities = screen.getAllByLabelText(new RegExp(ar.setup.openingStockQuantityLabel));
    fireEvent.change(quantities[0]!, { target: { value: '1250.5' } });
    fireEvent.click(screen.getByText(ar.setup.nextAction));
    fireEvent.click(await screen.findByText(ar.setup.startAction));

    await waitFor(() => {
      const stockCalls = fetchMock.mock.calls.filter(([input]) => String(input) === '/api/stock/movements');
      expect(stockCalls.length).toBe(1);
      const body = JSON.parse(String((stockCalls[0]![1] as RequestInit).body)) as { kind: string; quantity_kg: string; material_id: string };
      expect(body.kind).toBe('opening');
      expect(body.quantity_kg).toBe('1250.5');
      expect(body.material_id).toBe('material-id-1');
      const headers = (stockCalls[0]![1] as RequestInit).headers as Record<string, string>;
      expect(headers['idempotency-key']).toBeTruthy();
    });
    expect(await screen.findByText(ar.setup.doneTitle)).toBeTruthy();
  });
});
