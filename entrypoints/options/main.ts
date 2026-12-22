import {
	ACTIVATION_DISABLE_MESSAGE,
	ACTIVATION_ENABLE_MESSAGE,
	ACTIVATION_GET_MESSAGE,
	ACTIVATION_STATUS_MESSAGE,
	isActivationResponse,
	type ActivationCommand,
} from '../../src/activation/protocol';
import {ACTIVATION_STORAGE_KEY} from '../../src/activation/state';
const ACTIVATION_ERROR_MESSAGE =
	'Arivuno could not update its local activation. Try again.';
const card = requireElement<HTMLElement>('manage-card');
const status = requireElement<HTMLParagraphElement>('status');
const error = requireElement<HTMLParagraphElement>('error');
const offActions = requireElement<HTMLDivElement>('off-actions');
const onActions = requireElement<HTMLDivElement>('on-actions');
const reloadNote = requireElement<HTMLParagraphElement>('reload-note');
const enableButton = requireElement<HTMLButtonElement>('enable-button');
const notNowButton = requireElement<HTMLButtonElement>('not-now-button');
const disableButton = requireElement<HTMLButtonElement>('disable-button');
const retryButton = requireElement<HTMLButtonElement>('retry-button');
const openYoutube = requireElement<HTMLAnchorElement>('open-youtube');
const buttons = [enableButton, notNowButton, disableButton, retryButton];
const themeToggle = requireElement<HTMLButtonElement>('theme-toggle');
let stateRevision = 0;
initializeTheme();
retryButton.addEventListener('click', () => {
	void sendActivationCommand(ACTIVATION_GET_MESSAGE);
});
enableButton.addEventListener('click', () => {
	void sendActivationCommand(ACTIVATION_ENABLE_MESSAGE);
});
disableButton.addEventListener('click', () => {
	void sendActivationCommand(ACTIVATION_DISABLE_MESSAGE);
});
notNowButton.addEventListener('click', () => {
	window.close();
});
browser.storage.onChanged.addListener((changes, areaName) => {
	const change = changes[ACTIVATION_STORAGE_KEY];

	if (areaName === 'local' && change !== undefined) {
		// Repair can clear and restore the flag. Only the queued result is final.
		status.textContent = 'Checking local activation…';
		offActions.hidden = true;
		onActions.hidden = true;
		reloadNote.hidden = true;
		void sendActivationCommand(ACTIVATION_STATUS_MESSAGE);
	}
});

void sendActivationCommand(ACTIVATION_GET_MESSAGE);

async function sendActivationCommand(
	type: ActivationCommand['type'],
): Promise<void> {
	stateRevision += 1;
	const requestRevision = stateRevision;
	setBusy(true);
	clearError();

	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		const response: unknown = await Promise.race([
			browser.runtime.sendMessage({type}),
			new Promise<never>((_, reject) => {
				timer = setTimeout(
					() => reject(new Error(ACTIVATION_ERROR_MESSAGE)),
					5_000,
				);
			}),
		]);
		if (stateRevision !== requestRevision) return;
		if (!isActivationResponse(response) || !response.ok) {
			throw new Error(ACTIVATION_ERROR_MESSAGE);
		}
		render(response.enabled);
	} catch {
		if (stateRevision !== requestRevision) return;
		render(null);
		showError(
			'Retry the status check or disable Arivuno. If this keeps happening, turn it off on your browser’s Extensions page.',
		);
	} finally {
		clearTimeout(timer);
		if (stateRevision === requestRevision) setBusy(false);
	}
}

function render(enabled: boolean | null): void {
	clearError();
	status.textContent =
		enabled === null
			? 'Arivuno activation status is unavailable.'
			: enabled
				? 'Arivuno is enabled.'
				: 'Arivuno is off. It does not inspect or change YouTube pages.';
	offActions.hidden = enabled !== false;
	onActions.hidden = enabled === false;
	retryButton.hidden = enabled !== null;
	openYoutube.hidden = enabled !== true;
	reloadNote.hidden = enabled !== true;
}

function setBusy(busy: boolean): void {
	card.setAttribute('aria-busy', String(busy));

	for (const button of buttons) {
		button.disabled = busy;
	}
}
function initializeTheme(): void {
	const storageKey = 'arivunoTheme';
	const apply = (dark: boolean): void => {
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
		themeToggle.setAttribute('aria-checked', String(dark));
	};
	try {
		apply(localStorage.getItem(storageKey) === 'dark');
	} catch {
		apply(false);
	}
	themeToggle.addEventListener('click', () => {
		const dark = themeToggle.getAttribute('aria-checked') !== 'true';
		apply(dark);
		const note = requireElement<HTMLParagraphElement>('theme-note');
		try {
			localStorage.setItem(storageKey, dark ? 'dark' : 'light');
			note.hidden = true;
		} catch {
			note.textContent =
				'The theme changed for this page, but the preference could not be saved.';
			note.hidden = false;
		}
	});
}

function clearError(): void {
	error.hidden = true;
	error.textContent = '';
}

function showError(message: string): void {
	error.textContent = message;
	error.hidden = false;
}

function requireElement<T extends HTMLElement>(id: string): T {
	const element = document.getElementById(id);

	if (element === null) {
		throw new Error(`Missing required element: #${id}`);
	}

	return element as T;
}
