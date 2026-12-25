import { AnalysisError, analyze, type Analysis } from '../../../app/src/core/analysis/analyze';
import { AnalyzeError } from './errors';
import { LIMITS, decode, parseGpx } from './gpx';

export type FileAnalysis = Analysis & {
  name: string | null;
  droppedPointCount: number;
};

export function analyzeGpx(bytes: Uint8Array, limits = LIMITS): FileAnalysis {
  if (bytes.length > limits.maxBytes) throw new AnalyzeError('too_large');
  const gpx = parseGpx(decode(bytes), limits);
  try {
    const result = analyze(gpx.segments);
    return { ...result, name: gpx.name, droppedPointCount: gpx.pointCount - result.pointCount };
  } catch (error) {
    if (!(error instanceof AnalysisError)) throw error;
    throw new AnalyzeError(error.code === 'implausible' ? 'invalid_gpx' : error.code);
  }
}

/** Analyses the file in this browser; it is not sent anywhere. */
export async function analyzeFile(file: Blob): Promise<FileAnalysis> {
  // Before reading, so that a huge file does not fill the memory.
  if (file.size > LIMITS.maxBytes) throw new AnalyzeError('too_large');
  return analyzeGpx(new Uint8Array(await file.arrayBuffer()));
}
