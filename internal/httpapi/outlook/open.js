// The dialog's first page (outlook-add-in D6): take the message's text from the
// command through Outlook's messaging, keep it in this window's session storage
// for the capture screen, which reads and removes it, then go to /share with
// the same query. Without Outlook's messaging it goes on without the text.
'use strict'

const KEY = 'opentodo.outlookBody'
let gone = false
function go() {
  if (gone) return
  gone = true
  location.replace('/share' + location.search)
}

Office.onReady(() => {
  const ui = Office.context.ui
  if (!ui || typeof ui.addHandlerAsync !== 'function' || typeof ui.messageParent !== 'function') {
    go()
    return
  }
  const timer = setTimeout(go, 3000)
  ui.addHandlerAsync(Office.EventType.DialogParentMessageReceived, (arg) => {
    clearTimeout(timer)
    try {
      const m = JSON.parse(arg.message)
      if (m && typeof m.body === 'string' && m.body) sessionStorage.setItem(KEY, m.body)
    } catch {
      // Not ours: go on without the text.
    }
    go()
  }, (res) => {
    if (res.status !== Office.AsyncResultStatus.Succeeded) {
      clearTimeout(timer)
      go()
      return
    }
    try {
      ui.messageParent('ready', { targetOrigin: location.origin })
    } catch {
      clearTimeout(timer)
      go()
    }
  })
})
