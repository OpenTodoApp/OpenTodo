## Decision

Bar compaction follows the existing scroll state. Add button visibility follows whether the screen offers it, so the compact tab bar still reserves its space. The web shell keeps the existing safe-area inset and end-of-list clearance for the button. The Android native frame renders its add button alongside the icons and keeps the existing `addTask` routing to the native sheet or the page.

This uses the current button, scroll hook and bridge fields. The bar still restores its labels on upward scroll, at the end of the content or after the usual pause.
