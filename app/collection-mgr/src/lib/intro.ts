/**
 * First visit intro tips (see intro-banner.svelte) are dismissed per browser.
 * This clears every dismissal and reloads, so the tips show again.
 */

/** Clear every dismissed intro tip in this browser and reload, so the tips show again. */
export function resetIntros() {
	try {
		Object.keys(localStorage)
			.filter((k) => k.startsWith('cml-intro-'))
			.forEach((k) => localStorage.removeItem(k));
	} catch {
		/* storage blocked: nothing to clear */
	}
	location.reload();
}
