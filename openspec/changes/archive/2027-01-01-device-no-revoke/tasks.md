## 1. Devices do not sign out others

- [x] 1.1 Refuse a device's token on the nine revoke routes with 403 `device_refused`. Verify: `go test ./internal/httpapi -run TestDeviceCannotSignOutOthers`.
- [x] 1.2 The approval line for full access says "except your sign-in settings" again, in every catalog. Verify: `node scripts/i18n-check.mjs`.
