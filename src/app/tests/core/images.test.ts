import { describe, expect, it } from 'vitest';
import { dragCrop, MIDDLE, placeCropped, spareOf } from '../../src/core/images';
import { choicesFor, FIRST_CHOICES } from '../../src/core/sharing/choices';
import { layoutImage } from '../../src/core/imageLayout';
import { stylesFor } from '../../src/core/imageStyle';

const SPACE = { width: 1080, height: 800 };
const SHAPES = [[1600, 1200], [1200, 1600], [1600, 300], [300, 1600], [1080, 800], [20, 20], [1, 1600], [1600, 1]].map(([width, height]) => ({ width: width!, height: height! }));

describe('the crop of an image', () => {
  it('starts in the middle, and only makes the image larger or smaller, never of another shape', () => {
    expect(placeCropped({ width: 1200, height: 1600 }, SPACE, MIDDLE)).toEqual({ x: 0, y: -320, width: 1080, height: 1440 });
    expect(placeCropped({ width: 1600, height: 800 }, SPACE, MIDDLE)).toEqual({ x: -260, y: 0, width: 1600, height: 800 });
  });

  it('never leaves an empty edge, however far the image is dragged', () => {
    for (const image of SHAPES) {
      for (const x of [-1e6, -100, 0, 100, 1e6]) {
        for (const y of [-1e6, -100, 0, 100, 1e6]) {
          const at = placeCropped(image, SPACE, dragCrop(image, SPACE, MIDDLE, { x, y }));
          const message = JSON.stringify({ image, x, y, at });
          expect(at.x <= 0 && at.y <= 0, message).toBe(true);
          expect(at.x + at.width >= SPACE.width - 1e-6 && at.y + at.height >= SPACE.height - 1e-6, message).toBe(true);
        }
      }
    }
  });

  it('follows the finger exactly, and stops at the edge', () => {
    const image = { width: 1200, height: 1600 };
    const yAfter = (y: number) => placeCropped(image, SPACE, dragCrop(image, SPACE, MIDDLE, { x: 50, y })).y;
    expect([yAfter(100), yAfter(-100), yAfter(5000), yAfter(-5000)].map((y) => Math.round(y) + 0)).toEqual([-220, -420, 0, -640]);
  });

  it('can only be dragged where the image sticks out', () => {
    expect(SHAPES.slice(0, 5).map((image) => spareOf(image, SPACE))).toEqual([
      { x: false, y: true }, { x: false, y: true }, { x: true, y: false }, { x: false, y: true }, { x: false, y: false },
    ]);
  });
});

it('gives the style with an image only to an activity that has one', () => {
  expect(stylesFor(false)).toEqual(['map', 'poster', 'raceNumber', 'echo']);
  expect(stylesFor(true)).toEqual(['map', 'poster', 'raceNumber', 'echo', 'photo']);
});

it('shares only the total time of an activity without GPS points, without a pace', () => {
  const choices = choicesFor({ ...FIRST_CHOICES, map: true }, { hasElevation: false, hasDescription: false, hasLabels: false, hasGear: false, hasPoints: false });
  const { figures, route } = layoutImage({ style: 'photo', choices, hasRoute: true, hasPoints: false, lineCount: 0, tagRows: 0 });
  expect([figures.map(({ figure }) => figure), route?.width]).toEqual([['totalTime'], 1080]);
});
