import Svg, { Path } from 'react-native-svg';
import { ACTIVITY_ICONS } from '../core/activityIcons';
import type { ActivityType } from '../core/activityType';

const PATHS = {
  rocket:
    'M9 15c-.5-5 3-10.5 11-11.5c-1 8-6.5 11.5-11.5 11M9 15l-1-1M9.3 9.5H6L3 13l4.5.8M14.5 14.7V18L11 21l-.8-4.5M13.6 9.2a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0-2.4 0M6.5 17c-1.5.5-2.5 2-2.7 3.7c1.7-.2 3.2-1.2 3.7-2.7',
  gear:
    'M10.03 4.87L10.04 1.79L13.96 1.79L13.97 4.87L15.65 5.56L17.83 3.39L20.61 6.17L18.44 8.35L19.13 10.03L22.21 10.04L22.21 13.96L19.13 13.97L18.44 15.65L20.61 17.83L17.83 20.61L15.65 18.44L13.97 19.13L13.96 22.21L10.04 22.21L10.03 19.13L8.35 18.44L6.17 20.61L3.39 17.83L5.56 15.65L4.87 13.97L1.79 13.96L1.79 10.04L4.87 10.03L5.56 8.35L3.39 6.17L6.17 3.39L8.35 5.56ZM15.2 12a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 1 1 6.4 0Z',
  chart: 'M3 21h18M6.5 17v-5M12 17V5M17.5 17V9',
  left: 'M15 5l-7 7l7 7',
  right: 'M9 5l7 7l-7 7',
  pencil: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.500 19zM13.500 7l3.500 3.500',
  download: 'M12 4v11M7 10.5l5 5l5-5M4 20h16',
  trash: 'M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 14h10l1-14M10 10.5v6M14 10.5v6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  image: 'M4 5h16v14H4zM4 16l5-5l4 4l2.5-2.5L20 17M14.5 9.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0-2.6 0',
  link:
    'M10 14a4 4 0 0 0 5.7 0l3.6-3.6a4 4 0 0 0-5.7-5.7L12 6.3M14 10a4 4 0 0 0-5.7 0l-3.6 3.6a4 4 0 0 0 5.7 5.7l1.6-1.6',
  share:
    'M15.5 5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15.5 19a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8.2 10.7l7.6-4.4M8.2 13.3l7.6 4.4',
};

/** Decoration: the button around it has the text. */
export const Icon = ({ name, color, size = 20 }: { name: keyof typeof PATHS; color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path d={PATHS[name]} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** The icon of a type of activity. What is around it has the name of the type. */
export const TypeIcon = ({ type, color, size = 24 }: { type: ActivityType; color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path d={ACTIVITY_ICONS[type]} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
