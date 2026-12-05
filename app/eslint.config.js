/**
 * ESLint configuration for the code documentation standard (CONTRIBUTING.md, Code documentation).
 *
 * Purpose: keep the code base readable for new developers by failing `npm run lint` when
 * documentation is missing, the same way the help check fails the build when help is missing.
 *
 * Logic:
 * 1. Every TypeScript module in the staff app, the db package, the website library and the
 *    scripts must open with a block comment (the module header: purpose, logic, links). This is
 *    the small local rule `docs/module-header` below.
 * 2. Every exported function and class outside the route files must have a TSDoc comment
 *    (`jsdoc/require-jsdoc` with publicOnly). Route files are covered by their module header,
 *    because their exports (`load`, `actions`, `GET`) are SvelteKit conventions.
 * 3. TSDoc that is written must be well formed: known tags, parameter names that match, and no
 *    types in braces (TypeScript already holds the types).
 *
 * Only documentation rules are switched on here, so lint never fights the type checker.
 * Generated shadcn-svelte components in `components/ui` are left out (the Team, 5 December 2026).
 */
import jsdoc from 'eslint-plugin-jsdoc';
import tseslint from 'typescript-eslint';

/** Local rule: the first thing in the file (after any shebang) must be a block comment. */
const moduleHeader = {
	meta: {
		type: 'suggestion',
		docs: { description: 'Require a module header comment (purpose and logic) at the top of each file' },
		schema: [],
		messages: {
			missing:
				'Start this module with a /** ... */ header that says its purpose and main logic (see CONTRIBUTING.md, Code documentation).'
		}
	},
	create(context) {
		return {
			Program(node) {
				const source = context.sourceCode;
				const first = source.getAllComments()[0];
				const firstToken = source.getFirstToken(node);
				const ok =
					first &&
					first.type === 'Block' &&
					first.value.startsWith('*') &&
					(!firstToken || first.range[1] <= firstToken.range[0]);
				if (!ok) context.report({ loc: { line: 1, column: 0 }, messageId: 'missing' });
			}
		};
	}
};

const docsPlugin = { rules: { 'module-header': moduleHeader } };

const tsFiles = [
	'collection-mgr/src/**/*.ts',
	'collection-mgr/scripts/**/*.ts',
	'packages/db/src/**/*.ts',
	'website/src/lib/**/*.ts'
];

export default [
	{ linterOptions: { reportUnusedDisableDirectives: 'off' } },
	{
		ignores: [
			'**/node_modules/**',
			'**/build/**',
			'**/dist/**',
			'**/.svelte-kit/**',
			'**/.astro/**',
			'product-site/**',
			'collection-mgr/src/lib/components/ui/**',
			'**/*.d.ts'
		]
	},
	{
		files: tsFiles,
		languageOptions: { parser: tseslint.parser, ecmaVersion: 'latest', sourceType: 'module' },
		// typescript-eslint is registered (no rules on) so existing eslint-disable comments resolve.
		plugins: { jsdoc, docs: docsPlugin, '@typescript-eslint': tseslint.plugin },
		settings: { jsdoc: { mode: 'typescript' } },
		rules: {
			'docs/module-header': 'error',
			'jsdoc/check-alignment': 'error',
			'jsdoc/check-param-names': ['error', { checkDestructured: false }],
			'jsdoc/check-tag-names': ['error', { definedTags: ['remarks', 'see'] }],
			'jsdoc/no-types': 'error',
			'jsdoc/require-jsdoc': [
				'error',
				{
					publicOnly: true,
					require: {
						FunctionDeclaration: true,
						ArrowFunctionExpression: true,
						FunctionExpression: true,
						ClassDeclaration: true
					},
					checkConstructors: false
				}
			]
		}
	},
	{
		// Route exports are SvelteKit conventions; the module header documents them.
		files: ['collection-mgr/src/routes/**/*.ts'],
		rules: { 'jsdoc/require-jsdoc': 'off' }
	},
	{
		// Tests document themselves through their describe and it names.
		files: ['collection-mgr/tests/**/*.ts'],
		languageOptions: { parser: tseslint.parser, ecmaVersion: 'latest', sourceType: 'module' },
		plugins: { jsdoc, '@typescript-eslint': tseslint.plugin },
		rules: { 'jsdoc/check-alignment': 'error', 'jsdoc/no-types': 'error' }
	}
];
