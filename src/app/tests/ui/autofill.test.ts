const native = { commit: jest.fn(), cancel: jest.fn() };
let mockModule: typeof native | null;
jest.mock('expo', () => ({ requireOptionalNativeModule: (name: string) => (name === 'DrafAutofill' ? mockModule : null) }));

const load = (): typeof import('../../src/platform/autofill') => require('../../src/platform/autofill');

beforeEach(() => {
  jest.resetModules();
  jest.resetAllMocks();
  mockModule = native;
});

it.each(['commit', 'cancel'] as const)('passes on %s, and nothing else', (action) => {
  load().autofill[action]();
  expect([native.commit.mock.calls.length, native.cancel.mock.calls.length]).toEqual(action === 'commit' ? [1, 0] : [0, 1]);
});

it.each(['commit', 'cancel'] as const)('never fails because of %s', (action) => {
  native[action].mockImplementation(() => { throw new Error('broken'); });
  expect(() => load().autofill[action]()).not.toThrow();
  expect(native[action]).toHaveBeenCalledTimes(1);
  jest.resetModules();
  mockModule = null;
  expect(() => load().autofill[action]()).not.toThrow();
});
