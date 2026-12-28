// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { expect, it, vi } from 'vitest';
import { PaceChart } from '../../src/components/Charts';
import './i18n';

// Without a real page nothing has a size, and then there is no chart.
vi.mock('recharts', async (original) => ({
  ...(await original<typeof import('recharts')>()),
  ResponsiveContainer: ({ children }: { children: ReactElement<{ width: number; height: number }> }) => cloneElement(children, { width: 400, height: 220 }),
}));

it.each([[1000, '20:00'], [100, '2:00']])('has a pace per %d metres on its axis', (paceM, pace) => {
  render(<PaceChart rows={[{ km: 0, pace: 1200 }, { km: 0.5, pace: 1200 }, { km: 1, pace: 1200 }]} paceM={paceM} />);
  const labels = [...document.querySelectorAll('text')].map((label) => label.textContent);
  expect(labels).toContain(pace);
  document.body.replaceChildren();
});
