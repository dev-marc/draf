import type { Ref } from 'react';
import Svg, { Circle, G, Image, Path, Polyline, Rect, Text } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { ACTIVITY_ICONS } from '../core/activityIcons';
import { GEAR_ICONS } from '../core/gearIcons';
import { nameOf } from '../core/runName';
import {
  BORDER, DESCRIPTION_SIZE, FIGURE_SIZE, fitText, FOOTER, GEAR_ICON, GEAR_NAME_LEFT, GEAR_NAME_SPACE, GEAR_SIZE, IMAGE, IN_ROW, LABEL_HEIGHT,
  LABEL_SIZE, LINE_HEIGHT, SIDE, textWidth, type Box, type ImageFigure, type ImageLabel, type ImageLayout, type ImageRoute,
} from '../core/shareImage';
import type { ShareChoices } from '../core/sharing/choices';
import type { RunSummary } from '../core/types';
import { useGearName } from './gear';
import { DASH, formatDate, formatDuration, formatKm, formatMetres, formatSeconds, formatTime } from './format';
import { useRate } from './rate';
import { colors, fonts, mapColors } from './tokens';

const LEFT = SIDE;
const RIGHT = IMAGE.width - LEFT;
const COLUMN = (RIGHT - LEFT) / IN_ROW;
const TOP_TEXT = 36;
const ICON = 60;
/** Of the name, right of the icon. */
const NAME_LEFT = LEFT + ICON + 22;
const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

/** About the width of a figure in Anton, as a part of the font size. SVG cannot measure it. */
const displayWidth = (value: string): number =>
  [...value].reduce((width, character) => width + (/[:.,]/.test(character) ? 0.24 : character === '1' ? 0.33 : 0.49), 0);

type DisplayProps = { x: number; y: number; size: number; color?: string; children: string };

/** Slanted Anton in capitals, like the titles in the app. `y` is the line that the letters stand on. */
function Display({ x, y, size, color = colors.ink, children }: DisplayProps) {
  return (
    <G transform={`translate(${x} ${y}) skewX(-8)`}>
      <Text fontFamily={fonts.display} fontSize={size} fill={color}>{children.toUpperCase()}</Text>
    </G>
  );
}

/** The icon is always there. What is off is not in the texts either. */
function Strip({ run, choices, height }: { run: RunSummary; choices: ShareChoices; height: number }) {
  const { i18n } = useTranslation();
  const { startedAt, utcOffsetMin } = run;
  const when = [
    choices.date && formatDate(startedAt, utcOffsetMin, i18n.language),
    choices.time && formatTime(startedAt, utcOffsetMin, i18n.language),
  ].filter(Boolean).join(', ');
  const y = height / 2 + 13;
  const space = RIGHT - NAME_LEFT - (when ? textWidth(when) * TOP_TEXT + 40 : 0);
  return (
    <>
      <G transform={`translate(${LEFT} ${(height - ICON) / 2}) scale(${ICON / 24})`}>
        <Path d={ACTIVITY_ICONS[run.type]} stroke={colors.limeText} strokeWidth={2} {...ROUND} />
      </G>
      {choices.name && (
        <Text x={NAME_LEFT} y={y} fontFamily={fonts.sans} fontWeight="800" fontSize={TOP_TEXT} fill={colors.ink}>
          {fitText(nameOf(run), TOP_TEXT, space)}
        </Text>
      )}
      {when !== '' && (
        <Text x={RIGHT} y={y} textAnchor="end" fontFamily={fonts.sans} fontSize={TOP_TEXT} fill={colors.ink}>{when}</Text>
      )}
    </>
  );
}

type Background = { uri: string; pixels: Box; onLoad: () => void };

/** The route on the map, or its shape when there is no background. */
function RouteOnMap({ route, height, background }: { route: ImageRoute; height: number; background: Background | null }) {
  const { t } = useTranslation();
  const { start, finish } = route;
  const credit = t('image.credit');
  const width = credit.length * 13 + 28;
  return (
    <>
      <Rect x={0} y={0} width={IMAGE.width} height={height} fill={background ? mapColors.bg : mapColors.plain} />
      {background && (
        <Image
          href={{ uri: background.uri }} x={(IMAGE.width - background.pixels.width) / 2} y={(height - background.pixels.height) / 2}
          width={background.pixels.width} height={background.pixels.height} preserveAspectRatio="none" onLoad={background.onLoad}
        />
      )}
      {background && route.lines.map((points, i) => (
        <Polyline key={`casing-${i}`} points={points} stroke={mapColors.casing} strokeWidth={22} {...ROUND} />
      ))}
      {route.lines.map((points, i) => (
        <Polyline key={`line-${i}`} points={points} stroke={mapColors.line} strokeWidth={background ? 10 : 14} {...ROUND} />
      ))}
      <Rect x={start.x - 21} y={start.y - 21} width={42} height={42} fill={colors.lime} stroke={colors.bg} strokeWidth={6} />
      <Circle cx={finish.x} cy={finish.y} r={21} fill={colors.ink} stroke={colors.bg} strokeWidth={6} />
      {background && (
        <>
          <Rect x={IMAGE.width - width} y={height - 44} width={width} height={44} fill="#FFFFFF" fillOpacity={0.88} />
          <Text x={IMAGE.width - 14} y={height - 13} textAnchor="end" fontFamily={fonts.sans} fontSize={26} fill={mapColors.line}>
            {credit}
          </Text>
        </>
      )}
    </>
  );
}

function useFigure(run: RunSummary, analysis: Analysis): (figure: ImageFigure) => { label: string; value: string; unit?: string } {
  const { t, i18n } = useTranslation();
  const rate = useRate(run.type);
  return (figure) => {
    switch (figure) {
      case 'distance':
        return { label: t('record.distance'), value: formatKm(run.distanceM, i18n.language), unit: t('record.km', { value: '' }).trim() };
      case 'gain': {
        const gain = analysis.elevationGainM;
        return {
          label: t('image.gain'), value: gain === null ? DASH : formatMetres(gain, i18n.language),
          unit: gain === null ? undefined : t('activity.metres'),
        };
      }
      case 'movingTime':
        return { label: t('activity.movingTime'), value: formatSeconds(analysis.movingS) };
      case 'movingPace':
        return { label: rate.moving, ...rate.figure(paceSPerKm(analysis.movingS, run.distanceM)) };
      case 'totalTime':
        return { label: t('activity.totalTime'), value: formatDuration(run.elapsedMs) };
      case 'averagePace':
        return { label: rate.averageShort, ...rate.figure(paceSPerKm(run.elapsedMs / 1000, run.distanceM)) };
    }
  };
}

function Footer() {
  const { t } = useTranslation();
  const top = IMAGE.height - FOOTER;
  const base = top + 56;
  return (
    <>
      <Rect x={LEFT} y={top} width={RIGHT - LEFT} height={2} fill="#3A3A40" />
      <Display x={LEFT} y={base} size={36} color={colors.limeText}>{t('app.name')}</Display>
      <G transform={`translate(${LEFT} ${base + 12}) skewX(-30)`}>
        <Rect x={0} y={-4} width={66} height={4} fill={colors.limeText} />
      </G>
      <Text x={LEFT + 92} y={base - 4} fontFamily={fonts.sans} fontSize={22} fill={colors.ink}>{t('image.slogan')}</Text>
      <Text x={RIGHT} y={base - 4} textAnchor="end" fontFamily={fonts.sans} fontSize={22} fill={colors.ink}>{t('image.site')}</Text>
    </>
  );
}

type Props = {
  ref?: Ref<Svg>;
  run: RunSummary;
  analysis: Analysis;
  choices: ShareChoices;
  layout: ImageLayout;
  /** None without them, or when the runner does not share them. */
  labels: ImageLabel[];
  /** Of the description. None without one, or when the runner does not share it. */
  lines: string[];
  /** Null when the route is too short to hide its ends. */
  route: ImageRoute | null;
  /** Null without a map. */
  background: Background | null;
};

/** The image that a runner shares, at the size of the space around it. Only with what the runner chose. */
export function ShareImage({ ref, run, analysis, choices, layout, labels, lines, route, background }: Props) {
  const figureOf = useFigure(run, analysis);
  const gearName = useGearName();
  const { strip, gear, description, map, rows } = layout;
  const below = map ? map.y + map.height : 0;
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${IMAGE.width} ${IMAGE.height}`}>
      <Rect x={0} y={0} width={IMAGE.width} height={IMAGE.height} fill={colors.bg} />
      {route && map && (
        <>
          <G transform={`translate(0 ${map.y})`}>
            <RouteOnMap route={route} height={map.height - BORDER} background={background} />
          </G>
          {/* Also cover the parts of the map that are too large. */}
          <Rect x={0} y={0} width={IMAGE.width} height={map.y} fill={colors.bg} />
          <Rect x={0} y={below - BORDER} width={IMAGE.width} height={IMAGE.height - below + BORDER} fill={colors.bg} />
          <Rect x={0} y={below - BORDER} width={IMAGE.width} height={BORDER} fill={colors.lime} />
        </>
      )}
      <Strip run={run} choices={choices} height={strip.height} />
      {gear && run.gear && (
        <>
          <G transform={`translate(${LEFT} ${gear.y}) scale(${GEAR_ICON / 24})`}>
            <Path d={GEAR_ICONS[run.gear.kind]} stroke={colors.limeText} strokeWidth={2} {...ROUND} />
          </G>
          <Text x={GEAR_NAME_LEFT} y={gear.y + 35} fontFamily={fonts.sans} fontWeight="800" fontSize={GEAR_SIZE} fill={colors.ink}>
            {fitText(gearName(run.gear), GEAR_SIZE, GEAR_NAME_SPACE)}
          </Text>
        </>
      )}
      {labels.map(({ text, x, y, width }) => (
        <G key={`label-${text}-${y}-${x}`}>
          <Rect x={x} y={y} width={width} height={LABEL_HEIGHT} fill={colors.limeSoft} />
          <Text x={x + width / 2} y={y + 34} textAnchor="middle" fontFamily={fonts.sans} fontWeight="800" fontSize={LABEL_SIZE} fill={colors.limeText}>
            {text}
          </Text>
        </G>
      ))}
      {lines.map((line, i) => (
        <Text key={`line-${i}`} x={LEFT} y={description.y + 28 + i * LINE_HEIGHT} fontFamily={fonts.sans} fontSize={DESCRIPTION_SIZE} fill={colors.ink}>
          {line}
        </Text>
      ))}
      {rows.map((row, i) => row.figures.map((figure, j) => {
        const { label, value, unit } = figureOf(figure);
        const x = LEFT + j * COLUMN;
        const base = row.y + 32 + FIGURE_SIZE;
        return (
          <G key={figure}>
            <Text
              x={x} y={base - FIGURE_SIZE - 8} fontFamily={fonts.sans} fontWeight="800" fontSize={24} letterSpacing={0.9} fill={colors.ink}
            >
              {label.toUpperCase()}
            </Text>
            <Display x={x} y={base} size={FIGURE_SIZE}>{value}</Display>
            {unit !== undefined && (
              <Display x={x + displayWidth(value) * FIGURE_SIZE + 10} y={base} size={28}>{unit}</Display>
            )}
          </G>
        );
      }))}
      <Footer />
    </Svg>
  );
}
