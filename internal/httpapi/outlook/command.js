// The Outlook add-in's command (OpenSpec change outlook-add-in D2): read the
// open message's subject, sender, id and plain text, and open this server's
// capture screen in an Outlook dialog. The text goes to the dialog by Outlook's
// own messaging, never in an address (D6); the capture screen adds it only when
// its switch is on. Nothing is sent to the server until the person saves.
'use strict'

// The Outlook on the web address of a message, from its REST id.
function messageLink(item) {
  const box = Office.context.mailbox
  if (!item.itemId || typeof box.convertToRestId !== 'function') return ''
  let id
  try {
    id = box.convertToRestId(item.itemId, Office.MailboxEnums.RestVersion.v2_0)
  } catch {
    return ''
  }
  const profile = box.userProfile || {}
  const host = profile.accountType === 'consumer' ? 'outlook.live.com' : 'outlook.office.com'
  return 'https://' + host + '/mail/deeplink/read/' + encodeURIComponent(id)
}

function sender(item) {
  const from = item.from
  if (!from || !from.emailAddress) return ''
  return from.displayName && from.displayName !== from.emailAddress
    ? from.displayName + ' <' + from.emailAddress + '>'
    : from.emailAddress
}

// The longest text handed over, as the capture screen's limit (TEXT_MAX).
const BODY_MAX = 16 * 1024

// The capture screen's address on this server (share-capture "Capture screen"),
// through open.html, which takes the text over before going to /share.
function captureUrl(item) {
  const q = new URLSearchParams()
  q.set('title', item.subject || '')
  const from = sender(item)
  if (from) q.set('text', 'From: ' + from)
  const link = messageLink(item)
  if (link) q.set('url', link)
  q.set('via', 'outlook')
  return location.origin + '/outlook/open.html?' + q.toString()
}

// The message's plain text, cut to BODY_MAX; '' when Outlook cannot give it.
function readBody(item, done) {
  if (!item.body || typeof item.body.getAsync !== 'function') {
    done('')
    return
  }
  try {
    item.body.getAsync(Office.CoercionType.Text, (r) => {
      const text = r.status === Office.AsyncResultStatus.Succeeded && typeof r.value === 'string' ? r.value.trim() : ''
      done(text.length > BODY_MAX ? text.slice(0, BODY_MAX) : text)
    })
  } catch {
    done('')
  }
}

function addToOpenTodo(event) {
  const item = Office.context.mailbox.item
  const url = captureUrl(item)
  let finished = false
  const finish = () => {
    if (!finished) {
      finished = true
      event.completed()
    }
  }
  const fallback = () => {
    try {
      Office.context.ui.openBrowserWindow(url)
    } catch {
      // Nothing else can open it.
    }
    finish()
  }
  if (!Office.context.ui || typeof Office.context.ui.displayDialogAsync !== 'function') {
    fallback()
    return
  }
  readBody(item, (body) => {
    Office.context.ui.displayDialogAsync(url, { height: 70, width: 45 }, (result) => {
      if (result.status !== Office.AsyncResultStatus.Succeeded) {
        fallback()
        return
      }
      const dialog = result.value
      dialog.addEventHandler(Office.EventType.DialogMessageReceived, (arg) => {
        // open.html is ready for the text (D6); only a page of this server is answered.
        if (arg.message === 'ready') {
          if (arg.origin && arg.origin !== location.origin) return
          try {
            dialog.messageChild(JSON.stringify({ body }), { targetOrigin: location.origin })
          } catch {
            // Without messageChild, open.html goes on alone after a moment, without the text.
          }
          return
        }
        // The capture screen ends on /outlook/done.html, which says it is done.
        dialog.close()
        finish()
      })
      // Closed with its own X.
      dialog.addEventHandler(Office.EventType.DialogEventReceived, finish)
    })
  })
}

Office.onReady(() => {
  Office.actions.associate('addToOpenTodo', addToOpenTodo)
})
