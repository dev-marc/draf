// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { App } from './App';
import './i18n';

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
afterEach(cleanup);

const choose = () =>
  fireEvent.change(screen.getByLabelText('GPX-bestand'), { target: { files: [new File(['<gpx/>'], 'run.gpx')] } });

it('starts empty and dark, and toggles to light', () => {
  render(<App />);
  expect(screen.getByText('Nog geen run')).toBeTruthy();
  expect(document.documentElement.dataset.theme).toBe('dark');
  fireEvent.click(screen.getByText('Licht thema'));
  expect(document.documentElement.dataset.theme).toBe('light');
});

it('shows the translated API error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"code":"invalid_gpx"}', { status: 422 })));
  render(<App />);
  choose();
  expect((await screen.findByRole('alert')).textContent).toContain('geen geldig GPX-bestand');
});

it('shows statistics, also when optional values are null', async () => {
  const result = {
    name: null, startedAt: '2026-06-01T17:00:00Z', timeZone: 'Europe/Amsterdam', distanceM: 5012, elapsedS: 1600,
    movingS: 1500, movingPaceSPerKm: null, elapsedPaceSPerKm: 319, elevationGainM: null, elevationLossM: null,
    pointCount: 0, droppedPointCount: 0, splits: [], points: [],
  };
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(result))));
  render(<App />);
  choose();
  expect(await screen.findByText('Naamloze run')).toBeTruthy();
  expect(screen.getByText('5,01')).toBeTruthy();
  expect(screen.getByText('In dit bestand staat geen hoogte.')).toBeTruthy();
});
