import { useRef, useState, type ComponentProps } from 'react';
import { Modal, Pressable, StyleSheet, View, type ViewInstance } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Activity } from '../core/activity';
import { gpxFileName, writeGpx } from '../core/gpx';
import { nameOf } from '../core/runName';
import type { RunSummary } from '../core/types';
import { store } from '../platform/recorder';
import { shareGpx } from '../platform/share';
import { sharer } from '../platform/sharing';
import { DeleteActivity } from './DeleteActivity';
import { EditActivity } from './EditActivity';
import { Icon } from './Icon';
import { Notice } from './Notice';
import { Body } from './Text';
import { colors, space } from './tokens';
import { Bar, BarButton } from './TopBar';

type ItemProps = { title: string; icon: ComponentProps<typeof Icon>['name']; disabled?: boolean; onPress: () => void };

const Item = ({ title, icon, disabled = false, onPress }: ItemProps) => (
  <Pressable
    accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.item, pressed && styles.pressed, disabled && styles.disabled]}
  >
    <Icon name={icon} color={colors.ink} />
    <Body style={styles.itemText}>{title}</Body>
  </Pressable>
);

export type ShareAs = 'image' | 'link';
type Opened = 'share' | 'menu' | 'edit' | 'delete';

type Props = {
  activity: Activity;
  /** Without an analysis there is nothing to share. */
  canShare: boolean;
  onEdited: (activity: Activity) => void;
  onShare: (as: ShareAs) => void;
  onDeleted: () => void;
};

/** Everything that the runner can do with an activity. The messages are below the bar. */
export function ActivityBar({ activity, canShare, onEdited, onShare, onDeleted }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { run } = activity;
  const buttons = useRef<ViewInstance>(null);
  /** Where a menu begins. */
  const [top, setTop] = useState(insets.top + space[4] + 49);
  const [open, setOpen] = useState<Opened | null>(null);
  const [failed, setFailed] = useState<'download' | 'delete' | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const close = () => setOpen(null);
  const isSharing = sharer.isSharing(run.id);

  function show(what: Opened): void {
    setFailed(null);
    setOpen(what);
  }

  function openMenu(which: 'share' | 'menu'): void {
    // The page can be scrolled.
    buttons.current?.measureInWindow((_x, y, _width, height) => setTop(y + height + space[2]));
    show(which);
  }

  async function download({ id, startedAt, utcOffsetMin }: RunSummary): Promise<void> {
    close();
    setIsDownloading(true);
    try {
      const data = store.loadRun(id);
      if (!data) throw new Error('run_not_found');
      await shareGpx(gpxFileName(startedAt, utcOffsetMin), writeGpx(data, nameOf(data.run)), t('activity.download'));
    } catch {
      setFailed('download');
    } finally {
      setIsDownloading(false);
    }
  }

  return (
    <>
      <Bar>
        <View ref={buttons} style={styles.buttons}>
          <BarButton label={t('edit.title')} icon="pencil" onPress={() => show('edit')} />
          <BarButton
            label={t(isSharing ? 'share.creating' : 'share.open')} icon="share" disabled={!canShare || isSharing}
            isOpen={open === 'share'} onPress={() => openMenu('share')}
          />
          <BarButton label={t('activity.more')} icon="menu" isOpen={open === 'menu'} onPress={() => openMenu('menu')} />
        </View>
      </Bar>
      {failed !== null && <Notice error texts={[t(failed === 'download' ? 'activity.shareFailed' : 'deleteActivity.failed')]} />}
      <Modal visible={open === 'share' || open === 'menu'} transparent statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('activity.closeMenu')} style={StyleSheet.absoluteFill} onPress={close} />
        <View style={[styles.menu, { top }]}>
          {open === 'share' ? (
            <>
              <Item title={t('share.image')} icon="image" onPress={() => onShare('image')} />
              <View style={styles.line} />
              <Item title={t('share.link')} icon="link" onPress={() => onShare('link')} />
            </>
          ) : (
            <>
              <Item title={t('activity.download')} icon="download" disabled={run.pointCount === 0 || isDownloading} onPress={() => void download(run)} />
              <View style={styles.line} />
              <Item title={t('deleteActivity.open')} icon="trash" onPress={() => show('delete')} />
            </>
          )}
        </View>
      </Modal>
      {open === 'edit' && <EditActivity activity={activity} onEdited={onEdited} onClose={close} />}
      {open === 'delete' && (
        <DeleteActivity
          id={run.id} onClose={close} onDeleted={onDeleted}
          onFailed={() => {
            close();
            setFailed('delete');
          }}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  buttons: { flexDirection: 'row', marginLeft: 'auto' },
  menu: { position: 'absolute', right: space[4], maxWidth: '80%', backgroundColor: colors.surfaceRaised, borderWidth: 2, borderColor: colors.lineStrong },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  itemText: { flexShrink: 1, fontWeight: '800', fontSize: 14, lineHeight: 20 },
  line: { height: 1, backgroundColor: colors.lineStrong },
  pressed: { backgroundColor: colors.lineStrong },
  disabled: { opacity: 0.4 },
});
