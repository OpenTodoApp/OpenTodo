## Decision

This replaces the minimising behaviour in the app-shell "Phone navigation" requirement from phone-v2 D6. The web and native bars keep the full height, icons and labels while the content scrolls in either direction. The add button stays in its own space wherever the screen offers it.

The shell keeps measuring the available clearance for the last row and placing toasts above the bar. The Android frame keeps the existing addTask routing. The chrome bridge still carries the legacy minimised field for compatibility. The web app sends false and the native frame always renders the full bar.