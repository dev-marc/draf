import { Circle, G, Image, Polyline, Rect, Text } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { BORDER, type Frame } from '../core/imageLayout';
import type { ImageStyle } from '../core/imageStyle';
import { thinLine, type Box, type ImageRoute as Route, type Place } from '../core/shareImage';
import { colors, fonts, imageColors, mapColors } from './tokens';

const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

const Lines = ({ route, color, width }: { route: Pick<Route, 'lines'>; color: string; width: number }) =>
  route.lines.map((points, i) => <Polyline key={i} points={points} stroke={color} strokeWidth={width} {...ROUND} />);

/** The square is the start, and the circle the finish. */
function Ends({ route: { start, finish }, size }: { route: Route; size: number }) {
  return (
    <>
      <Rect x={start.x - size} y={start.y - size} width={2 * size} height={2 * size} fill={colors.lime} stroke={colors.bg} strokeWidth={6} />
      <Circle cx={finish.x} cy={finish.y} r={size} fill={colors.ink} stroke={colors.bg} strokeWidth={6} />
    </>
  );
}

const RINGS = 11;

/** From the outside to the inside, each ring covers the middle of the one before it. They fade towards the outside. */
function Rings({ route, height }: { route: Route; height: number }) {
  const thin = { lines: route.lines.map(thinLine) };
  const step = Math.min(72, Math.max(50, height / 9));
  return Array.from({ length: RINGS }, (_, i) => {
    const ring = RINGS - i;
    const width = ring * step + 10;
    const light = Math.max(0.1, 0.75 - 0.06 * ring);
    const mix = (from: number, to: number) => Math.round(from + (to - from) * light);
    return (
      <G key={ring}>
        <Lines route={thin} color={`rgb(${mix(11, 200)}, ${mix(11, 255)}, ${mix(12, 0)})`} width={width + 6} />
        <Lines route={thin} color={colors.bg} width={width} />
      </G>
    );
  });
}

/** The credit that OpenStreetMap asks for, in the corner of the map. */
function Credit({ width, height }: Box) {
  const { t } = useTranslation();
  const credit = t('image.credit');
  const size = Math.min(26, Math.floor((width - 28) / (credit.length * 0.5)));
  const wide = credit.length * size * 0.5 + 28;
  return (
    <>
      <Rect x={width - wide} y={height - size - 18} width={wide} height={size + 18} fill="#FFFFFF" fillOpacity={0.88} />
      <Text x={width - 14} y={height - 13} textAnchor="end" fontFamily={fonts.sans} fontSize={size} fill={mapColors.line}>{credit}</Text>
    </>
  );
}

export type Background = { uri: string; pixels: Box; onLoad: () => void };

type Props = { style: ImageStyle; route: Route; frame: Frame; /** Null without a map. */ background: Background | null };

/** The route on the map, or its shape. What sticks out above or below the frame must be covered. */
export function ImageRoute({ style, route, frame, background }: Props) {
  const { x, y, width, height } = frame;
  const isPaper = style === 'raceNumber';
  const isLight = style === 'map';
  return (
    <G transform={`translate(${x} ${y})`}>
      {isLight && <Rect x={0} y={0} width={width} height={height} fill={background ? mapColors.bg : mapColors.plain} />}
      {style === 'echo' && <Rings route={route} height={height} />}
      {background && (
        <Image
          href={{ uri: background.uri }} x={(width - background.pixels.width) / 2} y={(height - background.pixels.height) / 2}
          width={background.pixels.width} height={background.pixels.height} preserveAspectRatio="none" onLoad={background.onLoad}
        />
      )}
      {isLight && (
        <>
          {background && <Lines route={route} color={mapColors.casing} width={22} />}
          <Lines route={route} color={mapColors.line} width={background ? 10 : 14} />
        </>
      )}
      {isPaper && (
        <>
          <Lines route={route} color={background ? mapColors.casing : mapColors.line} width={background ? 16 : 20} />
          <Lines route={route} color={background ? mapColors.line : mapColors.casing} width={background ? 7 : 8} />
        </>
      )}
      {!isLight && !isPaper && (
        <>
          {/* Keeps the route apart from the large figure. */}
          {style === 'poster' && <Lines route={route} color={colors.bg} width={40} />}
          <Lines route={route} color={colors.lime} width={18} />
        </>
      )}
      <Ends route={route} size={isPaper ? 15 : 21} />
      {background && <Credit width={width} height={height} />}
      {isPaper && background && (
        // Its border also covers the parts of the map that are too large.
        <Rect x={0} y={0} width={width} height={height} fill="none" stroke={imageColors.onPaper} strokeWidth={6} />
      )}
    </G>
  );
}

/** Lime with a dark edge, so that it stands out on light and dark images. */
export const LineOnPhoto = ({ route }: { route: Route }) => (
  <>
    <Lines route={route} color={mapColors.line} width={22} />
    <Lines route={route} color={mapColors.casing} width={12} />
    <Ends route={route} size={21} />
  </>
);

export type Photo = { uri: string; at: Place & Box; onLoad: () => void };

/** The image of the runner, with the route on it if there is one. What sticks out must be covered. */
export const PhotoRoute = ({ photo: { uri, at, onLoad }, route, frame }: { photo: Photo; route: Route | null; frame: Frame }) => (
  <G transform={`translate(${frame.x} ${frame.y})`}>
    <Image href={{ uri }} x={at.x} y={at.y} width={at.width} height={at.height} preserveAspectRatio="none" onLoad={onLoad} />
    {route && <LineOnPhoto route={route} />}
  </G>
);

/** Around the route on black: covers what sticks out, before the texts are drawn there. */
export function AroundRoute({ frame: { y, height }, width, bottom, hasLine }: { frame: Frame; width: number; bottom: number; hasLine: boolean }) {
  return (
    <>
      <Rect x={0} y={0} width={width} height={y} fill={colors.bg} />
      <Rect x={0} y={y + height} width={width} height={bottom - y - height} fill={colors.bg} />
      {hasLine && <Rect x={0} y={y + height} width={width} height={BORDER} fill={colors.lime} />}
    </>
  );
}
