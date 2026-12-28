// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { App } from './App';
import './i18n';

const send = vi.fn(() => { throw new Error('no request allowed'); });

beforeAll(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  send.mockClear();
  vi.stubGlobal('fetch', send);
  vi.stubGlobal('XMLHttpRequest', send);
  vi.stubGlobal('WebSocket', send);
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { sendBeacon: send }));
});
afterEach(cleanup);

const point = (lat: number, second: number) =>
  `<trkpt lat="${lat}" lon="0"><time>2026-01-01T09:00:0${second}Z</time></trkpt>`;
const gpx = (points: string, name = '') => `<gpx><trk>${name && `<name>${name}</name>`}<trkseg>${points}</trkseg></trk></gpx>`;
const choose = (text: string, name = 'run.gpx') =>
  fireEvent.change(screen.getByLabelText('GPX file'), { target: { files: [new File([text], name)] } });

it('starts empty and dark, and toggles to light', () => {
  render(<App />);
  expect(screen.getByText('No activity yet')).toBeTruthy();
  expect(screen.getByText(/processed in your browser and is not sent or stored/)).toBeTruthy();
  expect(document.documentElement.lang).toBe('en-GB');
  expect(document.documentElement.dataset.theme).toBe('dark');
  fireEvent.click(screen.getByText('Light theme'));
  expect(document.documentElement.dataset.theme).toBe('light');
});

it.each([
  ['<gpx', 'not a valid GPX file'],
  ['<gpx/>', 'no points'],
  [gpx('<trkpt lat="0" lon="0"/>'), 'no times'],
])('explains what is wrong with %s', async (text, message) => {
  render(<App />);
  choose(text);
  expect(screen.getByRole('status').textContent).toBe('Busy with run.gpx…');
  expect((await screen.findByRole('alert')).textContent).toContain(message);
});

it('shows statistics without sending anything, also when values are missing', async () => {
  render(<App />);
  choose(gpx(point(0, 0) + point(0.0001, 4)));
  expect(await screen.findByText('Untitled activity')).toBeTruthy();
  expect(screen.getByText('0.01')).toBeTruthy();
  expect(screen.getByText('There is no elevation in this file.')).toBeTruthy();
  expect(screen.getByText('2 points used, 0 left out')).toBeTruthy();
  expect(send).not.toHaveBeenCalled();
});

it('shows only the file that was chosen last', async () => {
  render(<App />);
  choose(gpx(point(0, 0), 'First'));
  choose(gpx(point(0, 0), 'Second'));
  expect(await screen.findByText('Second')).toBeTruthy();
  expect(screen.queryByText('First')).toBeNull();
});
