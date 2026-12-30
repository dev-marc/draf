import type * as ReactNative from 'react-native';
import { createSqlRunStore } from '../../src/data/sqlRunStore';
import en from '../../src/locales/en.json';
import { FakeCloud } from '../support/cloud';
import { fetchFrom } from '../support/cloudFetch';
import { fixAt, newRun } from '../support/fixtures';
import { closeApp, launch, T0 } from '../support/launch';
import type { Phone } from '../support/native';

jest.mock('expo-location/next', () => require('../support/native').expoLocationNext);
jest.mock('expo-sqlite', () => require('../support/native').expoSqlite);
jest.mock('expo-file-system', () => require('../support/native').expoFileSystem);
jest.mock('expo-image-picker', () => require('../support/native').expoImagePicker);
jest.mock('expo-image-manipulator', () => require('../support/native').expoImageManipulator);
jest.mock('expo-sharing', () => require('../support/native').expoSharing);
jest.mock('react-native-zip-archive', () => require('../support/native').zipArchive);
jest.mock('expo-secure-store', () => require('../support/native').expoSecureStore);
jest.mock('expo-clipboard', () => require('../support/native').expoClipboard);
jest.mock('expo-crypto', () => require('../support/native').expoCrypto);
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('react-native/Libraries/Components/ToastAndroid/ToastAndroid', () => ({
  __esModule: true, default: { SHORT: 0, show: jest.fn() },
}));
jest.mock('@maplibre/maplibre-react-native', () => require('../support/native').mapLibre());
jest.mock('react-native-svg/lib/commonjs/fabric/NativeSvgViewModule', () => ({ __esModule: true, default: { toDataURL: jest.fn() } }));

const text = en.images;
const one = (n: number, count: number) => text.one.replace('{{n}}', `${n}`).replace('{{count}}', `${count}`);
const remove = (n: number) => text.remove.replace('{{n}}', `${n}`);

let server: FakeCloud;
beforeEach(() => {
  jest.useFakeTimers({ now: T0 });
  server = new FakeCloud();
});
afterEach(async () => {
  await closeApp();
  jest.restoreAllMocks();
  jest.useRealTimers();
});

/** run-1 is the newest: three kilometres. run-2 has no GPS points. */
function newPhone(metres = 3000): Phone {
  const phone: Phone = jest.requireActual('../support/native').newPhone();
  const store = createSqlRunStore(phone.db);
  const at = T0 - 3_600_000;
  store.createRun(newRun({ id: 'run-1', startedAt: at }));
  for (let i = 0; i * 3 <= metres; i++) store.appendFix('run-1', 0, { ...fixAt(0, i * 3), t: at + i * 1000 });
  store.finish('run-1', at + metres * 400, { elapsedMs: metres * 400, distanceM: metres, pointCount: metres / 3 + 1 });
  store.createRun(newRun({ id: 'run-2', startedAt: at - 3_600_000 }));
  store.finish('run-2', at - 3_000_000, { elapsedMs: 60_000, distanceM: 0, pointCount: 0 });
  return phone;
}
const FOLDER = 'file:///data/user/0/run.draf.app/files/images';
/** Images that were added before. Their names are also what is in them. */
function withImages(phone: Phone, names: string[], id = 'run-1'): Phone {
  createSqlRunStore(phone.db).saveImages(id, names);
  names.forEach((name) => phone.files.set(`${FOLDER}/${name}`, { content: `\xff\xd8${name}\xff\xd9`, lastModified: 0 }));
  return phone;
}

type Node = { type?: unknown; props: Record<string, unknown>; children: unknown[] };

async function start(phone: Phone, size: [number, number] | null = [1200, 1600]) {
  const app = await launch(phone, { fetch: fetchFrom(server) });
  const RN: typeof ReactNative = require('react-native');
  /** 'pending' never answers. */
  const sizes: { of: [number, number] | 'pending' | null } = { of: size };
  jest.spyOn(RN.Image, 'getSize').mockImplementation(((_: string, done: (w: number, h: number) => void, fail: () => void) => {
    if (sizes.of === 'pending') return;
    if (sizes.of) done(...sizes.of);
    else fail();
  }) as never);
  const screen = () => app.screen;
  const nodes = (): Node[] => {
    const all: Node[] = [];
    const collect = (node: Node) => {
      all.push(node);
      node.children.forEach((child) => typeof child === 'object' && child && collect(child as Node));
    };
    let root = screen().root as unknown as Node & { parent: Node | null };
    while (root.parent) root = root.parent as typeof root;
    collect(root);
    return all;
  };
  const kept = () => app.native.keptImages();
  return Object.assign(app, {
    phone, sizes, nodes, kept, RN,
    has: (name: string) => screen().queryByRole('button', { name, includeHiddenElements: true }) !== null,
    sees: (words: string) => screen().queryByText(words, { includeHiddenElements: true }) !== null,
    pictures: () => screen().queryAllByRole('image').map(({ props }) => String(props.accessibilityLabel)).filter((label) => label.startsWith('Image ')),
    edit: () => app.tap(en.edit.title),
    pick: async (...photos: string[]) => {
      phone.photos = photos;
      await app.tap(text.add);
    },
    stored: (id = 'run-1') => createSqlRunStore(phone.db).imagesOf(id).map((name) => phone.files.get(`${FOLDER}/${name}`)?.content.slice(2, -2)),
    leftovers: () => [...phone.files.keys()].filter((uri) => /ImagePicker|ImageManipulator/.test(uri)),
    /** Gives the slides their width. */
    layout: async (width = 300) => {
      const view = nodes().find(({ type, props }) => type === 'View' && typeof props.onLayout === 'function'
        && (RN.StyleSheet.flatten(props.style as object) as { aspectRatio?: number })?.aspectRatio === 300 / 236)!;
      await app.report(() => (view.props.onLayout as (event: object) => void)({ nativeEvent: { layout: { width } } }));
    },
  });
}

describe('in the edit window', () => {
  it('adds small copies from the photo picker, in the chosen order, and only after saving', async () => {
    const app = await start(newPhone());
    await app.openActivity();
    await app.edit();
    expect([app.sees('0 / 5'), app.sees(text.notInCloud)]).toEqual([true, false]);
    await app.pick('beach', 'forest');
    expect(app.phone.picks).toEqual([expect.objectContaining({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 5, orderedSelection: true, exif: false })]);
    expect(app.phone.shrinks[0]).toEqual({ load: { maxWidth: 1600, maxHeight: 1600 }, save: { compress: 0.8, format: 'jpeg' } });
    expect([app.pictures(), app.sees('2 / 5'), app.stored()]).toEqual([[one(1, 2), one(2, 2)], true, []]);
    // The copies of the packages still have the place and time of the photo.
    expect(app.leftovers()).toEqual([]);
    await app.tap(en.edit.save);
    expect([app.stored(), app.kept()]).toEqual([['beach', 'forest'], ['beach', 'forest']]);
  });

  it('leaves nothing behind after cancelling, also when a stored one was removed', async () => {
    const app = await start(withImages(newPhone(), ['old.jpg']));
    await app.openActivity();
    await app.edit();
    await app.pick('beach');
    await app.tap(remove(1));
    expect(app.pictures()).toEqual([one(1, 1)]);
    await app.tap(en.edit.cancel);
    expect([app.stored(), app.kept()]).toEqual([['old.jpg'], ['old.jpg']]);
  });

  it('deletes the copy of an image that was removed, after saving', async () => {
    const app = await start(withImages(newPhone(), ['a.jpg', 'b.jpg']));
    await app.openActivity();
    await app.edit();
    await app.pick('beach', 'forest');
    await app.tap(remove(3));
    await app.tap(remove(1));
    expect(app.kept()).toHaveLength(4);
    await app.tap(en.edit.save);
    expect([app.stored(), app.kept()]).toEqual([['b.jpg', 'forest'], ['b.jpg', 'forest']]);
  });

  it('never has more than five, and asks for no more than fit', async () => {
    const app = await start(withImages(newPhone(), ['a.jpg', 'b.jpg', 'c.jpg']));
    await app.openActivity();
    await app.edit();
    // The picker of an old phone does not keep to the limit.
    await app.pick('1', '2', '3');
    expect(app.phone.picks).toEqual([expect.objectContaining({ selectionLimit: 2 })]);
    expect([app.pictures().length, app.has(text.add), app.sees('5 / 5')]).toEqual([5, false, true]);
    await app.tap(remove(1));
    expect(app.has(text.add)).toBe(true);
    await app.tap(en.edit.save);
    expect([app.stored(), app.kept().length]).toEqual([['b.jpg', 'c.jpg', '1', '2'], 4]);
  });

  it.each([[1e12, text.unreadable], [1000, text.full]])('keeps the good ones and says why another is missing, with %d bytes left', async (free, message) => {
    const app = await start(newPhone());
    await app.openActivity();
    await app.edit();
    app.phone.freeSpace = free;
    await app.pick('beach', 'broken', 'forest');
    expect([app.pictures().length, app.sees(message), app.leftovers()]).toEqual([2, true, []]);
    await app.pick('lake');
    expect([app.pictures().length, app.sees(message)]).toEqual([3, false]);
    await app.tap(en.edit.save);
    expect(app.stored()).toEqual(['beach', 'forest', 'lake']);
  });

  it('does not add a copy that was cut off by full storage, and says so', async () => {
    const app = await start(newPhone());
    await app.openActivity();
    await app.edit();
    app.phone.freeSpace = 1000;
    await app.pick('beach', 'cut');
    expect([app.pictures().length, app.sees(text.full), app.leftovers()]).toEqual([1, true, []]);
    await app.tap(en.edit.save);
    expect(app.kept()).toEqual(['beach']);
  });

  it('changes nothing when the picker is closed without a choice, and can open it again', async () => {
    const app = await start(newPhone());
    await app.openActivity();
    await app.edit();
    await app.tap(text.add);
    await app.pick('beach');
    expect(app.pictures()).toHaveLength(1);
  });

  it('can be used while the picker never answers, but does not save while copies are made', async () => {
    const phone = newPhone();
    const app = await start(phone);
    await app.openActivity();
    await app.edit();
    phone.photosOpen = new Promise(() => {});
    await app.pick('lost');
    const isOff = () => app.button(en.edit.save).props.accessibilityState.disabled as boolean;
    expect([isOff(), app.has(text.add)]).toEqual([false, true]);
    phone.photosOpen = null;
    let done!: () => void;
    phone.shrinking = new Promise((resolve) => { done = resolve; });
    await app.pick('beach');
    expect([isOff(), app.has(text.adding)]).toEqual([true, true]);
    await app.report(done);
    expect([isOff(), app.pictures().length]).toEqual([false, 1]);
  });

  it('deletes copies that are ready after the window was closed', async () => {
    const phone = newPhone();
    const app = await start(phone);
    await app.openActivity();
    await app.edit();
    let done!: () => void;
    phone.shrinking = new Promise((resolve) => { done = resolve; });
    await app.pick('beach');
    await app.tap(en.edit.cancel);
    await app.report(done);
    expect([app.kept(), app.leftovers(), app.stored()]).toEqual([[], [], []]);
  });

  it('keeps the window open with everything in it when saving fails', async () => {
    const app = await start(withImages(newPhone(), ['a.jpg']));
    app.phone.db.execSync("CREATE TRIGGER full BEFORE INSERT ON run_images BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    await app.openActivity();
    await app.edit();
    await app.pick('beach');
    await app.tap(en.edit.save);
    expect([app.sees(en.edit.failed), app.pictures().length, app.stored(), app.kept()]).toEqual([true, 2, ['a.jpg'], ['a.jpg', 'beach']]);
  });
});

it('cleans up files of a window that was open when Draf was closed, and keeps the others', async () => {
  const phone = withImages(newPhone(), ['a.jpg']);
  phone.files.set(`${FOLDER}/draft.jpg`, { content: '\xff\xd8draft\xff\xd9', lastModified: 0 });
  phone.files.set('file:///data/user/0/run.draf.app/cache/ImagePicker/x.jpeg', { content: 'original', lastModified: 0 });
  const app = await start(phone);
  expect([app.kept(), app.leftovers()]).toEqual([['a.jpg'], []]);
});

it('deletes the files together with the activity', async () => {
  const app = await start(withImages(withImages(newPhone(), ['a.jpg']), ['b.jpg'], 'run-2'));
  await app.openActivity();
  await app.fromMenu(en.deleteActivity.open);
  await app.tap(en.deleteActivity.confirm);
  expect(app.kept()).toEqual(['b.jpg']);
});

describe('on the page of an activity', () => {
  const swipe = async (app: Awaited<ReturnType<typeof start>>, x: number) => {
    const list = app.nodes().find(({ props }) => props.pagingEnabled === true)!;
    await app.report(() => (list.props.onScroll as (event: object) => void)({ nativeEvent: { contentOffset: { x, y: 0 } } }));
  };

  it('swipes from the map to the images, with their number in place of the title', async () => {
    const phone = withImages(newPhone(), ['a.jpg', 'b.jpg']);
    createSqlRunStore(phone.db).setAlwaysShowsMap(true);
    const app = await start(phone);
    await app.openActivity();
    await app.layout();
    expect([app.sees(en.route.title), app.pictures()]).toEqual([true, [one(1, 2), one(2, 2)]]);
    // One finger then swipes instead of moving the map.
    expect(app.native.mapState.map).toMatchObject({ dragPan: false });
    await swipe(app, 160);
    expect([app.sees(en.route.title), app.sees(one(1, 2))]).toEqual([false, true]);
    await swipe(app, 600);
    expect(app.sees(one(2, 2))).toBe(true);
    await swipe(app, 0);
    expect(app.sees(en.route.title)).toBe(true);
    // The dots follow.
    type Dot = { borderRadius?: number; backgroundColor?: string } | undefined;
    const colors = () => app.nodes().filter(({ type }) => type === 'View').map(({ props }) => app.RN.StyleSheet.flatten(props.style as object) as Dot)
      .filter((style) => style?.borderRadius === 5).map((style) => style!.backgroundColor === '#C8FF00');
    await swipe(app, 300);
    expect(colors()).toEqual([false, true, false]);
    // The image is shown completely.
    expect(app.screen.getByLabelText(one(1, 2)).props.resizeMode).toBe('contain');
  });

  it.each([0, 1])('has the right title after images are removed until %d is left, and others are added', async (left) => {
    const app = await start(withImages(newPhone(), ['a.jpg', 'b.jpg']));
    await app.openActivity();
    await app.layout();
    await swipe(app, 600);
    expect(app.sees(one(2, 2))).toBe(true);
    await app.edit();
    for (let n = 2; n > left; n--) await app.tap(remove(n));
    await app.tap(en.edit.save);
    await app.edit();
    await app.pick('beach', 'forest');
    await app.tap(en.edit.save);
    // The list starts again at the map, or stays at the image that is left.
    expect([app.sees(en.route.title), app.sees(one(1, 2 + left))]).toEqual([left === 0, left === 1]);
    expect(app.has(en.route.once)).toBe(left === 0);
  });

  it('has the map as before without images', async () => {
    const phone = newPhone();
    createSqlRunStore(phone.db).setAlwaysShowsMap(true);
    const app = await start(phone);
    await app.openActivity();
    expect([app.native.mapState.map, app.nodes().some(({ props }) => props.pagingEnabled === true)]).toEqual([expect.objectContaining({ dragPan: true }), false]);
  });

  it('shows images of an activity without GPS points, after the message that there is no route', async () => {
    const app = await start(withImages(newPhone(), ['a.jpg'], 'run-2'));
    await app.openActivity(1);
    await app.layout();
    expect([app.sees(en.route.none), app.pictures()]).toEqual([true, [one(1, 1)]]);
  });
});

describe('on the page to share', () => {
  const { styles } = en.image;
  const label = (style: keyof typeof styles) => en.image.styleLabel.replace('{{name}}', styles[style]);

  async function sharing(phone: Phone, size?: [number, number] | null, index = 0) {
    const app = await start(phone, size);
    const { toDataURL } = (require('react-native-svg/lib/commonjs/fabric/NativeSvgViewModule') as { default: { toDataURL: jest.Mock } }).default;
    let drawn: Node[] = [];
    toDataURL.mockImplementation((_: unknown, _size: object, done: (base64: string) => void) => {
      drawn = app.nodes();
      done('UE5H');
    });
    await app.openActivity(index);
    await app.tap(en.share.open);
    const crop = () => app.screen.queryByTestId('crop', { includeHiddenElements: true });
    return Object.assign(app, {
      toDataURL, crop,
      isReady: () => app.button(en.share.send).props.accessibilityState.disabled !== true,
      /** The image of the runner was read, and then the image to share is made. */
      photoLoads: async () => {
        await app.wait(400);
        const photo = app.nodes().find(({ type }) => type === 'RNSVGImage');
        if (photo) await app.report(() => (photo.props.onLoad as (event: object) => void)({ nativeEvent: {} }));
        await app.wait(100);
      },
      photo: () => drawn.find(({ type }) => type === 'RNSVGImage')?.props as { src: { uri: string }; x: number; y: number; width: number; height: number } | undefined,
      texts: () => drawn.filter(({ type }) => type === 'RNSVGTSpan').map(({ props }) => props.content).filter(Boolean),
      strokes: () => drawn.filter(({ type, props }) => type === 'RNSVGPath' && /^[ML\d\s.,-]{100,}$/.test(String(props.d)))
        .map(({ props }) => [((props.stroke as { payload: number }).payload >>> 0).toString(16), props.strokeWidth, props.d]),
      choose: async (from: keyof typeof styles, to: keyof typeof styles) => {
        await app.tap(label(from));
        await app.fireEvent.press(app.screen.getByRole('radio', { name: styles[to] }));
      },
      drag: async (x: number, y: number) => {
        const at = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } });
        const { props } = crop()!;
        await app.report(() => props.onLayout({ nativeEvent: { layout: { width: 270 } } }));
        const starts: boolean = crop()!.props.onStartShouldSetResponder(at(100, 100));
        const moves: boolean = crop()!.props.onMoveShouldSetResponder(at(100 + x, 100 + y));
        if (!starts && !moves) return false;
        await app.report(() => crop()!.props.onResponderMove(at(100 + x, 100 + y)));
        await app.report(() => crop()!.props.onResponderRelease(at(100 + x, 100 + y)));
        return true;
      },
    });
  }
  /** Of a line: how many points it has. */
  const pointsOf = (d: unknown) => String(d).match(/-?[\d.]+/g)!.length / 2;
  /** What the runner sees below the finger, in the pixels of the image that is shared. */
  function preview(app: Awaited<ReturnType<typeof sharing>>) {
    const all: Node[] = [];
    const collect = (node: Node) => {
      all.push(node);
      node.children.forEach((child) => typeof child === 'object' && child && collect(child as Node));
    };
    collect(app.crop() as unknown as Node);
    const flat = (node: Node) => app.RN.StyleSheet.flatten(node.props.style as object) as Record<'top' | 'left' | 'width' | 'height', string>;
    const [space, image] = [flat(all[0]!), flat(all.find(({ props }) => props.source !== undefined)!)];
    const [width, height] = [parseFloat(space.width) * 10.8, parseFloat(space.height) * 13.5];
    return {
      image: [parseFloat(image.left) * width, parseFloat(image.top) * height, parseFloat(image.width) * width, parseFloat(image.height) * height].map((n) => n / 100),
      lines: all.filter(({ type, props }) => type === 'RNSVGPath' && /^[ML\d\s.,-]{100,}$/.test(String(props.d))).map(({ props }) => props.d),
    };
  }
  const near = (all: number[]) => all.map((n) => expect.closeTo(n, 1));

  it('hides the start and finish in the image and in the preview, until the runner turns that off', async () => {
    const phone = withImages(newPhone(), ['a.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone);
    await app.photoLoads();
    // Of three kilometres with a point every three metres, at least 400 metres are cut off at each end.
    const hidden = app.strokes().map(([, , d]) => d);
    expect(hidden).toHaveLength(2);
    expect(pointsOf(hidden[0])).toBeLessThan(735);
    expect(preview(app).lines).toEqual(hidden);
    await app.fireEvent.press(app.screen.getByRole('switch', { name: en.share.trim }));
    await app.photoLoads();
    expect(app.strokes().map(([, , d]) => pointsOf(d)).slice(0, 2)).toEqual([1001, 1001]);
  });

  it('shows in the preview what is shared, for images of any shape', async () => {
    const phone = withImages(newPhone(), ['a.jpg', 'b.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone, [1200, 1600]);
    await app.photoLoads();
    await app.drag(0, 10);
    await app.photoLoads();
    const tall = numbers(app.photo()!);
    expect(preview(app)).toEqual({ image: near(tall), lines: [app.strokes()[0]![2], app.strokes()[1]![2]] });
    // Never with the size of the image before it.
    app.sizes.of = 'pending';
    await app.fireEvent.press(app.screen.getByRole('radio', { name: one(2, 2) }));
    const made = app.toDataURL.mock.calls.length;
    await app.photoLoads();
    expect([app.isReady(), app.toDataURL.mock.calls.length]).toEqual([false, made]);
    await app.fireEvent.press(app.screen.getByRole('radio', { name: one(1, 2) }));
    app.sizes.of = [1600, 400];
    await app.fireEvent.press(app.screen.getByRole('radio', { name: one(2, 2) }));
    await app.photoLoads();
    await app.drag(-30, 0);
    await app.photoLoads();
    const [x, y, width, height] = numbers(app.photo()!);
    expect([width! / height!, y]).toEqual([expect.closeTo(4, 3), 0]);
    expect(x).toBeCloseTo((1080 - width!) / 2 - 120, 0);
    expect(preview(app).image).toEqual(near([x!, y!, width!, height!]));
  });

  const numbers = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => [x, y, width, height].map(Number);

  it('has no style for an image without images, and starts with the map', async () => {
    const phone = newPhone();
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone);
    expect([app.has(label('map')), app.crop()]).toEqual([true, null]);
    await app.tap(label('map'));
    expect(app.screen.queryByRole('radio', { name: styles.photo })).toBeNull();
    // The choice comes back with an activity that has an image.
    expect(createSqlRunStore(phone.db).imageStyle()).toBe('photo');
  });

  it('draws the route on the middle of the first image, and contacts no map server', async () => {
    const phone = withImages(newPhone(), ['a.jpg', 'b.jpg']);
    createSqlRunStore(phone.db).setAlwaysShowsMap(true);
    const app = await sharing(phone);
    const before = app.native.mapState.pictures.length;
    await app.choose('map', 'photo');
    expect(app.isReady()).toBe(false);
    await app.photoLoads();
    expect(app.isReady()).toBe(true);
    const [x, y, width, height] = numbers(app.photo()!);
    expect([x, width, height]).toEqual([0, 1080, 1440]);
    const frame = 1440 + 2 * y!;
    expect(frame).toBeGreaterThan(380);
    expect(String(app.photo()!.src.uri)).toContain('/images/a.jpg');
    // A dark edge below the lime line.
    expect(app.strokes().map(([color, wide]) => [color, Number(wide)])).toEqual([['ff0b0b0c', 22], ['ffc8ff00', 12]]);
    expect([app.texts().includes(en.image.slogan), app.texts().includes(en.image.credit)]).toEqual([true, false]);
    expect(app.native.mapState.pictures.length).toBe(before);
    expect(app.screen.queryByRole('switch', { name: en.share.parts.map })).toBeNull();
  });

  it('moves the image with the finger while the route stays, and never shares the old crop', async () => {
    const phone = withImages(newPhone(), ['a.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone);
    await app.photoLoads();
    const [, y] = numbers(app.photo()!);
    const route = app.strokes()[0]![2];
    // 270 on the screen are 1080 in the image.
    expect(await app.drag(0, 10)).toBe(true);
    expect([app.isReady(), app.sees(en.image.making)]).toEqual([false, false]);
    await app.photoLoads();
    expect([app.isReady(), numbers(app.photo()!)[1], app.strokes()[0]![2]]).toEqual([true, expect.closeTo(y! + 40, 3), route]);
    await app.drag(0, 5000);
    await app.photoLoads();
    expect(numbers(app.photo()!)[1]! + 0).toBeCloseTo(0);
  });

  it('does not make the image again after a tap on it', async () => {
    const phone = withImages(newPhone(), ['a.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone);
    await app.photoLoads();
    await app.drag(0, 0);
    expect(app.isReady()).toBe(true);
  });

  it('leaves scrolling to the page when a wide image can only go to the side', async () => {
    const phone = withImages(newPhone(), ['a.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone, [1600, 400]);
    await app.photoLoads();
    expect(await app.drag(2, 30)).toBe(false);
    expect(await app.drag(30, 2)).toBe(true);
  });

  it('has the images below the styles, and forgets the chosen one and the crop at the next visit', async () => {
    const phone = withImages(newPhone(), ['a.jpg', 'b.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone);
    await app.photoLoads();
    const [, middle] = numbers(app.photo()!);
    await app.drag(0, 10);
    const thumb = (n: number) => app.screen.getByRole('radio', { name: one(n, 2) });
    expect([1, 2].map((n) => thumb(n).props.accessibilityState.checked)).toEqual([true, false]);
    await app.fireEvent.press(thumb(2));
    expect(app.isReady()).toBe(false);
    await app.photoLoads();
    expect([app.photo()!.src.uri.includes('b.jpg'), numbers(app.photo()!)[1]]).toEqual([true, middle]);
    await app.back();
    await app.tap(en.share.open);
    await app.photoLoads();
    expect([app.has(label('photo')), app.photo()!.src.uri.includes('a.jpg'), numbers(app.photo()!)[1]]).toEqual([true, true, middle]);
  });

  it('shares an image of an activity without GPS points, with only the total time', async () => {
    const phone = withImages(newPhone(), ['a.jpg'], 'run-2');
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone, [1200, 1600], 1);
    await app.photoLoads();
    expect([app.isReady(), app.strokes(), app.sees(en.route.none)]).toEqual([true, [], true]);
    expect([app.texts().includes('TOTAL TIME'), app.texts().includes('1:00'), app.texts().includes('/KM'), app.texts().includes('KM')]).toEqual([true, true, false, false]);
    expect(app.screen.getAllByRole('switch').map(({ props }) => props.accessibilityLabel)).toEqual([
      en.share.parts.date, en.share.parts.name, en.share.parts.time, en.activity.totalTime,
    ]);
  });

  it('says so when the image cannot be read, and tries again', async () => {
    const phone = withImages(newPhone(), ['a.jpg']);
    createSqlRunStore(phone.db).setImageStyle('photo');
    const app = await sharing(phone, null);
    await app.wait(400);
    expect([app.sees(en.image.failed), app.isReady()]).toEqual([true, false]);
    app.sizes.of = [1200, 1600];
    await app.tap(en.image.retry);
    await app.photoLoads();
    expect([app.sees(en.image.failed), app.isReady()]).toEqual([false, true]);
  });
});

describe('in an export', () => {
  /** Makes an export with a password, and returns both. */
  async function protectedExport(phone: Phone) {
    const app = await start(phone);
    await app.openExport();
    await app.tap('Export activities');
    const password = (app.screen.getByText(/^[A-Z2-9]{5}-[A-Z2-9]{5}-\s/).props.children as string).replaceAll('\n', '');
    await app.tap('I have saved it');
    await app.fireEvent.changeText(app.screen.getByLabelText(en.password.section), password);
    await app.tap('Continue');
    await app.tap('Share');
    return { password, zip: phone.files.get(app.native.expoSharing.shareAsync.mock.calls.at(-1)![0])! };
  }

  it('restores them with the password, and tells which activities got them back', async () => {
    const { password, zip } = await protectedExport(withImages(withImages(newPhone(), ['a.jpg']), ['b.jpg'], 'run-2'));
    const other = newPhone();
    createSqlRunStore(other.db).deleteRun('run-2');
    other.pickedFile = 'content://export.zip';
    other.files.set(other.pickedFile, zip);
    const app = await start(other);
    await app.openExport();
    await app.tap('Restore export');
    await app.fireEvent.changeText(app.screen.getByLabelText(en.password.section), password);
    await app.tap(en.restore.start);
    expect([app.stored(), app.stored('run-2'), app.kept()]).toEqual([['a.jpg'], ['b.jpg'], ['a.jpg', 'b.jpg']]);
    expect(app.sees(en.restore.completed)).toBe(true);
  });

  it('is still made when a file of an image is gone', async () => {
    const phone = withImages(newPhone(), ['a.jpg', 'b.jpg']);
    phone.files.delete(`${FOLDER}/a.jpg`);
    const { zip } = await protectedExport(phone);
    const { entries } = JSON.parse(zip.content.slice(2)) as { entries: Record<string, string> };
    expect(Object.keys(entries).filter((name) => name.endsWith('.jpg'))).toEqual(['run-002-2.jpg']);
  });

  it('leaves no images behind when restoring stops halfway', async () => {
    const { password, zip } = await protectedExport(withImages(newPhone(), ['a.jpg']));
    const other: Phone = jest.requireActual('../support/native').newPhone();
    other.pickedFile = 'content://export.zip';
    other.files.set(other.pickedFile, zip);
    other.db.execSync("CREATE TRIGGER full BEFORE INSERT ON restoring_images BEGIN SELECT RAISE(ABORT, 'disk full'); END");
    const app = await start(other);
    await app.openExport();
    await app.tap('Restore export');
    await app.fireEvent.changeText(app.screen.getByLabelText(en.password.section), password);
    await app.tap(en.restore.start);
    expect([app.kept(), createSqlRunStore(other.db).listFinished()]).toEqual([[], []]);
  });

  it('has the images without a password, and restores them on another phone', async () => {
    const app = await start(withImages(withImages(newPhone(), ['a.jpg', 'b.jpg']), ['c.jpg'], 'run-2'));
    await app.openExport();
    await app.fireEvent.press(app.screen.getByRole('switch', { name: en.backup.protect }));
    await app.tap('Export activities');
    await app.tap('Share');
    const zip = app.phone.files.get(app.native.expoSharing.shareAsync.mock.calls.at(-1)![0])!;
    const { entries } = JSON.parse(zip.content.slice(2)) as { entries: Record<string, string> };
    expect(Object.keys(entries).filter((name) => name.endsWith('.jpg'))).toEqual(['run-001-1.jpg', 'run-002-1.jpg', 'run-002-2.jpg']);
    expect(app.native.readableFiles()).toEqual([]);

    const other: Phone = jest.requireActual('../support/native').newPhone();
    // Neither is an image that Draf can have made: one is no JPEG, the other too large.
    entries['run-002-3.jpg'] = '<script>\xff\xd9';
    entries['run-002-2.jpg'] = `\xff\xd8${'x'.repeat(5 * 1024 * 1024)}\xff\xd9`;
    other.pickedFile = 'content://export.zip';
    other.files.set(other.pickedFile, { content: `PK${JSON.stringify({ password: null, method: null, entries })}`, lastModified: 0 });
    const next = await start(other);
    await next.openExport();
    await next.tap('Restore export');
    expect(next.sees(en.restore.failedImages.replace('{{count}}', '2'))).toBe(true);
    expect([next.stored(), next.stored('run-2'), next.kept(), next.native.readableFiles()]).toEqual([['a.jpg'], ['c.jpg'], ['a.jpg', 'c.jpg'], []]);
  });
});

describe('the message that they are not in the cloud backup', () => {
  it('is on the page of the cloud backup before it is set up', async () => {
    const app = await start(newPhone());
    await app.tap('Settings');
    await app.tap(/^Encrypted cloud backup, /);
    expect(app.sees(text.notInCloud)).toBe(true);
  });

  it.each(['closed', 'locked'] as const)('is on the page of a backup that is %s', async (state) => {
    const phone = newPhone();
    const store = createSqlRunStore(phone.db);
    const { id } = store.addCloudBackup({ id: 'a'.repeat(64), accessKey: 'key', role: 'current' });
    if (state === 'closed') store.closeCloudBackup(id);
    const app = await start(phone);
    const { cloud } = require('../../src/platform/cloud');
    if (state === 'locked') jest.spyOn(cloud, 'status').mockReturnValue({ ...cloud.status(), state });
    await app.tap('Settings');
    await app.tap(/^Encrypted cloud backup, /);
    expect([app.sees(en.cloud[state]), app.sees(text.notInCloud)]).toEqual([true, true]);
  });

  it('is in the edit window and on the page when the backup is on', async () => {
    const phone = newPhone();
    createSqlRunStore(phone.db).addCloudBackup({ id: 'a'.repeat(64), accessKey: 'key', role: 'current' });
    const app = await start(phone);
    await app.openActivity();
    await app.edit();
    expect(app.sees(text.notInCloud)).toBe(true);
    await app.tap(en.edit.cancel);
    await app.back();
    await app.tap('Settings');
    await app.tap(/^Encrypted cloud backup, /);
    expect(app.sees(text.notInCloud)).toBe(true);
  });
});
