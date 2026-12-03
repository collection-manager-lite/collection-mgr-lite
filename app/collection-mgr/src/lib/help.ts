import { marked } from 'marked';
import { parseHelp, type HelpTopic } from './help-parse';

/**
 * In-app help. Topics are Markdown files in src/help/en/<topic>.md, shipped
 * with the code so help changes travel with the feature. The folder is per
 * language so translations can be added later.
 *
 * Every page declares its topic with a `helpTopic="..."` attribute; the build
 * check (scripts/check-help.ts) fails when a topic is missing or orphaned.
 */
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

export function getHelp(id: string): HelpTopic | null {
	return topics[id] ?? null;
}

export function allHelp(): HelpTopic[] {
	return Object.values(topics).sort((a, b) => a.section.localeCompare(b.section) || a.order - b.order || a.title.localeCompare(b.title));
}

/** Help files are written by the project, so their Markdown is trusted. */
export function renderHelp(topic: HelpTopic): string {
	// Links between topics are written as (help:topic-id).
	const body = topic.body.replace(/\]\(help:([a-z0-9-]+)\)/g, '](/admin/help/$1)');
	return marked.parse(body, { async: false }) as string;
}
