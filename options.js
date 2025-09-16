async function restore() {
	const { apiKey, apiBaseUrl, model, autoSpeak, includePage, pageCharLimit, autoActionMode, chatOnly, shopEnabled, shopBudget, shopBrands, shopSizes, voiceLang } = await chrome.storage.sync.get({
		apiKey: '',
		apiBaseUrl: 'https://api.openai.com',
		model: 'gpt-4o-mini',
		chatOnly: false,
		autoSpeak: false,
		includePage: false,
		pageCharLimit: 4000,
		autoActionMode: false,
		shopEnabled: false,
		shopBudget: 0,
		shopBrands: '',
		shopSizes: '',
		voiceLang: ''
	});
	document.getElementById('apiKey').value = apiKey || '';
	document.getElementById('apiBaseUrl').value = apiBaseUrl || 'https://api.openai.com';
	document.getElementById('model').value = model || 'gpt-4o-mini';
	document.getElementById('chatOnly').checked = !!chatOnly;
	document.getElementById('autoSpeak').checked = !!autoSpeak;
	document.getElementById('voiceLang').value = voiceLang || '';
	document.getElementById('includePage').checked = !!includePage;
	document.getElementById('pageCharLimit').value = pageCharLimit || 4000;
	document.getElementById('autoActionMode').checked = !!autoActionMode;
	document.getElementById('shopEnabled').checked = !!shopEnabled;
	document.getElementById('shopBudget').value = shopBudget || 0;
	document.getElementById('shopBrands').value = shopBrands || '';
	document.getElementById('shopSizes').value = shopSizes || '';
}

async function save() {
	const apiKey = document.getElementById('apiKey').value.trim();
	const apiBaseUrl = document.getElementById('apiBaseUrl').value.trim() || 'https://api.openai.com';
	const model = document.getElementById('model').value.trim() || 'gpt-4o-mini';
	const chatOnly = document.getElementById('chatOnly').checked;
	const autoSpeak = document.getElementById('autoSpeak').checked;
	const voiceLang = document.getElementById('voiceLang').value;
	const includePage = document.getElementById('includePage').checked;
	const pageCharLimit = Math.max(500, Number(document.getElementById('pageCharLimit').value) || 4000);
	const autoActionMode = document.getElementById('autoActionMode').checked;
	const shopEnabled = document.getElementById('shopEnabled').checked;
	const shopBudget = Math.max(0, Number(document.getElementById('shopBudget').value) || 0);
	const shopBrands = document.getElementById('shopBrands').value.trim();
	const shopSizes = document.getElementById('shopSizes').value.trim();
	await chrome.storage.sync.set({ apiKey, apiBaseUrl, model, chatOnly, autoSpeak, voiceLang, includePage, pageCharLimit, autoActionMode, shopEnabled, shopBudget, shopBrands, shopSizes });
	const status = document.getElementById('status');
	status.textContent = 'Saved ✓';
	status.className = 'small success';
	setTimeout(() => { status.textContent = ''; }, 1500);
}

document.getElementById('save').addEventListener('click', save);
restore();
