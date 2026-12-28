import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Analysis } from '../core/analysis/analyze';
import { projectRoute, type Route, type RoutePoint } from '../core/analysis/route';
import { DEFAULT_TRIM_M, hasLine, trimRoute, type TrimExtra, type TrimmedRoute } from '../core/sharing/trim';
import { choicesFor, type SharePart } from '../core/sharing/choices';
import type { ActiveShare } from '../core/ports';
import type { RunSummary } from '../core/types';
import { sharer } from '../platform/sharing';
import { Button } from './Button';
import { ImageScreen } from './ImageScreen';
import { Notice } from './Notice';
import { Card, Muted, Page } from './Page';
import { PrivacyLink } from './PrivacyLink';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { keepChoice, loadChoices } from './shareChoices';
import { formatExpiry, LinkButtons } from './ShareLink';
import { SharePanel } from './SharePanel';
import { Body, Label } from './Text';
import { space } from './tokens';

function loadExtra(runId: string): TrimExtra {
  try {
    return sharer.extraFor(runId);
  } catch {
    // Storage is full. Sharing then fails too; until that, show the most that can be cut.
    return { start: 1, finish: 1 };
  }
}

type DrawingProps = {
  points: RoutePoint[]; visible: RoutePoint[]; hidden: RoutePoint[][]; route: Route; hiddenLines: string[]; isWhole: boolean; showsMap: boolean;
};

function Drawing({ points, visible, hidden, route, hiddenLines, isWhole, showsMap }: DrawingProps) {
  const { t } = useTranslation();
  const map = useMapProgress(showsMap);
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
      {map.status === 'loading' && <Muted small>{t('route.loading')}</Muted>}
      {!showsMap && <Muted small>{t('share.shape')}</Muted>}
    </>
  );
}

type PreviewProps = { points: Analysis['points']; trimM: number | null; parts: TrimmedRoute; showsMap: boolean };

function Preview({ points, trimM, parts, showsMap }: PreviewProps) {
  const { t } = useTranslation();
  const { visible, hidden, route, hiddenLines } = useMemo(() => {
    const { start, visible, finish } = parts;
    const hidden = [start, finish];
    const project = (part: RoutePoint[]) => projectRoute(part, ROUTE_SIZE, 40, points);
    return {
      visible, hidden,
      route: hasLine(visible) ? project(visible) : null,
      hiddenLines: hidden.flatMap((part) => project(part)?.lines ?? []),
    };
  }, [points, parts]);
  return (
    <Card>
      <Label accessibilityRole="header">{t('route.title')}</Label>
      {route ? (
        <Drawing
          points={points} visible={visible} hidden={hidden} route={route} hiddenLines={hiddenLines} isWhole={trimM === null}
          showsMap={showsMap}
        />
      ) : (
        <Body>{t(trimM === null ? 'route.none' : 'share.tooShort')}</Body>
      )}
    </Card>
  );
}

type Props = {
  run: RunSummary; analysis: Analysis;
  /** The link of the run, if it has one. */
  share: ActiveShare | null; onClose: () => void; onShared: () => void; bottomInset: number;
};

export function ShareScreen({ run, analysis, share, onClose, onShared, bottomInset }: Props) {
  const { t, i18n } = useTranslation();
  // Always on at first, whatever the runner chose the last time.
  const [trims, setTrims] = useState(true);
  const [metres, setMetres] = useState<number>(DEFAULT_TRIM_M);
  const [extra] = useState(() => loadExtra(run.id));
  const hasElevation = analysis.elevationGainM !== null;
  const hasDescription = run.description !== null;
  // Only a choice that the runner changes here is kept, so those for elevation and the description stay for other runs.
  const [choices, setChoices] = useState(() => choicesFor(loadChoices(), { hasElevation, hasDescription }));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showsImage, setShowsImage] = useState(false);
  const closeImage = useCallback(() => setShowsImage(false), []);
  const trimM = trims ? metres : null;
  const parts = useMemo(() => trimRoute(analysis.points, trimM, extra), [analysis, trimM, extra]);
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

  function choose(part: SharePart, on: boolean): void {
    setChoices((now) => ({ ...now, [part]: on }));
    keepChoice(part, on);
  }

  async function create() {
    setBusy(true);
    setFailed(false);
    try {
      await sharer.share(run, analysis, trimM, choices);
      onShared();
    } catch {
      // Shown here, if this screen is still open. Otherwise the activity page shows it.
      if (isOpen.current) sharer.forgetFailure(run.id);
      setFailed(true);
      setBusy(false);
    }
  }

  // The choices above the buttons stay as they were.
  if (showsImage) {
    return (
      <ImageScreen
        run={run} analysis={analysis} choices={choices} visible={parts.visible} onBack={closeImage} bottomInset={bottomInset}
      />
    );
  }
  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('share.open')}>
        <Preview points={analysis.points} trimM={trimM} parts={parts} showsMap={choices.map} />
        <SharePanel
          type={run.type}
          choices={choices} onChange={choose} trims={trims} onTrims={setTrims} metres={metres} onMetres={setMetres}
          hasRoute={hasLine(parts.visible)} hasElevation={hasElevation} hasDescription={hasDescription} disabled={busy}
        />
        <View style={styles.section}>
          <Label accessibilityRole="header">{t('share.asImage')}</Label>
          <Muted>{t('share.imageText')}</Muted>
          <Button title={t('share.createImage')} kind="primary" large disabled={busy} onPress={() => setShowsImage(true)} />
        </View>
        <View style={styles.section}>
          <Label accessibilityRole="header">{t('share.asLink')}</Label>
          {share && !busy ? (
            <>
              <Muted>{t('share.linkOnline', { date: formatExpiry(share, i18n.language) })}</Muted>
              <LinkButtons plain share={share} />
            </>
          ) : (
            <>
              <View>
                <Muted>{t('share.who')}</Muted>
                <PrivacyLink />
              </View>
              {failed && <Notice error texts={[t('share.failed')]} />}
              <Button title={t(busy ? 'share.creating' : 'share.create')} disabled={busy} onPress={() => void create()} />
            </>
          )}
        </View>
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[6] },
  section: { gap: space[3] },
});
