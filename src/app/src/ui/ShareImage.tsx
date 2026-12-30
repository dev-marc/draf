import type { Ref } from 'react';
import Svg, { G, Path, Rect, Text } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { paceSPerKm, type Analysis } from '../core/analysis/analyze';
import { ACTIVITY_ICONS } from '../core/activityIcons';
import { GEAR_ICONS } from '../core/gearIcons';
import {
  DESCRIPTION_SIZE, FIRST_LINE, FOOTER, GEAR_ICON, GEAR_NAME_LEFT, GEAR_SIZE, LABEL_SIZE, LINE_HEIGHT, NAME_SIZE, placeBig, TAG_HEIGHT,
  TYPE_ICON, WHEN_SIZE, type ImageFigure, type ImageLayout, type ImageTags, type PlacedFigure,
} from '../core/imageLayout';
import { isFramed, type ImageStyle } from '../core/imageStyle';
import { nameOf } from '../core/runName';
import { displayWidth, fitText, IMAGE, SIDE, type ImageRoute as Route } from '../core/shareImage';
import type { ShareChoices } from '../core/sharing/choices';
import type { RunSummary } from '../core/types';
import { DASH, formatDate, formatDuration, formatKm, formatMetres, formatSeconds, formatTime } from './format';
import { AroundRoute, ImageRoute, PhotoRoute, type Background, type Photo } from './ImageRoute';
import { useRate } from './rate';
import { colors, fonts, imageColors } from './tokens';

const LEFT = SIDE;
const RIGHT = IMAGE.width - LEFT;
const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;

type DisplayProps = { x: number; y: number; size: number; color?: string; children: string };

/** Slanted Anton in capitals, like the titles in the app. `y` is the line that the letters stand on. */
function Display({ x, y, size, color = colors.ink, children }: DisplayProps) {
  return (
    <G transform={`translate(${x} ${y}) skewX(-8)`}>
      <Text fontFamily={fonts.display} fontSize={size} fill={color}>{children.toUpperCase()}</Text>
    </G>
  );
}

const Drawing = ({ d, x, y, size }: { d: string; x: number; y: number; size: number }) => (
  <G transform={`translate(${x} ${y}) scale(${size / 24})`}>
    <Path d={d} stroke={colors.limeText} strokeWidth={2} {...ROUND} />
  </G>
);

type HeaderProps = { run: RunSummary; choices: ShareChoices; header: ImageLayout['header'] };

/** The icon is always there. What is off is not in the texts either. */
function Header({ run, choices, header: { icon, textLeft, name, when: whenY } }: HeaderProps) {
  const { i18n } = useTranslation();
  const { startedAt, utcOffsetMin } = run;
  const when = [
    choices.date && formatDate(startedAt, utcOffsetMin, i18n.language),
    choices.time && formatTime(startedAt, utcOffsetMin, i18n.language),
  ].filter(Boolean).join(', ');
  return (
    <>
      <Drawing d={ACTIVITY_ICONS[run.type]} x={icon.x} y={icon.y} size={TYPE_ICON} />
      {choices.name && (
        <Display x={textLeft + 4} y={name} size={NAME_SIZE} color={colors.limeText}>
          {fitText(nameOf(run).toUpperCase(), NAME_SIZE, RIGHT - (textLeft + 4), displayWidth)}
        </Display>
      )}
      {when !== '' && <Text x={textLeft} y={whenY} fontFamily={fonts.sans} fontSize={WHEN_SIZE} fill={colors.ink}>{when}</Text>}
    </>
  );
}

function Tags({ run, tags: { gear, labels }, at }: { run: RunSummary; tags: ImageTags; at: ImageLayout['tags'] }) {
  return (
    <>
      {gear && run.gear && (
        <>
          <Drawing d={GEAR_ICONS[run.gear.kind]} x={at.x + gear.x} y={at.y + gear.y + (TAG_HEIGHT - GEAR_ICON) / 2} size={GEAR_ICON} />
          <Text x={at.x + gear.x + GEAR_NAME_LEFT} y={at.y + gear.y + 35} fontFamily={fonts.sans} fontWeight="800" fontSize={GEAR_SIZE} fill={colors.ink}>
            {gear.text}
          </Text>
        </>
      )}
      {labels.map(({ text, x, y, width }) => (
        <G key={`label-${text}-${y}-${x}`}>
          <Rect x={at.x + x} y={at.y + y} width={width} height={TAG_HEIGHT} fill={colors.limeSoft} />
          <Text
            x={at.x + x + width / 2} y={at.y + y + 34} textAnchor="middle" fontFamily={fonts.sans} fontWeight="800" fontSize={LABEL_SIZE} fill={colors.limeText}
          >
            {text}
          </Text>
        </G>
      ))}
    </>
  );
}

type Value = { label: string; value: string; unit?: string };

function useFigure(run: RunSummary, analysis: Analysis): (figure: ImageFigure) => Value {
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

function Figure({ at: { x, y, size }, of: { label, value, unit } }: { at: PlacedFigure; of: Value }) {
  return (
    <G>
      <Text x={x} y={y - size - 8} fontFamily={fonts.sans} fontWeight="800" fontSize={24} letterSpacing={0.9} fill={colors.ink}>{label.toUpperCase()}</Text>
      <Display x={x} y={y} size={size}>{value}</Display>
      {unit !== undefined && <Display x={x + displayWidth(value) * size + 10} y={y} size={28}>{unit}</Display>}
    </G>
  );
}

function BigFigure({ big, of: { value, unit } }: { big: NonNullable<ImageLayout['big']>; of: Value }) {
  const { x, y, size, unitX, unitSize } = placeBig(value, unit, big);
  return (
    <>
      <Display x={x} y={y} size={size} color={imageColors.poster}>{value}</Display>
      {unit !== undefined && <Display x={unitX} y={y} size={unitSize} color={imageColors.posterUnit}>{unit}</Display>}
    </>
  );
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
  style: ImageStyle;
  run: RunSummary;
  analysis: Analysis;
  choices: ShareChoices;
  layout: ImageLayout;
  /** Without what is not there, or what the runner does not share. */
  tags: ImageTags;
  /** Of the description. None without one, or when the runner does not share it. */
  lines: string[];
  /** Null when the route is too short to hide its ends. */
  route: Route | null;
  /** Null without a map. */
  background: Background | null;
  /** Only in the style with an image of the runner. */
  photo: Photo | null;
};

/** The image that a runner shares, at the size of the space around it. Only with what the runner chose. */
export function ShareImage({ ref, style, run, analysis, choices, layout, tags, lines, route, background, photo }: Props) {
  const figureOf = useFigure(run, analysis);
  const { big, description } = layout;
  const routeOf = photo && layout.route ? <PhotoRoute photo={photo} route={route} frame={layout.route} />
    : route && layout.route && <ImageRoute style={style} route={route} frame={layout.route} background={background} />;
  return (
    <Svg ref={ref} width="100%" height="100%" viewBox={`0 0 ${IMAGE.width} ${IMAGE.height}`}>
      <Rect x={0} y={0} width={IMAGE.width} height={IMAGE.height} fill={colors.bg} />
      {big && <BigFigure big={big} of={figureOf(big.figure)} />}
      {routeOf}
      {layout.route && <AroundRoute frame={layout.route} width={IMAGE.width} bottom={IMAGE.height} hasLine={isFramed(style)} />}
      <Header run={run} choices={choices} header={layout.header} />
      <Tags run={run} tags={tags} at={layout.tags} />
      {lines.map((line, i) => (
        <Text
          key={`line-${i}`} x={description.x} y={description.y + FIRST_LINE + i * LINE_HEIGHT} fontFamily={fonts.sans} fontSize={DESCRIPTION_SIZE} fill={colors.ink}
        >
          {line}
        </Text>
      ))}
      {layout.figures.map((at) => <Figure key={at.figure} at={at} of={figureOf(at.figure)} />)}
      <Footer />
    </Svg>
  );
}
