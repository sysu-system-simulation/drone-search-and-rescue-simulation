/**
 * The repository's own MATLAB outputs (../../../matlab), read at build time:
 * results/*.csv, figures/*.png and the captions in matlab/README.md.
 * Rebuild the viewer (npm run build) after run_all regenerates them.
 */
import readmeText from '../../../matlab/README.md?raw';

const csvFiles = import.meta.glob('../../../matlab/results/*.csv', { query: '?raw', import: 'default', eager: true }) as Record<
  string,
  string
>;
const figureUrls = import.meta.glob('../../../matlab/figures/*.png', { query: '?url', import: 'default', eager: true }) as Record<
  string,
  string
>;

const baseName = (p: string) => p.split('/').pop() ?? p;

/** Purpose column of the "Files"/"Figures" tables in matlab/README.md. */
const SUMMARIES: Record<string, string> = Object.fromEntries(
  [...readmeText.matchAll(/^\|\s*`([^`]+)`\s*\|\s*(.+?)\s*\|\s*$/gm)].map((m) => [m[1], m[2]]),
);

/** results/*.csv written by run_all.m, keyed by file name. */
export const MATLAB_RESULT_CSV: Record<string, string> = Object.fromEntries(
  Object.entries(csvFiles).map(([p, text]) => [baseName(p), text]),
);

/** figures/*.png written by run_all.m: file name -> bundled URL. */
export const MATLAB_FIGURES: Array<{ filename: string; url: string; caption: string }> = Object.entries(figureUrls)
  .map(([p, url]) => ({ filename: baseName(p), url, caption: SUMMARIES[`figures/${baseName(p)}`] ?? '' }))
  .sort((a, b) => a.filename.localeCompare(b.filename));
