/**
 * In-app help. Topics are Markdown files in src/help/en/<topic>.md, shipped
 * with the code so help changes travel with the feature. The folder is per
 * language so translations can be added later.
 *
 * Every page declares its topic with a `helpTopic="..."` attribute; the build
 * check (scripts/check-help.ts) fails when a topic is missing or orphaned.
 */

import { marked } from 'marked';
import { parseHelp, type HelpTopic } from './help-parse';

const files = import.meta.glob('/src/help/en/*.md', { query: '?raw', import: 'default', eager: true }) as Record<
	string,
	string
>;

const topics: Record<string, HelpTopic> = {};
for (const [path, raw] of Object.entries(files)) {
	const id = path.split('/').pop()!.replace(/\.md$/, '');
	topics[id] = parseHelp(id, raw);
}

export type { HelpTopic };

/** One help topic by id, or null when there is no such topic. */
export function getHelp(id: string): HelpTopic | null {
	return topics[id] ?? null;
}

/** Every help topic, sorted by section, order and title (the Help centre list). */
export function allHelp(): HelpTopic[] {
	return Object.values(topics).sort((a, b) => a.section.localeCompare(b.section) || a.order - b.order || a.title.localeCompare(b.title));
}

/** Help files are written by the project, so their Markdown is trusted. */
export function renderHelp(topic: HelpTopic): string {
	// Links between topics are written as (help:topic-id) and screenshots as
	// ![Alt text](screen:name), for static/admin/help-images/name.webp.
	const body = topic.body
		.replace(/\]\(help:([a-z0-9-]+)\)/g, '](/admin/help/$1)')
		.replace(/\]\(screen:([a-z0-9-]+)\)/g, '](/admin/help-images/$1.webp)');
	const html = marked.parse(body, { async: false }) as string;
	// Screenshots load lazily and open full size in a new tab when pressed.
	return html.replace(
		/<img src="(\/admin\/help-images\/[a-z0-9-]+\.webp)"([^>]*)>/g,
		'<a href="$1" target="_blank" rel="noopener" class="help-screen"><img src="$1"$2 loading="lazy"></a>'
	);
}
