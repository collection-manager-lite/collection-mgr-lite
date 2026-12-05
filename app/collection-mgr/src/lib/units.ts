/**
 * Measurements are stored in millimetres and grams. They are shown and typed
 * in the units chosen in Settings, Defaults (metric or imperial).
 */

export type Units = 'metric' | 'imperial';

/** The length unit shown for the chosen unit system. */
export const lengthUnit = (u: Units) => (u === 'imperial' ? 'in' : 'mm');
/** The weight unit shown for the chosen unit system. */
export const weightUnit = (u: Units) => (u === 'imperial' ? 'lb' : 'g');

const round = (n: number, dp: number) => Math.round(n * 10 ** dp) / 10 ** dp;

/** A stored length in millimetres, converted for display. */
export function mmToDisplay(mm: number | null | undefined, u: Units): number | null {
	if (mm === null || mm === undefined) return null;
	return u === 'imperial' ? round(mm / 25.4, 2) : round(mm, 1);
}
/** A typed length converted back to millimetres for storage. */
export function displayToMm(v: number | null, u: Units): number | null {
	if (v === null || !Number.isFinite(v)) return null;
	return u === 'imperial' ? round(v * 25.4, 1) : round(v, 1);
}
/** A stored weight in grams, converted for display. */
export function gToDisplay(g: number | null | undefined, u: Units): number | null {
	if (g === null || g === undefined) return null;
	return u === 'imperial' ? round(g / 453.59237, 3) : round(g, 1);
}
/** A typed weight converted back to grams for storage. */
export function displayToG(v: number | null, u: Units): number | null {
	if (v === null || !Number.isFinite(v)) return null;
	return u === 'imperial' ? round(v * 453.59237, 1) : round(v, 1);
}

/** "300 x 200 x 50 mm, 1200 g" in the chosen units (height x width x depth). */
export function describeSize(o: { heightMm: number | null; widthMm: number | null; depthMm: number | null; weightG: number | null }, u: Units): string {
	const dims = [o.heightMm, o.widthMm, o.depthMm].map((d) => mmToDisplay(d, u)).filter((d): d is number => d !== null);
	const out: string[] = [];
	if (dims.length) out.push(`${dims.join(' x ')} ${lengthUnit(u)}`);
	const w = gToDisplay(o.weightG, u);
	if (w !== null) out.push(`${w} ${weightUnit(u)}`);
	return out.join(', ');
}
