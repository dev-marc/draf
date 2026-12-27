import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { colors, mapColors } from './tokens';

const ROUTE =
  'M330 900C300 800 360 740 430 700C520 650 500 560 590 500C680 440 790 470 810 380C830 290 740 230 640 250C540 270 520 350 420 360C310 370 250 430 230 530C215 600 240 640 236 700';

/** Made-up streets, parks and water: not a real place, and nothing is loaded for it. */
const Streets = () => (
  <>
    <Path d="M480 300L790 290L770 560L520 600Z" fill="#C9E3B4" />
    <Path d="M0 950C300 900 500 1050 1000 900V1000H0Z" fill="#AAD3DF" />
    <G stroke={colors.ink} strokeWidth={16} fill="none">
      <Path d="M0 172L1000 296M0 485L1000 612M0 802L1000 926M170 0L225 1000M428 0L462 1000M705 0L672 1000M940 0L910 1000" />
      <Path
        strokeWidth={8}
        d="M0 319L1000 440M0 641L1000 765M300 0L333 1000M568 0L561 1000M825 0L790 1000"
      />
    </G>
  </>
);

/** The same made-up run with or without a map. Decoration: the text below it says which one it is. */
export function ExampleRoute({ withMap }: { withMap: boolean }) {
  const line = { fill: 'none', strokeLinecap: 'round' } as const;
  return (
    <Svg
      width="100%" height="100%" viewBox="160 180 720 780" preserveAspectRatio="xMidYMid slice"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    >
      <Rect x={0} y={0} width={1000} height={1000} fill={withMap ? mapColors.bg : mapColors.plain} />
      {withMap && <Streets />}
      {withMap && <Path d={ROUTE} stroke={mapColors.casing} strokeWidth={28} {...line} />}
      <Path d={ROUTE} stroke={mapColors.line} strokeWidth={withMap ? 12 : 16} {...line} />
      <Rect x={306} y={876} width={48} height={48} fill={colors.lime} stroke={colors.bg} strokeWidth={8} />
      <Circle cx={236} cy={700} r={24} fill={colors.ink} stroke={colors.bg} strokeWidth={8} />
    </Svg>
  );
}
