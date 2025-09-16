async function getActiveTab() {
	const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
	return tab;
}

function isEligibleUrl(url) {
	return /^https?:\/\//i.test(url || '');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function sendMessageSafe(tabId, message) {
	try {
		await chrome.tabs.sendMessage(tabId, message);
		return true;
	} catch (_) {
		return false;
	}
}

async function injectContentIfMissing(tabId) {
	try {
		await chrome.scripting.executeScript({ target: { tabId }, files: ['content/content.js'] });
		await chrome.scripting.insertCSS({ target: { tabId }, files: ['content/content.css'] });
		return true;
	} catch (_) {
		return false;
	}
}

async function ensureOverlay(tabId, tries = 5) {
	for (let i = 0; i < tries; i++) {
		let exists = false;
		try {
			const [{ result }] = await chrome.scripting.executeScript({
				target: { tabId },
				func: () => !!document.getElementById('ai-assistant-overlay')
			});
			exists = !!result;
		} catch (_) {
			exists = false;
		}
		if (exists) return true;
		const ok = await sendMessageSafe(tabId, { type: 'assistant:toggle' });
		if (!ok && i === 0) {
			await injectContentIfMissing(tabId);
		}
		await sleep(150);
	}
	return false;
}

document.getElementById('toggle').addEventListener('click', async () => {
	const tab = await getActiveTab();
	if (!tab?.id) return;
	if (!isEligibleUrl(tab.url)) {
		alert('This page does not allow content scripts. Open a regular website and try again.');
		return;
	}
	const ok = await sendMessageSafe(tab.id, { type: 'assistant:toggle' });
	if (!ok) {
		await injectContentIfMissing(tab.id);
		await sendMessageSafe(tab.id, { type: 'assistant:toggle' });
	}
});

// removed openOptions handler

document.getElementById('quick').addEventListener('keydown', async (e) => {
	if (e.key === 'Enter') {
		const text = e.currentTarget.value.trim();
		if (!text) return;
		const tab = await getActiveTab();
		if (!tab?.id) return;
		if (!isEligibleUrl(tab.url)) {
			alert('This page does not allow content scripts. Open a regular website and try again.');
			return;
		}
		const ok = await ensureOverlay(tab.id, 8);
		if (!ok) {
			alert('Could not open the assistant on this page. Try reloading the page.');
			return;
		}
		try {
			await chrome.scripting.executeScript({
				target: { tabId: tab.id },
				func: (text) => {
					const root = document.getElementById('ai-assistant-overlay');
					if (!root) return;
					const textarea = root.querySelector('.composer textarea');
					const sendBtn = root.querySelector('.composer button.send-btn');
					if (textarea && sendBtn) {
						textarea.value = text;
						sendBtn.click();
					}
				},
				args: [text]
			});
		} catch (_) {
			// ignore; likely restricted page
		}
		e.currentTarget.value = '';
	}
});
