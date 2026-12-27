// The Outlook add-in's command (OpenSpec change outlook-add-in D2): read the
// open message's subject, sender and id, and open this server's capture screen
// in an Outlook dialog. The message body is never read; nothing is sent to the
// server until the person saves on the capture screen.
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

// The capture screen's address on this server (share-capture "Capture screen").
function captureUrl(item) {
  const q = new URLSearchParams()
  q.set('title', item.subject || '')
  const from = sender(item)
  if (from) q.set('text', 'From: ' + from)
  const link = messageLink(item)
  if (link) q.set('url', link)
  q.set('via', 'outlook')
  return location.origin + '/share?' + q.toString()
}

function addToOpenTodo(event) {
  const url = captureUrl(Office.context.mailbox.item)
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
  Office.context.ui.displayDialogAsync(url, { height: 70, width: 45 }, (result) => {
    if (result.status !== Office.AsyncResultStatus.Succeeded) {
      fallback()
      return
    }
    const dialog = result.value
    // The capture screen ends on /outlook/done.html, which says it is done.
    dialog.addEventHandler(Office.EventType.DialogMessageReceived, () => {
      dialog.close()
      finish()
    })
    // Closed with its own X.
    dialog.addEventHandler(Office.EventType.DialogEventReceived, finish)
  })
}

Office.onReady(() => {
  Office.actions.associate('addToOpenTodo', addToOpenTodo)
})
