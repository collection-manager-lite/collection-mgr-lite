/**
 * cml-recover: print a one time sign in code when nobody can sign in
 * (for example because email has stopped working).
 *
 *   docker exec -it collection-mgr cml-recover admin@example.org
 *   docker exec -it collection-mgr cml-recover someone@example.org --make-admin
 *
 * Talks to the running app on localhost with the internal token.
 */
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith('--'));
const makeAdmin = args.includes('--make-admin');

if (!email) {
	console.log('Usage: cml-recover <email> [--make-admin]');
	console.log('Prints a one time sign in code for that user. --make-admin also makes the user an active Admin.');
	process.exit(1);
}

let token = process.env.INTERNAL_TOKEN;
if (!token) {
	try {
		token = readFileSync('/data/secrets/internal_token', 'utf8').trim();
	} catch {
		console.error('Could not read the internal token. Run this inside the container.');
		process.exit(1);
	}
}

const port = process.env.PORT || '3000';
const res = await fetch(`http://127.0.0.1:${port}/internal/recovery`, {
	method: 'POST',
	headers: { 'content-type': 'application/json', 'x-internal-token': token },
	body: JSON.stringify({ email, makeAdmin })
}).catch((err) => {
	console.error(`Could not reach the app on port ${port}: ${err.message}`);
	process.exit(1);
});

const data = (await res.json()) as { code?: string; minutes?: number; error?: string; admins?: { email: string; active: boolean }[] };
if (!res.ok || !data.code) {
	console.error(data.error ?? `Failed (${res.status})`);
	if (data.admins?.length) {
		console.error('Admins on this system:');
		for (const a of data.admins) console.error(`  ${a.email}${a.active ? '' : ' (inactive)'}`);
	}
	process.exit(1);
}
console.log(`\nOne time sign in code for ${email}:\n\n    ${data.code}\n\nOn the sign in page, enter this email and choose "I already have a code" (or open /admin/signin?step=code&email=${encodeURIComponent(email)}).\nThe code expires in ${data.minutes} minutes. Asking for a new code by email replaces it.\n`);
