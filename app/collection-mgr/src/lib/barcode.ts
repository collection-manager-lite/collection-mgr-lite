/**
 * Code 128 barcodes, drawn as SVG. Used for object labels and the object
 * record page. Code 128 holds letters, digits and punctuation, so object
 * numbers such as OBJ-000016 fit without any change, and nearly every
 * handheld scanner reads it.
 *
 * Runs of digits are packed two to a symbol (code set C), which keeps the
 * barcode short enough for small labels. Everything else uses code set B.
 */

/** Bar and space widths (in modules) for each symbol value 0 to 106. */
const PATTERNS = [
	'212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
	'221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
	'221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
	'212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
	'231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
	'231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
	'314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
	'112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
	'111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
	'214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
	'114131', '311141', '411131', '211412', '211214', '211232', '2331112'
];
export const CODE128_PATTERNS: readonly string[] = PATTERNS;

const START_B = 104;
const START_C = 105;
const TO_C = 99;
const TO_B = 100;
const STOP = 106;
/** Quiet zone each side, in modules. The standard asks for at least 10. */
export const QUIET_MODULES = 10;

/** True when the text can be written in Code 128 set B and C (printable ASCII). */
export function canEncode(text: string): boolean {
	return text.length > 0 && /^[\x20-\x7e]+$/.test(text);
}

/** How many digits start at position i. */
function digitRun(text: string, i: number): number {
	let n = 0;
	while (i + n < text.length && text.charCodeAt(i + n) >= 48 && text.charCodeAt(i + n) <= 57) n++;
	return n;
}

/**
 * Symbol values for the text, including start, check and stop symbols.
 * Set C is used for a run of digits when it saves space: at least 4 digits
 * at the start or end of the text, or at least 6 in the middle.
 */
export function code128Values(text: string): number[] {
	if (!canEncode(text)) throw new Error('Code 128 labels can only hold letters, digits and simple punctuation.');
	const values: number[] = [];
	let set: 'B' | 'C' | null = null;
	let i = 0;
	while (i < text.length) {
		const run = digitRun(text, i);
		const atStart = i === 0;
		const atEnd = i + run === text.length;
		const useC = run >= 6 || (run >= 4 && (atStart || atEnd)) || (atStart && atEnd && run >= 2 && run % 2 === 0);
		if (useC) {
			// An odd run leaves its first digit in set B so the rest pair up.
			if (run % 2 === 1) {
				if (set !== 'B') {
					values.push(set === null ? START_B : TO_B);
					set = 'B';
				}
				values.push(text.charCodeAt(i) - 32);
				i++;
			}
			if (set !== 'C') {
				values.push(set === null ? START_C : TO_C);
				set = 'C';
			}
			const end = i + run - (run % 2);
			for (; i < end; i += 2) values.push(Number(text.slice(i, i + 2)));
			continue;
		}
		if (set !== 'B') {
			values.push(set === null ? START_B : TO_B);
			set = 'B';
		}
		// Copy the whole digit run (too short for set C) or one other character.
		const take = Math.max(run, 1);
		for (let k = 0; k < take; k++) values.push(text.charCodeAt(i + k) - 32);
		i += take;
	}
	let sum = values[0];
	for (let k = 1; k < values.length; k++) sum += values[k] * k;
	values.push(sum % 103, STOP);
	return values;
}

/** The barcode as a list of [x, width] bars in modules, plus the total width. */
export function code128Bars(text: string): { bars: [number, number][]; modules: number } {
	const bars: [number, number][] = [];
	let x = QUIET_MODULES;
	for (const v of code128Values(text)) {
		const p = PATTERNS[v];
		for (let k = 0; k < p.length; k++) {
			const w = Number(p[k]);
			if (k % 2 === 0) bars.push([x, w]);
			x += w;
		}
	}
	return { bars, modules: x + QUIET_MODULES };
}

/**
 * SVG for the text. The image scales to whatever box it is placed in (the
 * bars stretch to fill it), so the caller sets the size with CSS. Returns an
 * empty string when the text cannot be encoded.
 */
export function code128Svg(text: string, opts: { label?: string } = {}): string {
	if (!canEncode(text)) return '';
	const { bars, modules } = code128Bars(text);
	const rects = bars.map(([x, w]) => `<rect x="${x}" width="${w}" height="1"/>`).join('');
	const label = (opts.label ?? `Barcode ${text}`).replace(/[<>&"]/g, '');
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${modules} 1" preserveAspectRatio="none" ` +
		`shape-rendering="crispEdges" role="img" aria-label="${label}" style="display:block;width:100%;height:100%">` +
		`<rect width="${modules}" height="1" fill="#fff"/><g fill="#000">${rects}</g></svg>`
	);
}
