/**
 * Browser side hooks. After an update the old code files are gone, so a tab
 * left open asks for files that no longer exist. When that happens, load the
 * page again once to pick up the new version.
 */

const KEY = 'cml-reloaded-at';

function staleCode(err: unknown) {
	const msg = err instanceof Error ? err.message : String(err);
	return /dynamically imported module|Importing a module script failed|error loading dynamically imported module/i.test(msg);
}

/**
 * Reload the page once (at most every 10 seconds) when a stale code file fails to load after an update; otherwise pass the error on.
 */
export const handleError = ({ error }: { error: unknown }) => {
	if (staleCode(error)) {
		let last = 0;
		try {
			last = Number(sessionStorage.getItem(KEY)) || 0;
			sessionStorage.setItem(KEY, String(Date.now()));
		} catch {
			// Storage blocked: still reload, the guard below is best effort.
		}
		// At most one reload every 10 seconds, so a real fault cannot loop.
		if (Date.now() - last > 10_000) location.reload();
		return { message: 'A new version of the app is ready. Reloading.' };
	}
	console.error(error);
	return { message: 'Something went wrong.' };
};
