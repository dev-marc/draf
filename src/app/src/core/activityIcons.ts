import type { ActivityType } from './activityType';

/** One SVG path for each type, for a line of 2 wide in a box of 24 by 24. Gender-neutral on purpose. */
export const ACTIVITY_ICONS: Record<ActivityType, string> = {
  road:
    'M13.2 4.2a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M13.5 8.5L10.5 14l3.5 3l-1 4.5M10.5 14l-2 3.5H4M13.5 8.5l2.5 3l3.5-.5M13.5 8.5L9 8l-2.5 3.5',
  trail:
    'M11.9 3.2a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M12.3 6.9L9.8 11.3l2.9 2.4l-.8 3.3M9.8 11.3l-1.7 2.7H4.7M12.3 6.9l2.1 2.4l2.9-.5M12.3 6.9L8.6 6.5L6.6 9.3M1.5 21.5l4-2.5l3.5 2.5l5-1l4.5-5l4 6',
  walking:
    'M10.7 3.8a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0M12 8.2L11.5 14l3 3.3l1 4.2M11.5 14l-1 3.8L8 21.5M12 8.2l2.3 3.3l2.7 1M12 8.2L9 10l-.8 3.3',
  cycling:
    'M1.7 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M14.3 16a4 4 0 1 0 8 0a4 4 0 1 0-8 0M5.7 16L9 9.5h6.7L11.5 16H5.7M11.5 16L8.3 7M6.5 7h3.5M18.3 16L15 6h3',
  mountainbiking:
    'M1.7 14.7a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M13.6 9.8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5.2 14.7L6.5 8.7l5.5-2.2L10.4 12.6L5.2 14.7M10.4 12.6L5.5 6.7M4 7.3l3-1.2M17.1 9.8L11.3 3.3l2.7-1.1M2 22l6.5-2.5l3 .8l4-3.3l3 .3l4-3.3',
};
