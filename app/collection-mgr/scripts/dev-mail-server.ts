/**
 * A tiny local mail server for development and tests. It accepts any email on
 * port 2525 (no TLS, any username), prints it, and saves it under
 * .data/mail/. Point Settings, Email at host localhost, port 2525, security None.
 *
 *   npm run mail:dev
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SMTPServer } from 'smtp-server';

const port = Number(process.env.MAIL_PORT || 2525);
const dir = process.env.MAIL_DIR || join(process.cwd(), '.data', 'mail');
mkdirSync(dir, { recursive: true });

const server = new SMTPServer({
	authOptional: true,
	disabledCommands: ['STARTTLS'],
	onAuth(_auth, _session, cb) {
		cb(null, { user: 'dev' });
	},
	onData(stream, session, cb) {
		const chunks: Buffer[] = [];
		stream.on('data', (c: Buffer) => chunks.push(c));
		stream.on('end', () => {
			const raw = Buffer.concat(chunks).toString('utf8');
			const to = session.envelope.rcptTo.map((r) => r.address).join(', ');
			const subject = /^Subject: (.*)$/m.exec(raw)?.[1] ?? '';
			const file = join(dir, `${Date.now()}-${to.replace(/[^a-z0-9@.]/gi, '_')}.eml`);
			writeFileSync(file, raw);
			console.log(`[mail] to ${to}: ${subject}`);
			cb();
		});
	}
});

server.listen(port, () => console.log(`[mail] dev mail server on port ${port}, saving to ${dir}`));
