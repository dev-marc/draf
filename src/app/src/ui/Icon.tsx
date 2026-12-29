import Svg, { Path } from 'react-native-svg';
import { ACTIVITY_ICONS } from '../core/activityIcons';
import type { ActivityType } from '../core/activityType';
import type { GearKind } from '../core/gear';
import { GEAR_ICONS } from '../core/gearIcons';
import { ICONS } from './icons';

/** Decoration: the button around it has the text. */
export const Icon = ({ name, color, size = 20, weight = 2.2 }: { name: keyof typeof ICONS; color: string; size?: number; weight?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path d={ICONS[name]} fill="none" stroke={color} strokeWidth={weight} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** The icon of a type of activity. What is around it has the name of the type. */
export const TypeIcon = ({ type, color, size = 24 }: { type: ActivityType; color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path d={ACTIVITY_ICONS[type]} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

/** The icon of a kind of gear. What is around it has the name. */
export const GearIcon = ({ kind, color, size = 24 }: { kind: GearKind; color: string; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path d={GEAR_ICONS[kind]} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
