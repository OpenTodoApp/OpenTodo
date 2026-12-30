// Messages open in a web mail client (OpenSpec change extension-v2, design D5;
// share-capture "Mail message recognition"). The subject comes from the tab's
// title or, when the title has none, from the reading pane; the message id and
// permalink from the tab's address; the sender from the message header, read by
// one script on the user's click (readMailHeader, run through
// scripting.executeScript under activeTab). The body is never read, and the
// extension holds no permission for any mail host.

/** The clients: host match, title suffixes, id from the address, header selectors. */
export const MAIL_CLIENTS = [
  {
    provider: 'gmail',
    hosts: ['mail.google.com'],
    // "Boiler service quote - me@gmail.com - Gmail"; list views are "Inbox (3) - … - Gmail".
    // The account never holds " - "; the subject may.
    title: /^(.*) - (?:(?! - ).)+ - Gmail$/,
    // #inbox/FMfcgz…, #label/Work/FMfcgz…, #search/boiler/FMfcgz…: the last part is the conversation.
    id: (u) => {
      const parts = u.hash.replace(/^#/, '').split('/').filter(Boolean)
      return parts.length >= 2 ? decodeURIComponent(parts[parts.length - 1]) : ''
    },
  },
  {
    provider: 'outlook',
    // office.com and office365.com for the classic Outlook on the web, cloud.microsoft
    // for the new one Microsoft moved it to.
    hosts: ['outlook.office.com', 'outlook.office365.com', 'outlook.live.com', 'outlook.cloud.microsoft'],
    // "Invoice 42 - Jane Doe - Outlook" or "Invoice 42 - Outlook"; the list is "Mail - Jane Doe - Outlook".
    // A name like "Anne-Marie Dupont" holds a hyphen but never " - ".
    title: /^(.*?)(?: - (?:(?! - ).)+)? - Outlook$/,
    // /mail/inbox/id/AAQk…, /mail/id/AAQk…, /mail/deeplink/read/AAQk…
    id: (u) => {
      const m = u.pathname.match(/\/(?:id|read)\/([^/]+)/)
      return m ? decodeURIComponent(m[1]) : ''
    },
  },
]

/**
 * The selectors of the sender in an open message, per client; the first match
 * wins. When a client changes its page, a capture simply has no "From:" line and
 * the fixtures in testdata/mail fail: update this table then.
 *
 * `subject` is read only when the tab title carries no subject: the new Outlook
 * on the web keeps the list title ("Mail - <name> - Outlook") in the tab while a
 * message is open. Outlook anchors the thread's subject on `CONV_<id>_SUBJECT`
 * and each message on `MSG_<id>_SUBJECT`, with `MSG_<id>_FROM` for the sender;
 * those ids stay while every class name is a build hash.
 */
export const HEADER_SELECTORS = {
  gmail: { sender: ['h3.iw span[email]', 'span.gD[email]'], name: 'name', email: 'email' },
  outlook: {
    sender: [
      '[role="main"] [data-testid="SenderPersona"] span[title*="@"]',
      '[role="main"] span[title*="@"]',
      '[id$="_FROM"]',
    ],
    title: 'title',
    subject: [
      '[id^="CONV_"][id$="_SUBJECT"]',
      '[id$="_SUBJECT"]',
      '[role="main"] [role="heading"][aria-level="3"]',
      '[role="main"] h3',
      '[data-testid*="subject" i]',
    ],
  },
}

/** The client a tab address belongs to, or null. */
export function mailClientOf(url) {
  let u
  try {
    u = new URL(url)
  } catch {
    return null
  }
  return MAIL_CLIENTS.find((c) => c.hosts.includes(u.hostname.toLowerCase())) ?? null
}

/** "Acme Heating <quotes@acme.example>", or "" when neither part is known. */
export function senderLine(header) {
  const name = String(header?.name ?? '').trim()
  const email = String(header?.email ?? '').trim()
  if (name && email && name !== email) return `${name} <${email}>`
  return email || name
}

/** The list views' titles ("Mail", "Inbox (3)", "Posteingang", …): never a subject. */
const LIST_TITLE = /^(mail|inbox|posta in arrivo|posteingang|boîte de réception|bandeja de entrada|caixa de entrada)( \(\d+\))?$/i

/**
 * Recognise an open message from the tab: null for any other page, a list view or
 * a draft without an id. Otherwise {subject, from, origin}: the origin is
 * {kind: 'email', provider, id, url, title}; `from` is "" when the header could not be read.
 * `header.subject` (read from the reading pane) is the subject when the tab title
 * has none, as in the new Outlook on the web.
 */
export function recognizeMail({ url, title, header } = {}) {
  const client = mailClientOf(url)
  if (!client) return null
  const u = new URL(url)
  const id = client.id(u)
  if (!id) return null
  const m = String(title ?? '').match(client.title)
  let subject = (m?.[1] ?? '').trim()
  if (LIST_TITLE.test(subject)) subject = ''
  if (!subject) subject = String(header?.subject ?? '').replace(/\s+/g, ' ').trim()
  if (!subject) return null
  const origin = { kind: 'email', provider: client.provider, id: id.slice(0, 512), url, title: subject.slice(0, 500) }
  return { subject, from: senderLine(header), origin }
}

/**
 * Runs in the mail tab (serialised by scripting.executeScript): the sender and,
 * when the tab title carries no subject, the subject of the open message per the
 * selector table, or null. Reads the header only, never the message body.
 */
export function readMailHeader(selectors) {
  const out = { name: '', email: '', subject: '' }
  try {
    for (const sel of selectors.sender) {
      const all = document.querySelectorAll(sel)
      const el = all[all.length - 1]
      if (!el) continue
      if (selectors.email) {
        out.name = el.getAttribute(selectors.name) ?? el.textContent ?? ''
        out.email = el.getAttribute(selectors.email) ?? ''
        break
      }
      const t = el.getAttribute(selectors.title) ?? ''
      const m = t.match(/[^\s<>]+@[^\s<>]+/)
      out.name = (el.textContent ?? '').trim()
      out.email = m ? m[0] : ''
      break
    }
  } catch {
    // A page that changed its structure: no From line.
  }
  try {
    for (const sel of selectors.subject ?? []) {
      const all = document.querySelectorAll(sel)
      for (let i = all.length - 1; i >= 0; i--) {
        const s = (all[i].textContent ?? '').replace(/\s+/g, ' ').trim()
        // The regex is inline because this function is serialised: it cannot reach
        // for a module-level constant.
        if (!s || /^(from|van|de|von|da|от|to|aan|para|à|a)\s*:/i.test(s)) continue
        out.subject = s.slice(0, 500)
        break
      }
      if (out.subject) break
    }
  } catch {
    // No subject read: the tab title is used as before.
  }
  return out.name || out.email || out.subject ? out : null
}

/**
 * The message open in `tab`, or null: runs readMailHeader in the tab through
 * `ext.scripting.executeScript` (activeTab, on the user's click) and recognises
 * it. Shared by the popup and the background script (Clip to note).
 */
export async function mailOf(ext, tab) {
  const client = mailClientOf(tab?.url)
  if (!client) return null
  let header = null
  try {
    const [res] = await ext.scripting.executeScript({ target: { tabId: tab.id }, func: readMailHeader, args: [HEADER_SELECTORS[client.provider]] })
    header = res?.result ?? null
  } catch {
    header = null
  }
  return recognizeMail({ url: tab.url, title: tab.title, header })
}
