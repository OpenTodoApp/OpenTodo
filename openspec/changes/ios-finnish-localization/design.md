## Decisions

Use the existing `mobile/ios/Shared/Localizable.xcstrings` catalog for native app and widget strings, and add Finnish to the project's known regions through the localized App Shortcuts resource. The `%lld tasks` catalog key has English and Finnish `one` and `other` plural variants so the count and noun agree. App Shortcuts keep their existing `.strings` format.
