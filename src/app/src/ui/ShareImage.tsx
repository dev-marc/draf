import type { Ref } from 'react';
import Svg, { Circle, G, Image, Polyline, Rect, Text } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { paceSPerKm } from '../core/analysis/analyze';
import { IMAGE, MAP_SIZE, type ImageRoute } from '../core/shareImage';
import type { RunSummary } from '../core/types';
import { formatDuration, formatKm, formatPace } from './format';
import { colors, fonts, mapColors } from './tokens';

const LEFT = 72;
const BORDER = 12;
const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

/** About the width of a text, as a part of the font size. SVG cannot measure it. */
const DISPLAY_WIDTH = 0.44;
const LABEL_WIDTH = 0.72;

type DisplayProps = { x: number; y: number; size: number; color?: string; children: string };

/** Slanted Anton in capitals, like the titles in the app. `y` is the line that the letters stand on. */
function Display({ x, y, size, color = colors.ink, children }: DisplayProps) {
  return (
    <G transform={`translate(${x} ${y}) skewX(-8)`}>
      <Text fontFamily={fonts.display} fontSize={size} fill={color}>{children.toUpperCase()}</Text>
    </G>
  );
}

function Name({ x, y, children }: { x: number; y: number; children: string }) {
  return (
    <Text x={x} y={y} fontFamily={fonts.sans} fontWeight="800" fontSize={34} letterSpacing={1.4} fill={colors.inkMuted}>
      {children.toUpperCase()}
    </Text>
  );
}

function RouteOnMap({ route, background, pixels, onLoad }: { route: ImageRoute; background: string; pixels: number; onLoad: () => void }) {
  const { t } = useTranslation();
  const credit = t('route.attribution');
  const width = credit.length * 14 + 28;
  const { start, finish } = route;
  return (
    <>
      <Image
        href={{ uri: background }} x={(MAP_SIZE - pixels) / 2} y={(MAP_SIZE - pixels) / 2} width={pixels} height={pixels}
        preserveAspectRatio="none" onLoad={onLoad}
      />
      {route.lines.map((points, i) => <Polyline key={`casing-${i}`} points={points} stroke={mapColors.casing} strokeWidth={22} {...ROUND} />)}
      {route.lines.map((points, i) => <Polyline key={`line-${i}`} points={points} stroke={mapColors.line} strokeWidth={10} {...ROUND} />)}
      <Rect x={start.x - 21} y={start.y - 21} width={42} height={42} fill={colors.lime} stroke={colors.bg} strokeWidth={5} />
      <Circle cx={finish.x} cy={finish.y} r={21} fill={colors.ink} stroke={colors.bg} strokeWidth={5} />
      <Rect x={MAP_SIZE - width} y={MAP_SIZE - BORDER - 44} width={width} height={44} fill="#FFFFFF" fillOpacity={0.88} />
      <Text x={MAP_SIZE - 14} y={MAP_SIZE - BORDER - 13} textAnchor="end" fontFamily={fonts.sans} fontSize={26} fill={mapColors.line}>
        {credit}
      </Text>
      {/* Also covers the part of the map that is too large. */}
      <Rect x={0} y={MAP_SIZE - BORDER} width={IMAGE.width} height={IMAGE.height - MAP_SIZE + BORDER} fill={colors.bg} />
      <Rect x={0} y={MAP_SIZE - BORDER} width={IMAGE.width} height={BORDER} fill={colors.lime} />
    </>
  );
}

type Props = {
  ref?: Ref<Svg>;
  run: RunSummary;
  /** Null when the route is too short to hide its ends: then there is no map. */
  route: ImageRoute | null;
  background: string | null;
  /** The size of the background in the image. */
  pixels: number;
  onBackground: () => void;
};

/** The image that a runner shares, at the size of the space around it. Never add a date, a time of day, a name or a word about hidden parts. */
export function ShareImage({ ref, run, route, background, pixels, onBackground }: Props) {
  const { t, i18n } = useTranslation();
  const time = formatDuration(run.elapsedMs);
  const pace = paceSPerKm(run.elapsedMs / 1000, run.distanceM);
  const paceText = formatPace(pace);
  // Without the map, the figures are in the middle.
  const [distanceY, rowY] = route ? [1165, 1445] : [453, 797];
  const right = LEFT + Math.max(time.length * 92 * DISPLAY_WIDTH, t('activity.time').length * 34 * LABEL_WIDTH) + 110;
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${IMAGE.width} ${IMAGE.height}`}>
      <Rect x={0} y={0} width={IMAGE.width} height={IMAGE.height} fill={colors.bg} />
      {route && background && <RouteOnMap route={route} background={background} pixels={pixels} onLoad={onBackground} />}

      <Name x={LEFT} y={distanceY}>{t('record.distance')}</Name>
      <Display x={LEFT} y={distanceY + 191} size={190} color={colors.limeText}>
        {t('record.km', { value: formatKm(run.distanceM, i18n.language) })}
      </Display>
      <Name x={LEFT} y={rowY}>{t('activity.time')}</Name>
      <Display x={LEFT} y={rowY + 98} size={92}>{time}</Display>
      <Name x={right} y={rowY}>{t('image.pace')}</Name>
      <Display x={right} y={rowY + 98} size={92}>{paceText}</Display>
      {pace !== null && (
        <Display x={right + paceText.length * 92 * DISPLAY_WIDTH + 16} y={rowY + 98} size={44}>{t('activity.perKm')}</Display>
      )}

      <Display x={LEFT} y={1805} size={100} color={colors.limeText}>{t('app.name')}</Display>
      <G transform={`translate(${LEFT} 1836) skewX(-30)`}>
        <Rect x={0} y={-9} width={176} height={9} fill={colors.limeText} />
      </G>
      <Text x={300} y={1762} fontFamily={fonts.sans} fontWeight="800" fontSize={34} fill={colors.ink}>{t('image.slogan')}</Text>
      <Text x={300} y={1808} fontFamily={fonts.sans} fontSize={34} fill={colors.inkMuted}>{t('image.site')}</Text>
    </Svg>
  );
}
