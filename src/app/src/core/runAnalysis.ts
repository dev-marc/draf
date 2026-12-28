import { analyze, type Analysis } from './analysis/analyze';
import { rulesOf } from './activityType';
import { isUsable } from './distance';
import type { Fix, RunData } from './types';

const isPlausibleHeight = (height: number) => height >= -500 && height <= 10_000;

/** Rounded as in the GPX file, so that a run and its exported file give the same result. */
const pointOf = ({ t, lat, lon, mslAlt }: Fix) => {
  const ele = mslAlt === null ? null : Number(mslAlt.toFixed(1));
  return {
    t,
    lat: Number(lat.toFixed(7)),
    lon: Number(lon.toFixed(7)),
    ele: ele !== null && isPlausibleHeight(ele) ? ele : null,
  };
};

/** Analyses the points that the GPX export also uses. Null without any; throws if the run cannot be analysed. */
export function analyzeRun(data: RunData): Analysis | null {
  const segments = data.segments.map(({ fixes }) => fixes.filter(isUsable).map(pointOf));
  return segments.some((points) => points.length > 0) ? analyze(segments, rulesOf(data.run.type).maxSpeedMps) : null;
}
