import { describe, expect, it } from 'vitest';
import { isOwnAvatarPath } from '../src/lib/avatar.ts';
import { authHttpAllowed, isAuthPath } from '../src/lib/server/auth-paths.ts';
import { jsonForScript } from '../../website/src/lib/json-ld.ts';

// Regression tests for docs/SECURITY-REVIEW.md, H1 and H2 (the Team, 5 December 2026).

describe('H1: JSON-LD on public pages cannot end its script block', () => {
	const evil = { name: 'Towel</script><script>alert(1)</script>', note: 'a & b > c \u2028 d' };
	it('writes no < or > or raw line separators', () => {
		const out = jsonForScript(evil);
		expect(out).not.toMatch(/[<>\u2028\u2029]/);
		expect(out.toLowerCase()).not.toContain('</script');
	});
	it('still parses back to the same data', () => {
		expect(JSON.parse(jsonForScript(evil))).toEqual(evil);
	});
});

describe('H2: profile picture paths', () => {
	const id = 'AbC123_x-Y';
	it('accepts only the picture the app made for that person', () => {
		expect(isOwnAvatarPath(id, `avatars/${id}-0123456789ab.webp`)).toBe(true);
	});
	it.each([
		null,
		'',
		'originals/1/precious.jpg',
		`avatars/someoneelse-0123456789ab.webp`,
		`avatars/${id}-0123456789ab.webp/../../originals/1/a.jpg`,
		`avatars/${id}-0123456789ab.jpg`,
		`../avatars/${id}-0123456789ab.webp`,
		`avatars/${id}-0123456789ab.webp\n`
	])('refuses %j', (p) => {
		expect(isOwnAvatarPath(id, p)).toBe(false);
	});
});

describe('H2: the sign in library web endpoints stay closed', () => {
	it.each(['/api/auth', '/api/auth/update-user', '/api/auth/get-session', '/api/AUTH/update-user', '/api/auth%2Fupdate-user', '/api/auth/email-otp/send-verification-otp', '/api/auth/sign-in/email-otp'])(
		'%s is an auth path and is not allowed',
		(p) => {
			expect(isAuthPath(p)).toBe(true);
			expect(authHttpAllowed(p)).toBe(false);
		}
	);
	it('leaves other addresses alone', () => {
		expect(isAuthPath('/api/v1/objects')).toBe(false);
		expect(isAuthPath('/api/roster-feed/abc.ics')).toBe(false);
	});
});
