import UserNotifications

/// The due reminders' notification (ios-push-relay D9), and a notice's (iphone-notices): a
/// push says only that something is due, or that something happened, and this asks the
/// user's own server what. iOS runs it even after a force quit. It
/// writes nothing and logs nothing.
final class NotificationService: UNNotificationServiceExtension {
    private let lock = NSLock()
    private var handler: ((UNNotificationContent) -> Void)?
    private var work: Task<Void, Never>?
    private var notice = false

    override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        lock.withLock { handler = contentHandler }
        // A notice (iphone-notices): something other than a reminder happened; ask what.
        if request.content.categoryIdentifier == DueNotices.categoryIdentifier {
            notice = true
            work = Task {
                guard let delivery = DueDelivery.load() else { return finish(DueNotices.generic()) }
                finish(DueNotices.content(await DueNotices.fetch(delivery), silent: delivery.silent))
            }
            return
        }
        work = Task {
            guard let delivery = DueDelivery.load() else { return finish(DueReminders.generic()) }
            let due = await DueReminders.fetch(delivery)
            let center = UNUserNotificationCenter.current()
            let delivered = await center.deliveredNotifications()
            let shown = delivered.map(DueReminders.shown)
            let pending = await center.pendingNotificationRequests()
            // Before the phone's own notifications go: on an encrypted account only they know the title.
            let fresh = DueReminders.named(DueReminders.fresh(due, shown: shown), pending: pending, shown: delivered.map(\.request))
            await DueReminders.withdrawLocal(fresh, shown: shown)
            finish(DueReminders.content(fresh, silent: delivery.silent))
        }
    }

    override func serviceExtensionTimeWillExpire() {
        work?.cancel()
        let silent = DueDelivery.load()?.silent == true
        finish(notice ? DueNotices.generic(silent: silent) : DueReminders.generic(silent: silent))
    }

    /// Hands the notification over, once.
    private func finish(_ content: UNNotificationContent) {
        let deliver = lock.withLock { () -> ((UNNotificationContent) -> Void)? in
            defer { handler = nil }
            return handler
        }
        deliver?(content)
    }
}
