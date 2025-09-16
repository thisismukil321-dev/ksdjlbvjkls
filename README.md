## AI Assistant Browser Extension (Chrome MV3)

### Install (Developer Mode)
- Open Chrome → Extensions → Enable Developer mode
- Click "Load unpacked" → select this folder: `/Users/mukilvannan/Documents/my_projects/aibot`

### Configure
- Right-click extension icon → Options
- Paste your API key
- Optionally change API Base URL and Model

### Use
- Click the toolbar icon to open popup; press "Toggle Overlay"
- Or press Alt+K to toggle overlay on any page
- Type your question; it includes page URL and selected text as context

### Notes
- Keys are stored via `chrome.storage.sync`
- Calls default to `https://api.openai.com/v1/chat/completions` with `gpt-4o-mini`
- You can switch to a self-hosted endpoint by changing Base URL and Model in Options
