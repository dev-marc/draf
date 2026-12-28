import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, PixelRatio, ScrollView, StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { Analysis } from '../core/analysis/analyze';
import type { RoutePoint } from '../core/analysis/route';
import { backgroundSize, BORDER, DESCRIPTION_SIZE, IMAGE, IMAGE_SPACE, layoutImage, MAX_LINES, placeRoute, wrapText } from '../core/shareImage';
import type { ShareChoices } from '../core/sharing/choices';
import { hasLine } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { onAppVisible } from '../platform/appState';
import { deleteFile, loadBackground, saveImage, shareImage } from '../platform/shareImage';
import { Button } from './Button';
import { Notice } from './Notice';
import { Page } from './Page';
import { ShareImage } from './ShareImage';
import { colors, space } from './tokens';

/** Drawing takes a second at most. After this, something went wrong that Android does not report. */
const DRAW_TIMEOUT_MS = 10_000;

type State =
  | { name: 'loading' }
  /** The drawing is on the screen, but not visible. The background is null without a map. */
  | { name: 'drawing'; background: string | null }
  | { name: 'ready'; uri: string }
  | { name: 'failed'; isMap: boolean };

/** `visible` is the part of the route that is shared. It has no line when the route is too short to hide its ends. */
type Props = {
  run: RunSummary; analysis: Analysis; choices: ShareChoices; visible: RoutePoint[]; onBack: () => void; bottomInset: number;
};

/** Makes the image on the phone. The runner looks at it first, and then opens Android's share menu. */
export function ImageScreen({ run, analysis, choices, visible, onBack, bottomInset }: Props) {
  const { t } = useTranslation();
  const density = PixelRatio.get();
  const { layout, lines, route, size } = useMemo(() => {
    const text = choices.description ? run.description ?? '' : '';
    const lines = wrapText(text, DESCRIPTION_SIZE, IMAGE_SPACE, MAX_LINES);
    const layout = layoutImage(choices, hasLine(visible), lines.length);
    const box = { width: IMAGE.width, height: (layout.map?.height ?? 0) - BORDER };
    return { layout, lines, route: layout.map && placeRoute(visible, density, box), size: backgroundSize(density, box) };
  }, [choices, visible, density, run.description]);
  const [state, setState] = useState<State>({ name: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [shareFailed, setShareFailed] = useState(false);
  const drawing = useRef<Svg>(null);
  const [isVisible, setIsVisible] = useState(true);
  /** Android can hold up the map and the drawing while Draf is not visible, so a failure then says nothing. */
  const wasLeft = useRef(false);
  const isMaking = state.name === 'loading' || state.name === 'drawing';

  useEffect(() => onAppVisible((nowVisible) => {
    if (!nowVisible && isMaking) wasLeft.current = true;
    setIsVisible(nowVisible);
  }), [isMaking]);

  useEffect(() => {
    if (state.name !== 'failed' || !isVisible || !wasLeft.current) return;
    // Once. If it fails again, the runner hears it.
    wasLeft.current = false;
    start();
  }, [state.name, isVisible]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => subscription.remove();
  }, [onBack]);

  useEffect(() => {
    let isOver = false;
    // Without a map, nothing contacts OpenStreetMap.
    if (!route || !choices.map) {
      setState({ name: 'drawing', background: null });
      return;
    }
    loadBackground(route, size.units).then(
      (uri) => {
        if (isOver) return deleteFile(uri);
        setState({ name: 'drawing', background: uri });
      },
      () => {
        if (!isOver) setState({ name: 'failed', isMap: true });
      },
    );
    return () => {
      isOver = true;
    };
  }, [route, size, choices.map, attempt]);

  /** The map is only needed for as long as the drawing is there. */
  const background = state.name === 'drawing' ? state.background : null;
  useEffect(() => {
    if (background !== null) return () => deleteFile(background);
  }, [background]);

  const isDrawing = state.name === 'drawing';
  useEffect(() => {
    // Android draws nothing while Draf is not visible.
    if (!isDrawing || !isVisible) return;
    const timer = setTimeout(() => setState({ name: 'failed', isMap: false }), DRAW_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isDrawing, isVisible]);

  async function share(uri: string): Promise<void> {
    setShareFailed(false);
    // Nothing waits for this: Android does not always say that the menu was closed.
    await shareImage(uri, t('image.dialog')).catch(() => setShareFailed(true));
  }

  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => { isOpen.current = false; };
  }, []);

  /** The background can report more than once that it is there. */
  const isKept = useRef(false);

  function draw(): void {
    // The drawing gets its background in the frame after it was loaded.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      drawing.current?.toDataURL((base64) => void keep(base64), { width: IMAGE.width, height: IMAGE.height });
    }));
  }

  async function keep(base64: string): Promise<void> {
    if (!drawing.current || isKept.current) return;
    isKept.current = true;
    try {
      const uri = await saveImage(base64);
      if (!isOpen.current) return;
      setState({ name: 'ready', uri });
    } catch {
      setState({ name: 'failed', isMap: false });
    }
  }

  function retry(): void {
    wasLeft.current = false;
    start();
  }

  function start(): void {
    isKept.current = false;
    setState({ name: 'loading' });
    setAttempt((n) => n + 1);
  }

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: space[8] + bottomInset }]}>
      <Page title={t('image.title')}>
        {state.name === 'failed' ? (
          <>
            <Notice error texts={[t(state.isMap ? 'image.mapFailed' : 'image.failed')]} />
            <Button title={t('image.retry')} kind="primary" onPress={retry} />
            <Button title={t('image.back')} onPress={onBack} />
          </>
        ) : (
          <>
            <View style={styles.frame}>
              {state.name === 'ready' && (
                <Image source={{ uri: state.uri }} style={StyleSheet.absoluteFill} accessible accessibilityRole="image" accessibilityLabel={t('image.alt')} />
              )}
              {isDrawing && (
                <View
                  style={[StyleSheet.absoluteFill, styles.invisible]} importantForAccessibility="no-hide-descendants"
                  onLayout={state.background === null ? draw : undefined}
                >
                  <ShareImage
                    ref={drawing} run={run} analysis={analysis} choices={choices} layout={layout} lines={lines} route={route}
                    background={state.background === null ? null : { uri: state.background, pixels: size.pixels, onLoad: draw }}
                  />
                </View>
              )}
            </View>
            {shareFailed && <Notice error texts={[t('image.shareFailed')]} />}
            {state.name === 'ready' ? (
              <>
                <Button title={t('image.share')} icon="share" kind="primary" large onPress={() => void share(state.uri)} />
                <Button title={t('image.back')} onPress={onBack} />
              </>
            ) : (
              <Button title={t('image.making')} large disabled />
            )}
          </>
        )}
      </Page>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: space[4], gap: space[6] },
  frame: {
    alignSelf: 'center', width: 281, maxWidth: '100%', aspectRatio: IMAGE.width / IMAGE.height,
    borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
  },
  invisible: { opacity: 0 },
});
