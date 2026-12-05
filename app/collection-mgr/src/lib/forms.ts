/**
 * Form helpers for the staff app's progressive enhancement (SvelteKit `use:enhance`).
 */

import type { SubmitFunction } from '$app/forms';
import { toast } from 'svelte-sonner';

/**
 * Standard progressive enhancement for settings forms: show a toast with the
 * action's `ok` or `error` message and keep what the user typed.
 */
export function withToast(opts: { onSuccess?: (data: Record<string, unknown> | undefined) => void; setBusy?: (b: boolean) => void } = {}): SubmitFunction {
	return () => {
		opts.setBusy?.(true);
		return async ({ result, update }) => {
			opts.setBusy?.(false);
			if (result.type === 'success') {
				const msg = (result.data as { ok?: string } | undefined)?.ok;
				if (msg) toast.success(msg);
				opts.onSuccess?.(result.data as Record<string, unknown> | undefined);
			} else if (result.type === 'failure') {
				toast.error((result.data as { error?: string } | undefined)?.error ?? 'That did not work.');
			} else if (result.type === 'error') {
				toast.error('Something went wrong on the server.');
			}
			// Stay on this address (for example ?tab=media) rather than the action's own URL.
			await update({ reset: false, navigate: false });
		};
	};
}
