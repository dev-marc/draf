import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Image, PixelRatio, StyleSheet, View } from 'react-native';
import type Svg from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import type { Analysis } from '../core/analysis/analyze';
import type { RoutePoint } from '../core/analysis/route';
import { DESCRIPTION_SIZE, edgesOf, layoutImage, MAX_LINES, placeTags } from '../core/imageLayout';
import { MIDDLE, placeCropped, type Crop } from '../core/images';
import type { ImageStyle } from '../core/imageStyle';
import { backgroundSize, IMAGE, placeRoute, wrapText, type Box } from '../core/shareImage';
import type { ShareChoices } from '../core/sharing/choices';
import { hasLine } from '../core/sharing/trim';
import type { RunSummary } from '../core/types';
import { onAppVisible } from '../platform/appState';
import { imageUri as photoUri } from '../platform/images';
import { deleteFile, loadBackground, saveImage, shareImage } from '../platform/shareImage';
import { ActionPage } from './ActionPage';
import { Button } from './Button';
import { useGearName } from './gear';
import { useLabelName } from './labels';
import { Notice } from './Notice';
import { Muted } from './Page';
import { PhotoCrop, PhotoPicker } from './PhotoCrop';
import { ShareImage } from './ShareImage';
import { SharePanel } from './SharePanel';
import { StylePicker } from './StylePicker';
import { Body } from './Text';
import { colors, space } from './tokens';
import { useShareOptions, whyNoRoute } from './useShareOptions';

/** Drawing takes a second at most. After this, something went wrong that Android does not report. */
const DRAW_TIMEOUT_MS = 10_000;
/** After a change, so that several in a row make one image and ask for one map. */
const SETTLE_MS = 400;

/** Between the route and the edges of its space. Leaves room for the marks, and for the credit below them. */
const PADDING: Record<ImageStyle, number> = { map: 90, poster: 60, raceNumber: 62, echo: 90, photo: 90 };

let planCount = 0;

/** An image of the runner. The size is null until it is known. */
type Chosen = { name: string; size: Box | null };

type Names = { gear: string | null; labels: string[] };

/** What the image must look like. */
function planImage(
  run: RunSummary, names: Names, style: ImageStyle, choices: ShareChoices, visible: RoutePoint[], density: number, photo: Chosen | null,
) {
  const { left, right } = edgesOf(style);
  const lines = wrapText(choices.description ? run.description ?? '' : '', DESCRIPTION_SIZE, right - left, MAX_LINES);
  const tags = placeTags(choices.gear ? names.gear : null, choices.labels ? names.labels : [], right - left);
  const layout = layoutImage({ style, choices, hasRoute: photo !== null || hasLine(visible), hasPoints: run.pointCount > 0, lineCount: lines.length, tagRows: tags.rows });
  const box = layout.route ?? { width: 0, height: 0 };
  const route = layout.route && placeRoute(visible, density, box, PADDING[style]);
  const size = backgroundSize(density, box);
  return {
    style, choices, tags, lines, layout, route, size, photo,
    /** The same for every image with the same part of the map. Null without a map: then nothing contacts OpenStreetMap. */
    mapKey: route && choices.map ? JSON.stringify([route.center, route.zoom, size.units]) : null,
  };
}
type Base = ReturnType<typeof planImage>;
/** A new one for every change, so that an image always belongs to one set of choices. Dragging the image only changes the crop. */
type Plan = Base & { id: number; base: Base; crop: Crop };

type Props = { run: RunSummary; analysis: Analysis; images: string[]; onClose: () => void; bottomInset: number };

/** Makes the image on the phone, and again after every change. Only the image of the choices on the screen can be shared. */
export function ImageScreen({ run, analysis, images, onClose, bottomInset }: Props) {
  const { t } = useTranslation();
  const density = PixelRatio.get();
  const labelName = useLabelName();
  const gearName = useGearName();
  const options = useShareOptions(run, analysis, images.length > 0);
  const { style, choices, parts: { visible } } = options;
  const [chosenPhoto, setChosenPhoto] = useState(images[0]);
  /** Of each image that was dragged, as long as this page is open. */
  const [crops, setCrops] = useState<Record<string, Crop>>({});
  const [photoSize, setPhotoSize] = useState<{ name: string; size: Box | null } | null>(null);
  const photoName = style === 'photo' ? chosenPhoto : undefined;
  const crop = (photoName !== undefined && crops[photoName]) || MIDDLE;
  const isMeasured = photoSize?.name === photoName;
  const measured = isMeasured ? photoSize?.size ?? null : null;
  const base = useMemo(() => {
    const names = { gear: run.gear && gearName(run.gear), labels: run.labels.map(labelName) };
    return planImage(run, names, style, choices, visible, density, photoName === undefined ? null : { name: photoName, size: measured });
  }, [run, style, choices, visible, density, photoName, measured]);
  const plan = useMemo((): Plan => ({ ...base, id: ++planCount, base, crop }), [base, crop]);
  /** The plan that is being made. Follows a moment after the last change. */
  const [work, setWork] = useState(plan);
  const [map, setMap] = useState<{ key: string; uri: string } | null>(null);
  const [image, setImage] = useState<{ plan: Plan; uri: string } | null>(null);
  /** The map or the plan that failed. */
  const [failure, setFailure] = useState<{ mapKey: string } | { plan: Plan } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [shareFailed, setShareFailed] = useState(false);
  const drawing = useRef<Svg>(null);
  const [isVisible, setIsVisible] = useState(true);
  /** Android can hold up the map and the drawing while Draf is not visible, so a failure then says nothing. */
  const wasLeft = useRef(false);

  const isReady = image?.plan === plan;
  const mapHasFailed = failure !== null && 'mapKey' in failure && failure.mapKey === plan.mapKey;
  const photoHasFailed = photoName !== undefined && isMeasured && measured === null;
  const hasFailed = !isReady && (mapHasFailed || photoHasFailed || (failure !== null && 'plan' in failure && failure.plan === plan));
  const isMaking = !isReady && !hasFailed;
  const needsMap = work.mapKey !== null && map?.key !== work.mapKey && !(failure !== null && 'mapKey' in failure);
  const isDrawing = isMaking && work === plan && (plan.photo === null || plan.photo.size !== null) && (work.mapKey === null || map?.key === work.mapKey);

  /** The last plan, or null after leaving. What arrives for another one is too late. */
  const latest = useRef<Plan | null>(null);
  useEffect(() => {
    latest.current = plan;
    wasLeft.current = false;
    setShareFailed(false);
    return () => { latest.current = null; };
  }, [plan]);

  useEffect(() => {
    if (work === plan) return;
    const timer = setTimeout(() => {
      setWork(plan);
      setFailure((now) => (now && 'mapKey' in now && now.mapKey === plan.mapKey ? now : null));
    }, SETTLE_MS);
    return () => clearTimeout(timer);
  }, [plan, work]);

  useEffect(() => onAppVisible((nowVisible) => {
    if (!nowVisible && isMaking) wasLeft.current = true;
    setIsVisible(nowVisible);
  }), [isMaking]);

  useEffect(() => {
    if (!hasFailed || !isVisible || !wasLeft.current) return;
    // Once. If it fails again, the runner hears it.
    retry();
  }, [hasFailed, isVisible]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [onClose]);

  useEffect(() => {
    const { mapKey, route, size } = work;
    if (!needsMap || mapKey === null || !route) return;
    let isOver = false;
    loadBackground(route, size.units).then(
      (uri) => {
        if (isOver) return deleteFile(uri);
        setMap({ key: mapKey, uri });
      },
      () => {
        if (!isOver) setFailure({ mapKey });
      },
    );
    return () => {
      isOver = true;
    };
    // Not again after a change that has the same map.
  }, [needsMap, work.mapKey, attempt]);

  useEffect(() => {
    if (photoName === undefined) return;
    let isOver = false;
    const keepSize = (size: Box | null) => {
      if (!isOver) setPhotoSize({ name: photoName, size });
    };
    Image.getSize(photoUri(photoName), (width, height) => keepSize(width > 0 && height > 0 ? { width, height } : null), () => keepSize(null));
    return () => {
      isOver = true;
    };
  }, [photoName, attempt]);

  /** Kept for the next image, until there is another map or the runner leaves. */
  const mapUri = map?.uri;
  useEffect(() => {
    if (mapUri !== undefined) return () => deleteFile(mapUri);
  }, [mapUri]);

  /** Another app may still be reading an image that was shared, so those are cleaned up later. */
  const shared = useRef(new Set<string>());
  const imageUri = image?.uri;
  useEffect(() => {
    if (imageUri === undefined) return;
    return () => {
      if (!shared.current.has(imageUri)) deleteFile(imageUri);
    };
  }, [imageUri]);

  useEffect(() => {
    // Android draws nothing while Draf is not visible.
    if (!isDrawing || !isVisible) return;
    const timer = setTimeout(() => setFailure({ plan }), DRAW_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [isDrawing, isVisible, plan]);

  async function share(uri: string): Promise<void> {
    setShareFailed(false);
    shared.current.add(uri);
    // Nothing waits for this: Android does not always say that the menu was closed.
    await shareImage(uri, t('image.dialog')).catch(() => setShareFailed(true));
  }

  /** The background can report more than once that it is there. */
  const kept = useRef<Plan | null>(null);

  function draw(): void {
    // The drawing gets its background in the frame after it was loaded.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (latest.current !== plan) return;
      drawing.current?.toDataURL((base64) => void keep(base64), { width: IMAGE.width, height: IMAGE.height });
    }));
  }

  async function keep(base64: string): Promise<void> {
    if (latest.current !== plan || kept.current === plan) return;
    kept.current = plan;
    try {
      const uri = await saveImage(base64);
      if (latest.current !== plan) return deleteFile(uri);
      setImage({ plan, uri });
    } catch {
      if (latest.current === plan) setFailure({ plan });
    }
  }

  function retry(): void {
    wasLeft.current = false;
    kept.current = null;
    setMap(null);
    setPhotoSize(null);
    setFailure(null);
    setAttempt((n) => n + 1);
  }

  const problem = whyNoRoute(options);
  /** The preview still shows this image of the runner, apart from its crop. */
  const canDrag = plan.photo?.size && plan.layout.route && image?.plan.base === base;
  /** While only the crop changes, the image below the finger already shows it. */
  const isOld = !isReady && !canDrag;
  return (
    <ActionPage
      title={t('image.title')} action={t('share.send')} icon="share" disabled={!isReady} onAction={() => { if (isReady) void share(image.uri); }} bottomInset={bottomInset}
      // Not in the part that scrolls: Android may not draw what is out of sight there, and the image would then never be ready.
      behind={isDrawing && (
        <View
          key={plan.id} style={styles.drawing} pointerEvents="none" importantForAccessibility="no-hide-descendants"
          onLayout={plan.mapKey === null && plan.photo === null ? draw : undefined}
        >
          <ShareImage
            ref={drawing} run={run} analysis={analysis} style={plan.style} choices={plan.choices} layout={plan.layout} tags={plan.tags} lines={plan.lines}
            route={plan.route}
            // The library does not report a file that it still has in memory. With another address, it reads the file again.
            background={map && plan.mapKey !== null ? { uri: `${map.uri}?${plan.id}`, pixels: plan.size.pixels, onLoad: draw } : null}
            photo={plan.photo?.size && plan.layout.route
              ? { uri: `${photoUri(plan.photo.name)}?${plan.id}`, at: placeCropped(plan.photo.size, plan.layout.route, plan.crop), onLoad: draw } : null}
          />
        </View>
      )}
    >
      {hasFailed ? (
        <>
          <Notice error texts={[t(mapHasFailed ? 'image.mapFailed' : 'image.failed')]} />
          <Button title={t('image.retry')} onPress={retry} />
        </>
      ) : (
        <View style={styles.frame}>
          {image && (
            <Image
              source={{ uri: image.uri }} fadeDuration={0} style={[StyleSheet.absoluteFill, isOld && styles.old]}
              accessible={isReady} accessibilityRole="image" accessibilityLabel={t('image.alt')}
              importantForAccessibility={isReady ? 'yes' : 'no-hide-descendants'}
            />
          )}
          {canDrag && plan.photo?.size && plan.layout.route && (
            <PhotoCrop
              key={plan.photo.name} uri={photoUri(plan.photo.name)} size={plan.photo.size} frame={plan.layout.route} route={plan.route} crop={crop}
              onCrop={(next) => setCrops((now) => ({ ...now, [plan.photo!.name]: next }))}
            />
          )}
          {isOld && (
            <View style={styles.making} accessibilityLiveRegion="polite">
              <Body style={styles.makingText}>{t('image.making')}</Body>
            </View>
          )}
        </View>
      )}
      <StylePicker style={style} options={options.styles} onChoose={options.onStyle} />
      {photoName !== undefined && <PhotoPicker images={images} chosen={photoName} onChoose={setChosenPhoto} />}
      {shareFailed && <Notice error texts={[t('image.shareFailed')]} />}
      {problem && <Muted small>{t(problem)}</Muted>}
      <SharePanel {...options.panel} />
    </ActionPage>
  );
}

const WIDTH = 281;
const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center', width: WIDTH, maxWidth: '100%', aspectRatio: IMAGE.width / IMAGE.height,
    alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface,
  },
  drawing: { position: 'absolute', top: 0, left: 0, width: WIDTH, aspectRatio: IMAGE.width / IMAGE.height, opacity: 0 },
  old: { opacity: 0.35 },
  making: { margin: space[4], paddingHorizontal: space[4], paddingVertical: space[3], backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.lineStrong },
  makingText: { fontWeight: '800', fontSize: 13, lineHeight: 18 },
});
