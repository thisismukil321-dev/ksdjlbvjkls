(function() {
	const OVERLAY_ID = 'ai-assistant-overlay';
	const TOGGLE_ID = 'ai-assistant-toggle';

	let autoSpeak = false;
	let recognition = null;
	let isRecording = false;
	let includePage = false;
	let pageCharLimit = 4000;
	let actionMode = false;
	let chatOnly = false;
	let shopEnabled = false;
	let shopBudget = 0;
	let shopBrands = '';
	let shopSizes = '';
	let voiceLang = '';

	async function loadSettings() {
		try {
			const stored = await chrome.storage.sync.get({
				autoSpeak: false,
				includePage: false,
				pageCharLimit: 4000,
				autoActionMode: false,
				chatOnly: false,
				shopEnabled: false,
				shopBudget: 0,
				shopBrands: '',
				shopSizes: '',
				voiceLang: ''
			});
			autoSpeak = !!stored.autoSpeak;
			includePage = !!stored.includePage;
			pageCharLimit = Number(stored.pageCharLimit) || 4000;
			chatOnly = !!stored.chatOnly;
			actionMode = chatOnly ? false : !!stored.autoActionMode;
			shopEnabled = !!stored.shopEnabled;
			shopBudget = Number(stored.shopBudget) || 0;
			shopBrands = String(stored.shopBrands || '');
			shopSizes = String(stored.shopSizes || '');
			voiceLang = String(stored.voiceLang || '');
		} catch (_) {}
	}

	function ensureToggleButton() {
		if (document.getElementById(TOGGLE_ID)) return;
		const btn = document.createElement('button');
		btn.id = TOGGLE_ID;
		btn.textContent = 'AI';
		btn.title = 'Open AI Assistant (Alt+K)';
		btn.addEventListener('click', toggleOverlay);
		document.documentElement.appendChild(btn);
	}

	function supportsSTT() {
		return 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
	}

	function detectLangFromText(text) {
		const s = String(text || '');
		// Removed malformed latin-generic regex
		if (/[\u0B80-\u0BFF]/.test(s)) return 'ta-IN'; // Tamil
		if (/[\u0900-\u097F]/.test(s)) return 'hi-IN'; // Devanagari (Hindi)
		if (/[\u0600-\u06FF]/.test(s)) return 'ar-SA'; // Arabic
		if (/[\u4E00-\u9FFF]/.test(s)) return 'zh-CN'; // CJK Unified Ideographs
		if (/[\u3040-\u30FF]/.test(s)) return 'ja-JP'; // Japanese kana
		if (/[\u0400-\u04FF]/.test(s)) return 'ru-RU'; // Cyrillic
		return '';
	}

	function detectLangFromPage() {
		const attr = document.documentElement.getAttribute('lang') || document.documentElement.lang || '';
		if (attr) return attr;
		const sample = (document.title + ' ' + (document.querySelector('main,article')?.innerText || '')).slice(0, 4000);
		return detectLangFromText(sample) || navigator.language || 'en-US';
	}

	function resolveLangForRecognition() {
		return voiceLang || detectLangFromPage() || 'en-US';
	}

	function resolveLangForTTS(text) {
		return voiceLang || detectLangFromText(text) || detectLangFromPage() || 'en-US';
	}

	function getRecognition() {
		if (recognition) return recognition;
		const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
		if (!Ctor) return null;
		recognition = new Ctor();
		recognition.lang = resolveLangForRecognition();
		recognition.interimResults = false;
		recognition.maxAlternatives = 1;
		return recognition;
	}

	function speak(text) {
		if (!text) return;
		try {
			const utter = new SpeechSynthesisUtterance(text);
			utter.lang = resolveLangForTTS(text);
			window.speechSynthesis.cancel();
			window.speechSynthesis.speak(utter);
		} catch (e) {}
	}

	function extractPageText(maxOverride) {
		try {
			const candidate = document.querySelector('main, article') || document.body;
			let text = candidate ? candidate.innerText : document.body?.innerText || '';
			text = (text || '').replace(/\s+/g, ' ').trim();
			const MAX = typeof maxOverride === 'number' ? maxOverride : pageCharLimit;
			return text.length > MAX ? text.slice(0, MAX) + '…' : text;
		} catch (_) { return ''; }
	}

	function createOverlay() {
		if (document.getElementById(OVERLAY_ID)) return;
		const root = document.createElement('div');
		root.id = OVERLAY_ID;
		root.innerHTML = `
			<div class="container">
				<div class="header">
					<span>AI Assistant</span>
					<div class="controls">
						${chatOnly ? '' : '<button class="icon-btn action-toggle" title="Toggle action mode (let AI perform actions)">🤖</button>'}
						${chatOnly ? '' : '<button class="icon-btn page-toggle" title="Toggle include page content">📰</button>'}
						<button class="icon-btn speak-toggle" title="Toggle auto read aloud">🔊</button>
						<span class="ai-spinner" style="display:none; width:14px; height:14px; border:2px solid #93c5fd; border-top-color:#2563eb; border-radius:50%; animation: ai-spin 1s linear infinite;"></span>
						<button class="close-btn" aria-label="Close">×</button>
					</div>
				</div>
				<div class="messages" role="log"></div>
				<div class="composer">
					<textarea placeholder="Ask anything, or dictate with the mic... "></textarea>
					<button class="icon-btn mic-btn" title="Hold to record / Click to toggle">🎤</button>
					<button class="send-btn">Send</button>
				</div>
			</div>
		`;
		// Inject spinner keyframes once
		if (!document.getElementById('ai-assistant-style')) {
			const style = document.createElement('style');
			style.id = 'ai-assistant-style';
			style.textContent = '@keyframes ai-spin { from { transform: rotate(0deg);} to { transform: rotate(360deg);} }';
			document.documentElement.appendChild(style);
		}
		document.documentElement.appendChild(root);

		const closeBtn = root.querySelector('.close-btn');
		const speakToggle = root.querySelector('.speak-toggle');
		const pageToggle = root.querySelector('.page-toggle');
		const actionToggle = root.querySelector('.action-toggle');
		const spinner = root.querySelector('.ai-spinner');
		const micBtn = root.querySelector('.mic-btn');
		const sendBtn = root.querySelector('.send-btn');
		const textarea = root.querySelector('.composer textarea');
		const messagesEl = root.querySelector('.messages');

		function setBusy(b) { if (spinner) spinner.style.display = b ? 'inline-block' : 'none'; }

		speakToggle.classList.toggle('icon-active', autoSpeak);
		if (!chatOnly && pageToggle) pageToggle.classList.toggle('icon-active', includePage);
		if (!chatOnly && actionToggle) actionToggle.classList.toggle('icon-active', actionMode);

		function appendMessage(text, from) {
			const div = document.createElement('div');
			div.className = `message ${from === 'ai' ? 'from-ai' : 'from-user'}`;
			div.textContent = text;
			messagesEl.appendChild(div);
			messagesEl.scrollTop = messagesEl.scrollHeight;
		}

		function safeQuery(selector) {
			try {
				if (!selector || typeof selector !== 'string' || selector.length > 256) return null;
				return document.querySelector(selector);
			} catch (_) { return null; }
		}

		function findClickableByText(text) {
			try {
				const t = String(text || '').trim();
				if (!t) return null;
				const candidates = Array.from(document.querySelectorAll('button, a, [role="button"], input[type="submit"], input[type="button"]')).slice(0, 500);
				for (const el of candidates) {
					const label = (el.innerText || el.getAttribute('aria-label') || el.value || '').trim();
					if (!label) continue;
					if (label === t || label.toLowerCase() === t.toLowerCase() || label.toLowerCase().includes(t.toLowerCase())) return el;
				}
				return null;
			} catch (_) { return null; }
		}

		function parseContainsSelector(selector) {
			try {
				const m = selector.match(/:contains\((['\"])(.*?)\1\)/);
				if (!m) return null;
				return m[2];
			} catch (_) { return null; }
		}

		function extractJsonPlan(text) {
			let raw = String(text || '').trim();
			if (raw.startsWith('```')) {
				raw = raw.replace(/^```[a-zA-Z]*\s*/, '');
				raw = raw.replace(/```\s*$/, '');
			}
			const first = raw.indexOf('{');
			const last = raw.lastIndexOf('}');
			if (first >= 0 && last > first) raw = raw.slice(first, last + 1);
			return JSON.parse(raw);
		}

		async function executeActions(plan) {
			const actions = Array.isArray(plan?.actions) ? plan.actions.slice(0, 12) : [];
			if (!actions.length) return appendMessage('No executable actions found.', 'ai');
			setBusy(true);
			for (const action of actions) {
				try {
					switch (action.type) {
						case 'wait': {
							const ms = Math.min(8000, Math.max(0, Number(action.ms) || 0));
							await new Promise(r => setTimeout(r, ms));
							break;
						}
						case 'scroll': {
							if (action.to === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
							else if (action.to === 'bottom') window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
							else if (typeof action.by === 'number') window.scrollBy({ top: action.by, behavior: 'smooth' });
							break;
						}
						case 'click': {
							let target = null;
							if (action.selector) {
								const containsText = parseContainsSelector(action.selector);
								if (containsText) target = findClickableByText(containsText);
								if (!target) target = safeQuery(action.selector);
							}
							if (!target && action.text) target = findClickableByText(action.text);
							if (target) { target.focus && target.focus(); target.click(); }
							break;
						}
						case 'input': {
							const el = safeQuery(action.selector);
							if (el && 'value' in el) {
								el.focus && el.focus();
								el.value = String(action.text || '');
								el.dispatchEvent(new Event('input', { bubbles: true }));
								el.dispatchEvent(new Event('change', { bubbles: true }));
							}
							break;
						}
						case 'select': {
							const el = safeQuery(action.selector);
							if (el && el.tagName === 'SELECT' && typeof action.value === 'string') {
								el.value = action.value;
								el.dispatchEvent(new Event('input', { bubbles: true }));
								el.dispatchEvent(new Event('change', { bubbles: true }));
							}
							break;
						}
						case 'navigate': {
							const url = String(action.url || '');
							try {
								const u = new URL(url, location.href);
								if (u.origin === location.origin) location.href = u.toString();
							} catch (_) {}
							break;
						}
						case 'extract': {
							let el = null;
							if (action.selector) el = safeQuery(action.selector);
							if (!el && action.text) {
								const t = String(action.text).trim().toLowerCase();
								el = Array.from(document.querySelectorAll('h1,h2,h3,button,a,span,div,p,li,label')).find(n => (n.innerText||'').trim().toLowerCase().includes(t)) || null;
							}
							if (el) {
								const txt = (el.innerText || el.value || '').trim();
								if (txt) appendMessage('Extracted: ' + txt, 'ai');
							}
							break;
						}
						case 'clear': {
							const el = safeQuery(action.selector);
							if (el && 'value' in el) {
								el.focus && el.focus();
								el.value = '';
								el.dispatchEvent(new Event('input', { bubbles: true }));
								el.dispatchEvent(new Event('change', { bubbles: true }));
							}
							break;
						}
						case 'back': {
							try { history.back(); } catch (_) {}
							break;
						}
						default: break;
					}
				} catch (_) {}
			}
			setBusy(false);
			appendMessage('Done.', 'ai');
		}

		async function sendPrompt() {
			const content = textarea.value.trim();
			if (!content) return;
			appendMessage(content, 'user');
			textarea.value = '';
			const baseSystem = `You are a helpful, concise browser assistant. You can see the current page's URL and selected text. If user asks about the page, cite based on visible text only.`;
			const shoppingAddon = shopEnabled ? ` You are an Intelligent Personalized Shopping Assistant. Use the user's preferences to recommend, compare, and filter products on the current site. Respect budget (max price), favor preferred brands, and match sizes. When appropriate and with action_mode=true, produce a JSON action plan to search, filter, sort, and open product detail pages.` : '';
			const actionInstruction = ` When action_mode=true, respond ONLY with compact JSON: { "actions": [ { "type": "click"|"input"|"select"|"scroll"|"wait"|"navigate"|"extract"|"clear"|"back", "selector"?: string, "text"?: string, "label"?: string, "value"?: string, "by"?: number, "to"?: "top"|"bottom", "ms"?: number, "url"?: string } ] }. Prefer exact CSS selectors; if using jQuery :contains(x), also include a text field with x. If the user asks to search multiple items (comma- or newline-separated), generate a sequence of steps per item: clear the search field if needed, input the item, click search, wait for results, optionally sort/filter, extract key info (name + price), then proceed to the next item. Do NOT include any prose or code fences; output ONLY JSON.`;
			const systemPrompt = (baseSystem + shoppingAddon) + (actionMode ? actionInstruction : '');
			const selectedText = window.getSelection()?.toString() || '';
			const pageUrl = location.href;
			const title = document.title || '';
			const pageText = (!chatOnly && includePage) ? extractPageText() : '';
			const prefsBlock = shopEnabled ? `\nPreferences:\n- Budget: ${shopBudget || 'n/a'}\n- Brands: ${shopBrands || 'n/a'}\n- Sizes: ${shopSizes || 'n/a'}` : '';
			const contextBlock = (!chatOnly && includePage)
				? `URL: ${pageUrl}\nTitle: ${title}\nSelected: ${selectedText}\nPage: ${pageText}${prefsBlock}`
				: `URL: ${pageUrl}\nSelected: ${selectedText}${prefsBlock}`;
			const messages = [ { role: 'user', content: `${contextBlock}\n\nUser: ${content}` } ];
			if (actionMode) setBusy(true);
			try {
				const res = await chrome.runtime.sendMessage({ type: 'ai:complete', messages, systemPrompt });
				if (res?.ok) {
					const text = res.answer;
					if (!actionMode) {
						appendMessage(text, 'ai');
						if (autoSpeak) speak(text);
					} else {
						try { const plan = extractJsonPlan(text); await executeActions(plan); } 
						catch (_) {
							try { const userPlan = extractJsonPlan(content); await executeActions(userPlan); } 
							catch (_) { setBusy(false); appendMessage('Could not parse actions from AI response.', 'ai'); }
						}
					}
				} else {
					if (actionMode) setBusy(false);
					appendMessage(`Error: ${res?.error || 'Unknown error'}`, 'ai');
				}
			} catch (err) {
				if (actionMode) setBusy(false);
				appendMessage(`Error: ${err?.message || err}`, 'ai');
			}
		}

			// Bind UI events
			sendBtn.addEventListener('click', sendPrompt);
			textarea.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); sendPrompt(); } });
			closeBtn.addEventListener('click', () => root.remove());
			speakToggle.addEventListener('click', () => { autoSpeak = !autoSpeak; speakToggle.classList.toggle('icon-active', autoSpeak); chrome.storage.sync.set({ autoSpeak }).catch(() => {}); });
			if (!chatOnly && pageToggle) { pageToggle.addEventListener('click', () => { includePage = !includePage; pageToggle.classList.toggle('icon-active', includePage); chrome.storage.sync.set({ includePage }).catch(() => {}); }); }
			if (!chatOnly && actionToggle) { actionToggle.addEventListener('click', () => { actionMode = !actionMode; actionToggle.classList.toggle('icon-active', actionMode); }); }

			function startRec() {
				if (isRecording) return;
				const rec = getRecognition();
				if (!rec) { alert('Speech recognition not supported in this browser.'); return; }
				isRecording = true;
				micBtn.classList.add('recording');
				rec.onresult = (e) => { const transcript = e.results?.[0]?.[0]?.transcript || ''; if (transcript) { textarea.value = (textarea.value + ' ' + transcript).trim(); } };
				rec.onend = () => { isRecording = false; micBtn.classList.remove('recording'); };
				rec.onerror = () => { isRecording = false; micBtn.classList.remove('recording'); };
				rec.start();
			}

			function stopRec() { const rec = getRecognition(); try { rec && rec.stop(); } catch (_) {} }
			micBtn.addEventListener('mousedown', startRec);
			micBtn.addEventListener('mouseup', stopRec);
			micBtn.addEventListener('mouseleave', stopRec);
			micBtn.addEventListener('click', () => { if (!isRecording) startRec(); else stopRec(); });
		}

		function toggleOverlay() {
			const existing = document.getElementById(OVERLAY_ID);
			if (existing) { existing.remove(); return; }
			createOverlay();
		}

	function isShoppingSite() {
		try {
			const h = location.hostname.toLowerCase();
			return /amazon\./.test(h) || /flipkart\.com$/.test(h);
		} catch (_) { return false; }
	}

	chrome.runtime.onMessage.addListener((msg) => { if (msg?.type === 'assistant:toggle') { toggleOverlay(); } });

	loadSettings().finally(() => {
		ensureToggleButton();
		if (isShoppingSite()) {
			createOverlay();
		}
	});
})();
