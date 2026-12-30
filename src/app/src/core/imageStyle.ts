/** How a shared image looks, in the order of the list. The first one is the default. */
export const IMAGE_STYLES = ['map', 'poster', 'raceNumber', 'echo'] as const;
export type ImageStyle = (typeof IMAGE_STYLES)[number];
export const FIRST_STYLE: ImageStyle = IMAGE_STYLES[0];

/** The other styles have only the shape of the route, whatever the runner chose about the map. */
export const canHaveMap = (style: ImageStyle): boolean => style === 'map' || style === 'raceNumber';
