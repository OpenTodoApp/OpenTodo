import UserNotifications

/// The due reminders' notification (ios-push-relay D9): a push says only that something is
/// due, and this asks the user's own server what. iOS runs it even after a force quit. It
/// writes nothing and logs nothing.
final class NotificationService: UNNotificationServiceExtension {
    private let lock = NSLock()
    private var handler: ((UNNotificationContent) -> Void)?
    private var work: Task<Void, Never>?

    override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        lock.withLock { handler = contentHandler }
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
        finish(DueReminders.generic(silent: DueDelivery.load()?.silent == true))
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
