import {enableArivuno, expect, test} from './fixtures';

for (const mode of ['refused', 'rejected', 'timeout'] as const) {
	test('initial activation recovery after ' + mode, async ({extension}) => {
		const page =
			mode === 'rejected'
				? await extension.waitForInstalledOptionsPage()
				: await enableArivuno(extension);
		await page.addInitScript((mode) => {
			const api = (
				globalThis as unknown as {
					chrome: {
						runtime: {
							sendMessage: (message: {type: string}) => Promise<unknown>;
						};
					};
				}
			).chrome.runtime;
			const send = api.sendMessage.bind(api);
			let first = true;
			api.sendMessage = async (message) => {
				if (first && message.type === 'arivuno:activation:get') {
					first = false;
					if (mode === 'refused')
						return {ok: false, message: 'internal failure'};
					if (mode === 'rejected') throw new Error('internal failure');
					return new Promise((resolve) => {
						setTimeout(() => resolve({ok: true, enabled: false}), 5600);
					});
				}
				return send(message);
			};
		}, mode);
		await page.reload();
		await expect(page.locator('#status')).toContainText('unavailable', {
			timeout: 8500,
		});
		await expect(page.locator('#error')).toBeVisible();
		await expect(page.locator('#error')).not.toContainText('internal failure');
		await expect(page.locator('#enable-button')).toBeHidden();
		await expect(page.locator('#open-youtube')).toBeHidden();
		await expect(page.locator('#disable-button')).toBeEnabled();
		if (mode === 'refused') {
			await page.locator('#disable-button').click();
			await expect(page.locator('#status')).toContainText('is off');
			expect(await extension.getActivationState()).toBeUndefined();
			return;
		}
		await page.locator('#retry-button').click();
		await expect(page.locator('#status')).toContainText(
			mode === 'timeout' ? 'is enabled' : 'is off',
		);
		await expect(page.locator('#error')).toBeHidden();
		await expect(page.locator('#retry-button')).toBeHidden();
		if (mode === 'timeout') {
			await page.waitForFunction(() => performance.now() > 5900);
			await expect(page.locator('#status')).toContainText('is enabled');
		} else {
			expect(await extension.getActivationState()).toBeUndefined();
		}
	});
}
