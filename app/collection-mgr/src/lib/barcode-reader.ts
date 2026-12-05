/**
 * Reads object labels (Code 128 barcodes and QR codes) from the phone camera or a photo.
 * Uses the browser's own BarcodeDetector where it reads both formats (Chrome on Android),
 * otherwise zxing-wasm (MIT, from zxing-cpp, Apache-2.0) served from this app, so it also
 * works offline and on iPhones.
 */
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export interface Reader {
	detect(source: ImageBitmapSource): Promise<string[]>;
}

const FORMATS = ['code_128', 'qr_code'];

type Detector = { detect(source: ImageBitmapSource): Promise<{ rawValue: string }[]> };
type DetectorClass = { new (opts: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> };

let reader: Promise<Reader> | null = null;

async function make(): Promise<Reader> {
	const Native = (globalThis as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector;
	if (Native?.getSupportedFormats) {
		try {
			const ok = await Native.getSupportedFormats();
			if (FORMATS.every((f) => ok.includes(f))) {
				const d = new Native({ formats: FORMATS });
				return { detect: async (s) => (await d.detect(s)).map((r) => r.rawValue) };
			}
		} catch {
			// fall through to zxing-wasm
		}
	}
	const mod = await import('barcode-detector/ponyfill');
	mod.setZXingModuleOverrides({ locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) });
	const d = new mod.BarcodeDetector({ formats: FORMATS as never });
	return { detect: async (s) => (await d.detect(s)).map((r) => r.rawValue) };
}

/** The shared barcode reader, created on first use. A failed start is forgotten so the next call tries again. */
export function getReader(): Promise<Reader> {
	reader ??= make().catch((e) => {
		reader = null;
		throw e;
	});
	return reader;
}

/** The live camera and offline mode need HTTPS (or localhost). */
export function cameraAvailable(): boolean {
	return typeof window !== 'undefined' && window.isSecureContext && !!navigator.mediaDevices?.getUserMedia;
}
