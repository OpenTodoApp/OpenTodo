package app.opentodo

import org.junit.Assert.assertTrue
import org.junit.Test

/** Unit tests for the Android sync diagnostics sheet script. */
class SyncDiagnosticsTest {
    @Test fun scriptIncludesPopoverSheetCopyRetryCloseAndDeferralGuard() {
        val js = SyncDiagnostics.script(
            appVersion = "1.16.0-debug",
            copyLabel = "Copy",
            copiedLabel = "Copied",
            retryLabel = "Retry",
            closeLabel = "Close",
        )
        assertTrue(js.contains("[data-sync-status]"))
        assertTrue(js.contains("data-sync-popover-capable"))
        assertTrue(js.contains("/api/v1/sync"))
        assertTrue(js.contains("copyText"))
        assertTrue(js.contains("heldOps"))
        assertTrue(js.contains("rounded-t-popover"))
        assertTrue(js.contains("\"Copy\""))
        assertTrue(js.contains("\"Copied\""))
        assertTrue(js.contains("\"Retry\""))
        assertTrue(js.contains("\"Close\""))
    }
}
