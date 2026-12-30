/** Dark theme, copied from src/web/src/tokens.css. */
export const colors = {
  bg: '#0B0B0C',
  surface: '#161618',
  surfaceRaised: '#222226',
  line: '#2E2E2E',
  lineStrong: '#6B6B72',
  ink: '#FFFFFF',
  inkMuted: '#B3B3B8',
  lime: '#C8FF00',
  limeText: '#C8FF00',
  limeSoft: '#1C2400',
  onLime: '#0B0B0C',
  ctaBg: '#C8FF00',
  ctaInk: '#0B0B0C',
  danger: '#FF6B5E',
  focus: '#C8FF00',
} as const;

/** The map has light tiles in every theme. */
export const mapColors = { bg: '#EBEBE6', line: '#0B0B0C', casing: '#C8FF00', /** Behind a route without a map. */ plain: '#EEFFB8', /** What will be deleted. */ gone: '#C4281A', goneCasing: '#FFFFFF' } as const;

/** Only in a shared image: the paper of the race number, and the large figure of the poster. */
export const imageColors = { paper: '#F7F7F2', onPaper: '#0B0B0C', hole: '#C5C5BE', poster: '#4A4A52', posterUnit: '#8A8A92' } as const;

export const space = { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24, 8: 32, 12: 48 } as const;

export const fonts = { display: 'Anton', sans: 'Archivo' } as const;

export const skew = { display: '-8deg', bar: '-30deg' } as const;
