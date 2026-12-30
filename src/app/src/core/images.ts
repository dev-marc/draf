import type { Box, Place } from './shareImage';

/** Of one activity. */
export const MAX_IMAGES = 5;
/** On the longest side, in pixels. */
export const MAX_IMAGE_SIDE = 1600;
/** A stored image is far below this. Anything larger in an export was not made by Draf. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Which part of an image is seen when it is larger than its space: 0 is the left or top, and 1 the right or bottom. */
export type Crop = { x: number; y: number };
export const MIDDLE: Crop = { x: 0.5, y: 0.5 };

/** Fills the space completely. One of the sides fits exactly, and the other sticks out. */
export function placeCropped(image: Box, space: Box, crop: Crop): Place & Box {
  const scale = Math.max(space.width / image.width, space.height / image.height);
  // Never a hair too small because of rounding.
  const width = Math.max(space.width, image.width * scale);
  const height = Math.max(space.height, image.height * scale);
  return { x: (space.width - width) * crop.x, y: (space.height - height) * crop.y, width, height };
}

/** Less than a pixel cannot be dragged. */
const LEAST = 1;

/** In which directions the image can be dragged. */
export function spareOf(image: Box, space: Box): { x: boolean; y: boolean } {
  const { width, height } = placeCropped(image, space, MIDDLE);
  return { x: width - space.width >= LEAST, y: height - space.height >= LEAST };
}

/** The crop after dragging the image over a distance. It stops at the edges. */
export function dragCrop(image: Box, space: Box, crop: Crop, by: Place): Crop {
  const { width, height } = placeCropped(image, space, MIDDLE);
  const move = (at: number, distance: number, spare: number) => (spare < LEAST ? at : Math.min(1, Math.max(0, at - distance / spare)));
  return { x: move(crop.x, by.x, width - space.width), y: move(crop.y, by.y, height - space.height) };
}
