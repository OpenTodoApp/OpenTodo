// Firefox's sidebar with no server yet (OpenSpec change extension-sidebar): asks
// for the server's address. Once one is saved, the background script points the
// sidebar at the app on that server; this page does the same if it is shown first.
import { sidebarPanel } from './share-url.js'

const ext = globalThis.browser ?? globalThis.chrome

for (const el of document.querySelectorAll('[data-i18n]')) {
  const text = ext.i18n.getMessage(el.dataset.i18n)
  if (text) el.textContent = text
}
document.documentElement.lang = ext.i18n.getUILanguage?.() || 'en'

document.getElementById('options').addEventListener('click', () => void ext.runtime.openOptionsPage())

async function follow(server) {
  const panel = sidebarPanel(server)
  if (panel) await ext.sidebarAction.setPanel({ panel })
}
const { server } = await ext.storage.sync.get('server')
await follow(server)
ext.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.server) void follow(changes.server.newValue)
})
