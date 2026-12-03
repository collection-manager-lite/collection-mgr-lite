import { describe, expect, it } from 'vitest';
import { mergeSetting, settingDefaults } from '../../packages/db/src/settings.ts';
import { checkBrand, contrast, darkVariant, readableOn } from '../src/lib/branding.ts';
import { decryptSecret, encryptSecret } from '../src/lib/server/crypto.ts';
import { formatDate } from '../src/lib/format.ts';

describe('settings', () => {
	it('defaults match the design plan', () => {
		expect(settingDefaults.regional).toMatchObject({ units: 'metric', dateFormat: 'YYYY-MM-DD', timeZone: 'Australia/Sydney', currency: 'AUD', uploadLimitMb: 100 });
		expect(settingDefaults.numbering.objectPrefix).toBe('OBJ-');
		expect(settingDefaults.features).toMatchObject({ publicWebsite: false, openApi: false, builtSiteDownload: false, autoPublish: 'off' });
		expect(settingDefaults.records.defaultVisibility).toBe('private');
	});
	it('merges stored values over defaults and drops unknown keys', () => {
		const m = mergeSetting('mediaSizes', { thumb: { longEdge: 300 }, bogus: 1 });
		expect(m.thumb).toEqual({ longEdge: 300, format: 'webp' });
		expect(m.medium.longEdge).toBe(800);
		expect('bogus' in m).toBe(false);
		expect(mergeSetting('regional', null)).toEqual(settingDefaults.regional);
	});
});

describe('secret encryption', () => {
	it('round trips and fails with the wrong key', () => {
		const enc = encryptSecret('smtp-pass', 'key-1');
		expect(enc).not.toContain('smtp-pass');
		expect(decryptSecret(enc, 'key-1')).toBe('smtp-pass');
		expect(() => decryptSecret(enc, 'key-2')).toThrow();
	});
});

describe('branding colours', () => {
	it('picks readable text and a dark mode accent', () => {
		expect(readableOn('#1E4D5C')).toBe('#ffffff');
		expect(readableOn('#F5E050')).toBe('#0a0a0a');
		expect(contrast(darkVariant('#1D6A85'), '#0a0a0a')).toBeGreaterThanOrEqual(4.5);
		expect(checkBrand('#1E4D5C', '#1D6A85').ok).toBe(true);
		expect(checkBrand('#1E4D5C', '#FFFF66').ok).toBe(false);
	});
});

describe('date format', () => {
	it('follows the configured format and time zone', () => {
		const d = new Date('2026-12-02T20:30:00Z'); // 3 Dec in Sydney
		expect(formatDate(d, 'YYYY-MM-DD', 'Australia/Sydney')).toBe('2026-12-03');
		expect(formatDate(d, 'DD/MM/YYYY', 'Australia/Sydney')).toBe('03/12/2026');
		expect(formatDate(d, 'D MMM YYYY', 'UTC')).toBe('2 Dec 2026');
	});
});
