// The texts around the phone, and the made-up activities on it. All other texts come from the app.
export const TITLES = {
  '1-record': {
    'en-US': ['Your activity stays', 'yours', 'Record your route and pace. No account needed.'],
    'nl-NL': ['Jouw activiteit blijft', 'van jou', 'Neem je route, afstand en tempo op. Zonder account.'],
  },
  '2-types': {
    'en-US': ['Run, walk, cycle', 'or swim', 'Seven types of activity, each with the right figures.'],
    'nl-NL': ['Lopen, fietsen', 'of zwemmen', 'Zeven types activiteiten, elk met de juiste cijfers.'],
  },
  '3-activity': {
    'en-US': ['Every kilometre', 'in view', 'Time, pace, elevation and splits.'],
    'nl-NL': ['Elke kilometer', 'in beeld', 'Tijd, tempo, hoogtemeters en splits.'],
  },
  '4-list': {
    'en-US': ['Kept', 'on your phone', 'Your activities go online only if you choose to.'],
    'nl-NL': ['Bewaard', 'op je telefoon', 'Je activiteiten gaan alleen online als jij daarvoor kiest.'],
  },
  '5-image': {
    'en-US': ['Share only', 'what you choose', 'Start and finish stay hidden, unless you show them.'],
    'nl-NL': ['Jij kiest', 'wat je deelt', 'Je start en finish zijn verborgen, tenzij je dat uitzet.'],
  },
  '6-stats': {
    'en-US': ['Month', 'by month', 'See what you did, for each type of activity.'],
    'nl-NL': ['Maand', 'voor maand', 'Bekijk wat je hebt gedaan, per type activiteit.'],
  },
};

/** Of the first activity. A name is the same in both languages. */
export const GEAR = { kind: 'shoes', name: 'Comet' };

export const DESCRIPTION = {
  'en-US': 'Easy lap around the park with Sam. The last kilometres felt great.',
  'nl-NL': 'Rustig rondje om het park met Sam. Laatste kilometers gingen lekker.',
};

/** Kilometres, moving time, and pace or speed. Labels are those that Draf comes with: see `labels.standard` in the texts of the app. */
export const ACTIVITIES = [
  { type: 'road', name: 'Dawn Run', at: '2026-12-27T08:12', km: 3.31, time: '18:12', rate: '5:30', labels: ['race'] },
  { type: 'cycling', name: 'Daylight Ride', at: '2026-12-25T14:05', km: 31.42, time: '1:13:50', rate: 25.5 },
  { type: 'walking', name: 'Recharge Walk', at: '2026-12-23T12:31', km: 4.86, time: '53:37', rate: '11:02', labels: ['recovery'] },
  { type: 'trail', name: 'Kickstart Run', at: '2026-12-20T09:40', km: 11.07, time: '1:08:38', rate: '6:12' },
  { type: 'swimming', name: 'Daylight Swim', at: '2026-12-18T17:15', km: 1.25, time: '25:38', rate: '2:03' },
];

/** Of one type, in the last months: the newest first. Kilometres, moving time in minutes, and activities. */
export const MONTHS = [
  { km: 31.31, minutes: 167, count: 5 }, { km: 29.55, minutes: 162, count: 4 }, { km: 46.39, minutes: 255, count: 6 }, { km: 39.32, minutes: 212, count: 5 },
  { km: 34.86, minutes: 190, count: 5 }, { km: 41.03, minutes: 227, count: 6 }, { km: 47.85, minutes: 263, count: 7 }, { km: 52.4, minutes: 283, count: 7 },
  { km: 36.2, minutes: 201, count: 5 }, { km: 28.7, minutes: 158, count: 4 }, { km: 33.15, minutes: 184, count: 5 }, { km: 24.9, minutes: 139, count: 4 },
];
