import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Analysis } from '../core/analysis/analyze';
import { projectRoute, type Route, type RoutePoint } from '../core/analysis/route';
import { SHARE_PRIVACY } from '../core/sharing/link';
import { DEFAULT_TRIM_M, hasLine, TRIM_CHOICES, trimRoute, type TrimExtra } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { sharer } from '../platform/sharing';
import { Button } from './Button';
import { formatMetres } from './format';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { Switch } from './Switch';
import { Body, Label } from './Text';
import { colors, space } from './tokens';

function loadExtra(runId: string): TrimExtra {
  try {
    return sharer.extraFor(runId);
  } catch {
    // Storage is full. Sharing then fails too; until that, show the most that can be cut.
    return { start: 1, finish: 1 };
  }
}

type DrawingProps = {
  points: RoutePoint[]; visible: RoutePoint[]; hidden: RoutePoint[][]; route: Route; hiddenLines: string[]; isWhole: boolean;
};

/** The runner allowed the map before this screen opened. */
function Drawing({ points, visible, hidden, route, hiddenLines, isWhole }: DrawingProps) {
  const { t } = useTranslation();
  const map = useMapProgress(true);
  return (
    <>
      <RouteFrame
        map={map} points={points} visible={visible} hidden={hidden}
        mapLabel={t(isWhole ? 'route.mapAlt' : 'share.previewAlt')}
      >
        <RouteLine route={route} hidden={hiddenLines} label={t(isWhole ? 'route.alt' : 'share.previewAlt')} />
      </RouteFrame>
      <RouteLegend />
      {map.status === 'failed' && <MapFailed onRetry={map.retry} />}
      {map.status === 'loading' && <Button title={t('route.loading')} disabled />}
    </>
  );
}

function Preview({ points, trimM, extra }: { points: Analysis['points']; trimM: number | null; extra: TrimExtra }) {
  const { t } = useTranslation();
  const { visible, hidden, route, hiddenLines } = useMemo(() => {
    const { start, visible, finish } = trimRoute(points, trimM, extra);
    const hidden = [start, finish];
    const project = (part: RoutePoint[]) => projectRoute(part, ROUTE_SIZE, 40, points);
    return {
      visible, hidden,
      route: hasLine(visible) ? project(visible) : null,
      hiddenLines: hidden.flatMap((part) => project(part)?.lines ?? []),
    };
  }, [points, trimM, extra]);
  return (
    <Card>
      <Label accessibilityRole="header">{t('route.title')}</Label>
      {route ? (
        <Drawing
          points={points} visible={visible} hidden={hidden} route={route} hiddenLines={hiddenLines} isWhole={trimM === null}
        />
      ) : (
        <Body>{t(trimM === null ? 'route.none' : 'share.tooShort')}</Body>
      )}
    </Card>
  );
}

function Distances({ chosen, onChoose, disabled }: { chosen: number; onChoose: (metres: number) => void; disabled: boolean }) {
  const { t, i18n } = useTranslation();
  return (
    <>
      <Muted small>{t('share.each')}</Muted>
      <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={t('share.each')}>
        {TRIM_CHOICES.map((metres) => {
          const isChosen = metres === chosen;
          const value = formatMetres(metres, i18n.language);
          return (
            <Pressable
              key={metres}
              accessibilityRole="radio"
              accessibilityLabel={t('share.metres', { value })}
              accessibilityState={{ checked: isChosen, disabled }}
              disabled={disabled}
              onPress={() => onChoose(metres)}
              style={[styles.choice, isChosen && styles.chosen]}
            >
              <Label style={isChosen && styles.chosenText} numberOfLines={1} maxFontSizeMultiplier={1.3}>{value}</Label>
            </Pressable>
          );
        })}
      </View>
    </>
  );
}

type Props = { run: RunSummary; analysis: Analysis; onClose: () => void; onShared: () => void; bottomInset: number };

export function ShareScreen({ run, analysis, onClose, onShared, bottomInset }: Props) {
  const { t } = useTranslation();
  // Always on at first, whatever the runner chose the last time.
  const [trims, setTrims] = useState(true);
  const [metres, setMetres] = useState<number>(DEFAULT_TRIM_M);
  const [extra] = useState(() => loadExtra(run.id));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const trimM = trims ? metres : null;
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => { isOpen.current = false; };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  async function create() {
    setBusy(true);
    setFailed(false);
    try {
      await sharer.share(run, analysis, trimM);
      onShared();
    } catch {
      // Shown here, if this screen is still open. Otherwise the activity page shows it.
      if (isOpen.current) sharer.forgetFailure(run.id);
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('share.open')} back={onClose}>
        <View>
          <Body>{t('share.who')}</Body>
          <Pressable
            accessibilityRole="link"
            hitSlop={{ top: 4, bottom: 20, left: 16, right: 32 }}
            style={styles.link}
            onPress={() => void Linking.openURL(SHARE_PRIVACY).catch(() => {})}
          >
            <Body style={styles.linkText}>{t('share.privacy')}</Body>
          </Pressable>
        </View>
        <Preview points={analysis.points} trimM={trimM} extra={extra} />
        <Card>
          <Switch strong title={t('share.trim')} on={trims} onChange={setTrims} disabled={busy} />
          {trims ? (
            <>
              <Muted small>{t('share.trimText')}</Muted>
              <Distances chosen={metres} onChoose={setMetres} disabled={busy} />
            </>
          ) : (
            <Body style={styles.warning} accessibilityLiveRegion="polite">{t('share.untrimmed')}</Body>
          )}
        </Card>
        {failed && <Notice error texts={[t('share.failed')]} />}
        <Button title={t(busy ? 'share.creating' : 'share.create')} kind="primary" disabled={busy} onPress={() => void create()} />
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  choices: { flexDirection: 'row', gap: space[1] },
  choice: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.lineStrong,
  },
  chosen: { backgroundColor: colors.lime, borderColor: colors.lime },
  chosenText: { color: colors.onLime },
  warning: { fontSize: 13, lineHeight: 18, color: colors.danger },
  link: { alignSelf: 'flex-start' },
  linkText: { textDecorationLine: 'underline' },
});
