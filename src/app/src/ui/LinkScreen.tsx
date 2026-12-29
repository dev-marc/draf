import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, BackHandler, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { Analysis } from '../core/analysis/analyze';
import { projectRoute, type Route, type RoutePoint } from '../core/analysis/route';
import type { ActiveShare } from '../core/ports';
import { hasLine, type TrimmedRoute } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { sharer } from '../platform/sharing';
import { Notice } from './Notice';
import { Card, Muted } from './Page';
import { PrivacyLink } from './PrivacyLink';
import { MapFailed, RouteFrame, useMapProgress } from './RouteFrame';
import { ROUTE_SIZE, RouteLegend, RouteLine } from './RouteLine';
import { ShareCard } from './ShareCard';
import { sendLink } from './ShareLink';
import { SharePage } from './SharePage';
import { SharePanel } from './SharePanel';
import { Body, Label } from './Text';
import { useShareOptions, whyNoRoute } from './useShareOptions';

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

type PreviewProps = {
  points: Analysis['points']; trimM: number | null; parts: TrimmedRoute; showsMap: boolean; problem: ReturnType<typeof whyNoRoute>;
};

function Preview({ points, trimM, parts, showsMap, problem }: PreviewProps) {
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
        <Body>{t(problem ?? 'route.none')}</Body>
      )}
    </Card>
  );
}

type Props = {
  run: RunSummary; analysis: Analysis;
  /** The link of the run, if it has one. */
  share: ActiveShare | null;
  onClose: () => void;
  bottomInset: number;
};

/** One button makes the link and opens Android's share menu with it. */
export function LinkScreen({ run, analysis, share, onClose, bottomInset }: Props) {
  const { t } = useTranslation();
  const options = useShareOptions(run, analysis);
  const { choices, trimM, parts } = options;
  const [making, setMaking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Two taps can come before the button is off. */
  const isBusy = useRef(false);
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
    if (isBusy.current) return;
    isBusy.current = true;
    setMaking(true);
    setFailed(false);
    try {
      await sharer.share(run, analysis, trimM, choices);
      const made = store.activeShare(run.id, Date.now());
      // Not over another page or another app. The link is then on the page of the activity.
      if (made && isOpen.current && AppState.currentState === 'active') sendLink(made);
    } catch {
      // Shown here, if this screen is still open. Otherwise the activity page shows it.
      if (isOpen.current) sharer.forgetFailure(run.id);
      setFailed(true);
    } finally {
      isBusy.current = false;
      setMaking(false);
    }
  }

  const online = making ? null : share;
  return (
    <SharePage
      title={t('share.linkTitle')} disabled={making || removing} bottomInset={bottomInset}
      onShare={() => (online ? sendLink(online) : void create())}
    >
      {online ? (
        <ShareCard key={online.id} runId={run.id} share={online} canSend={false} onBusy={setRemoving} />
      ) : (
        <>
          {making ? (
            <Notice texts={[t('share.creating')]} />
          ) : (
            <View>
              <Muted small>{t('share.who')}</Muted>
              <PrivacyLink />
            </View>
          )}
          {failed && <Notice error texts={[t('share.failed')]} />}
          <Preview points={analysis.points} trimM={trimM} parts={parts} showsMap={choices.map} problem={whyNoRoute(options)} />
          <SharePanel {...options.panel} text={t('share.whatLink')} disabled={making} />
        </>
      )}
    </SharePage>
  );
}
