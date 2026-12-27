// The capture screen's last stop inside Outlook (outlook-add-in D3): tell the
// command to close the dialog. Outside a dialog (the browser fallback), go to
// the app.
'use strict'

Office.onReady(() => {
  try {
    Office.context.ui.messageParent('done')
  } catch {
    location.replace('/')
  }
})
