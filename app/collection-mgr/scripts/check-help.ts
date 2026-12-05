/**
 * Build check for in-app help (runs before every build and in the tests).
 *
 * Fails when:
 *  - a page (+page.svelte) does not declare a help topic with helpTopic="..."
 *  - a declared topic has no file in src/help/en/
 *  - a topic file is not used anywhere (orphaned), unless its front matter
 *    says `standalone: true` (for general topics such as the glossary)
 *  - a topic file has no title
 *  - a topic shows a screenshot, ![...](screen:name), that is not in
 *    static/admin/help-images/, or an image there is not shown by any topic
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

function walk(dir: string, out: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const p = join(dir, name);
		if (statSync(p).isDirectory()) walk(p, out);
		else out.push(p);
	}
	return out;
}

const TOPIC_RE = /helpTopic(?:=|:\s*)["']([a-z0-9-]+)["']/g;
const LINK_RE = /\]\(help:([a-z0-9-]+)\)/g;
const SCREEN_RE = /\]\(screen:([a-z0-9-]+)\)/g;

/**
 * Check every page and card's help topic, every topic file and every screenshot. Returns the problems found, empty when all is well.
 */
export function checkHelp(appRoot: string): string[] {
	const problems: string[] = [];
	const src = join(appRoot, 'src');
	const helpDir = join(src, 'help', 'en');
	const helpFiles = new Map(
		readdirSync(helpDir)
			.filter((f) => f.endsWith('.md'))
			.map((f) => [f.replace(/\.md$/, ''), readFileSync(join(helpDir, f), 'utf8')])
	);

	const used = new Set<string>();
	const code = walk(src).filter((f) => /\.(svelte|ts)$/.test(f));
	for (const file of code) {
		const text = readFileSync(file, 'utf8');
		const found = [...text.matchAll(TOPIC_RE)].map((m) => m[1]);
		found.forEach((t) => used.add(t));
		const rel = relative(appRoot, file);
		if (file.endsWith('+page.svelte') && found.length === 0) {
			problems.push(`${rel}: page has no help topic (add helpTopic="..." to its PageHeader)`);
		}
		for (const t of found) {
			if (!helpFiles.has(t)) problems.push(`${rel}: help topic "${t}" has no file src/help/en/${t}.md`);
		}
	}

	// Links between help topics count as use, and must point at real topics.
	for (const [id, text] of helpFiles) {
		for (const m of text.matchAll(LINK_RE)) {
			if (!helpFiles.has(m[1])) problems.push(`src/help/en/${id}.md: links to missing topic "${m[1]}"`);
		}
	}

	// Screenshots shown in help must exist, and every screenshot must be shown.
	const imageDir = join(appRoot, 'static', 'admin', 'help-images');
	const images = new Set(
		existsSync(imageDir) ? readdirSync(imageDir).filter((f) => f.endsWith('.webp')).map((f) => f.replace(/\.webp$/, '')) : []
	);
	const shown = new Set<string>();
	for (const [id, text] of helpFiles) {
		for (const m of text.matchAll(SCREEN_RE)) {
			shown.add(m[1]);
			if (!images.has(m[1])) problems.push(`src/help/en/${id}.md: shows missing screenshot static/admin/help-images/${m[1]}.webp`);
		}
	}
	for (const name of images) {
		if (!shown.has(name)) problems.push(`static/admin/help-images/${name}.webp: not shown by any help topic`);
	}

	for (const [id, text] of helpFiles) {
		const standalone = /^standalone:\s*true\s*$/m.test(text.split(/\n---/)[0] ?? '');
		if (!/^title:\s*\S/m.test(text)) problems.push(`src/help/en/${id}.md: missing "title:" in front matter`);
		if (!used.has(id) && !standalone) {
			problems.push(`src/help/en/${id}.md: orphaned topic (no page uses it; delete it or mark standalone: true)`);
		}
	}
	return problems;
}

if (import.meta.url === `file://${process.argv[1]}`) {
	const root = join(dirname(fileURLToPath(import.meta.url)), '..');
	const problems = checkHelp(root);
	if (problems.length) {
		console.error(`Help check failed (${problems.length}):\n  - ${problems.join('\n  - ')}`);
		process.exit(1);
	}
	console.log('Help check passed: every page has a help topic and no topic is orphaned.');
}
