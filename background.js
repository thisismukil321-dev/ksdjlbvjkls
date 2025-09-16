// MV3 service worker (module)

chrome.runtime.onInstalled.addListener(() => {
	console.log('AI Assistant Bot installed');
});

// Listen for keyboard command to toggle overlay
chrome.commands.onCommand.addListener(async (command) => {
	if (command === 'toggle-assistant-overlay') {
		const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
		if (tab?.id) {
			chrome.tabs.sendMessage(tab.id, { type: 'assistant:toggle' });
		}
	}
});

async function getSettings() {
	const { apiKey, apiBaseUrl, model } = await chrome.storage.sync.get({
		apiKey: '',
		apiBaseUrl: 'https://api.openai.com',
		model: 'gpt-4o-mini'
	});
	return { apiKey, apiBaseUrl, model };
}

async function callAI({ messages, systemPrompt }) {
	const { apiKey, apiBaseUrl, model } = await getSettings();
	if (!apiKey) {
		throw new Error('Missing API key. Set it in the extension options.');
	}
	const url = `${apiBaseUrl.replace(/\/$/, '')}/v1/chat/completions`;
	const body = {
		model,
		messages: [
			...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []),
			...messages
		],
		temperature: 0.2
	};
	const res = await fetch(url, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			'Authorization': `Bearer ${apiKey}`
		},
		body: JSON.stringify(body)
	});
	if (!res.ok) {
		const text = await res.text();
		throw new Error(`AI API error ${res.status}: ${text}`);
	}
	const data = await res.json();
	const content = data?.choices?.[0]?.message?.content || '';
	return content;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
	if (message?.type === 'ai:complete') {
		(async () => {
			try {
				const answer = await callAI({ messages: message.messages, systemPrompt: message.systemPrompt });
				sendResponse({ ok: true, answer });
			} catch (error) {
				const msg = String(error?.message || error);
				if (msg.includes('Missing API key')) {
					chrome.runtime.openOptionsPage();
				}
				console.error(error);
				sendResponse({ ok: false, error: msg });
			}
		})();
		return true; // keep the message channel open for async reply
	}
});
