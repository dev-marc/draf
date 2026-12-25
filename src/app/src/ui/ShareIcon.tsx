import Svg, { Path } from 'react-native-svg';
import { colors } from './tokens';

/** A link. Decoration: the text next to it says that the run is shared. */
export const ShareIcon = () => (
  <Svg width={24} height={24} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    <Path
      d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.700l-1.400 1.400M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.400-1.400"
      fill="none" stroke={colors.lime} strokeWidth={2.2} strokeLinecap="round"
    />
  </Svg>
);
