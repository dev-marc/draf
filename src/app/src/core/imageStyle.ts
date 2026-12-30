/** How a shared image looks, in the order of the list. The first one is the default. */
export const IMAGE_STYLES = ['map', 'poster', 'raceNumber', 'echo', 'photo'] as const;
export type ImageStyle = (typeof IMAGE_STYLES)[number];
export const FIRST_STYLE: ImageStyle = IMAGE_STYLES[0];

/** The map or the image goes from edge to edge, with a lime line below it. */
export const isFramed = (style: ImageStyle): boolean => style === 'map' || style === 'photo';

/** What the runner can choose from. Without images, there is nothing for the last one. */
export const stylesFor = (hasImages: boolean): readonly ImageStyle[] => IMAGE_STYLES.filter((style) => style !== 'photo' || hasImages);

/** The other styles have only the shape of the route, whatever the runner chose about the map. */
export const canHaveMap = (style: ImageStyle): boolean => style === 'map' || style === 'raceNumber';
