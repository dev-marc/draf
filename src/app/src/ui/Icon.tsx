import Svg, { Path } from 'react-native-svg';

const PATHS = {
  /** Gender-neutral on purpose. */
  runner:
    'M13.2 4.2a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M13.5 8.5L10.5 14l3.5 3l-1 4.5M10.5 14l-2 3.5H4M13.5 8.5l2.5 3l3.5-.5M13.5 8.5L9 8l-2.5 3.5',
  gear:
    'M10.03 4.87L10.04 1.79L13.96 1.79L13.97 4.87L15.65 5.56L17.83 3.39L20.61 6.17L18.44 8.35L19.13 10.03L22.21 10.04L22.21 13.96L19.13 13.97L18.44 15.65L20.61 17.83L17.83 20.61L15.65 18.44L13.97 19.13L13.96 22.21L10.04 22.21L10.03 19.13L8.35 18.44L6.17 20.61L3.39 17.83L5.56 15.65L4.87 13.97L1.79 13.96L1.79 10.04L4.87 10.03L5.56 8.35L3.39 6.17L6.17 3.39L8.35 5.56ZM15.2 12a3.2 3.2 0 1 1-6.4 0a3.2 3.2 0 1 1 6.4 0Z',
  chart: 'M3 21h18M6.5 17v-5M12 17V5M17.5 17V9',
  left: 'M15 5l-7 7l7 7',
  right: 'M9 5l7 7l-7 7',
  pencil: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.500 19zM13.500 7l3.500 3.500',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  share:
    'M15.5 5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M3.5 12a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M15.5 19a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0M8.2 10.7l7.6-4.4M8.2 13.3l7.6 4.4',
};

/** Decoration: the button around it has the text. */
export const Icon = ({ name, color, size = 20 }: { name: keyof typeof PATHS; color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path d={PATHS[name]} fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
