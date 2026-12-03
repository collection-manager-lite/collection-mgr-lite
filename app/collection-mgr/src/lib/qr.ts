import qrcode from 'qrcode-generator';

/**
 * QR codes, drawn as SVG. Labels use them to link to an object's page on the
 * public website, so a visitor or volunteer can scan with a phone camera.
 * Error correction level M survives small scuffs and is the usual choice
 * for printed labels.
 */

/** Quiet zone each side, in modules. The QR standard asks for 4. */
export const QR_QUIET = 4;

/** The dark modules of a QR code as rows of booleans, without the quiet zone. */
export function qrMatrix(text: string): boolean[][] {
	const qr = qrcode(0, 'M');
	qr.addData(text, 'Byte');
	qr.make();
	const n = qr.getModuleCount();
	return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** Size of the code in modules, including the quiet zone. */
export function qrSize(text: string): number {
	return qrMatrix(text).length + QR_QUIET * 2;
}

/** SVG for the text, scaling to fill a square box set by CSS. Empty string for empty text. */
export function qrSvg(text: string, opts: { label?: string } = {}): string {
	if (!text) return '';
	const m = qrMatrix(text);
	const size = m.length + QR_QUIET * 2;
	// One path, one horizontal run per row segment, keeps the SVG small.
	let d = '';
	m.forEach((row, r) => {
		let c = 0;
		while (c < row.length) {
			if (!row[c]) {
				c++;
				continue;
			}
			const start = c;
			while (c < row.length && row[c]) c++;
			d += `M${start + QR_QUIET} ${r + QR_QUIET}h${c - start}v1h-${c - start}z`;
		}
	});
	const label = (opts.label ?? `QR code for ${text}`).replace(/[<>&"]/g, '');
	return (
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" ` +
		`aria-label="${label}" style="display:block;width:100%;height:100%"><rect width="${size}" height="${size}" fill="#fff"/>` +
		`<path fill="#000" d="${d}"/></svg>`
	);
}

/**
 * Address of an object's page on the public website. Uses the website address
 * from Settings, Website, or this server's own address when that is blank
 * (the website is served from the same address by default).
 */
export function objectWebUrl(base: string, objectNumber: string): string {
	return `${base.replace(/\/+$/, '')}/objects/${encodeURIComponent(objectNumber)}/`;
}
