## MODIFIED Requirements

### Requirement: Interface language preference
Each user SHALL have an interface language preference whose value is `system` or the code of a shipped language. It SHALL default to `system`, which means the first of the browser's preferred languages that is shipped, else English. A client SHALL treat an unknown or missing value as `system` and SHALL leave the stored value unchanged.

Chinese SHALL be resolved by script and region, not by the primary subtag alone. When Simplified Chinese is shipped, the tags `zh`, `zh-Hans`, `zh-CN` and `zh-SG`, and a `zh` tag whose script is `Hans`, SHALL resolve to `zh`. When Traditional Chinese is shipped, the tags `zh-Hant`, `zh-TW`, `zh-HK` and `zh-MO`, and a `zh` tag whose script is `Hant`, SHALL resolve to `zh-TW`. A `zh` tag of any other region SHALL NOT resolve to either. The browser's list SHALL be walked in order. A stored preference `zh` means Simplified Chinese and a stored preference `zh-TW` means Traditional Chinese on every device. Dates and numbers SHALL use the browser's own tag when that tag itself resolves to the active Chinese language, and SHALL use the bare language code otherwise.

The preference SHALL be written as an operation on the user's personal data. It SHALL be editable offline and take effect at once on the editing device, SHALL converge by last-writer-wins, and SHALL be part of the JSON export like the date and time preferences.

#### Scenario: New account on a German browser
- **WHEN** a user whose browser prefers `de-CH` opens the app without ever choosing a language
- **THEN** the interface is shown in German

#### Scenario: Browser language not shipped
- **WHEN** the browser prefers only Japanese
- **THEN** the interface is shown in English and no error is shown

#### Scenario: Unknown value from a newer client
- **WHEN** a device receives a language code it does not ship
- **THEN** it behaves as `system` and keeps the stored value unchanged

#### Scenario: Simplified Chinese browser
- **WHEN** a user whose browser prefers `zh-CN` opens the app without ever choosing a language, and Simplified Chinese is shipped
- **THEN** the interface is Simplified Chinese and dates and numbers use the `zh-CN` locale

#### Scenario: Traditional Chinese browser
- **WHEN** the browser prefers `zh-TW` and Traditional Chinese is shipped
- **THEN** the interface is Traditional Chinese and dates and numbers use the `zh-TW` locale

#### Scenario: Hong Kong browser
- **WHEN** the browser prefers `zh-HK` and Traditional Chinese is shipped
- **THEN** the interface is Traditional Chinese and dates and numbers use the `zh-HK` locale

#### Scenario: Unknown Chinese region
- **WHEN** the browser prefers only `zh-MY`
- **THEN** the interface is shown in English and no error is shown

#### Scenario: Traditional tag ahead of a simplified tag
- **WHEN** the browser prefers `zh-TW` and then `zh-CN`, both are shipped, and the account has not chosen a language
- **THEN** the interface is Traditional Chinese

#### Scenario: Chosen Chinese on an English browser
- **WHEN** the user has chosen Simplified Chinese and the browser prefers `en-US`
- **THEN** dates and numbers use the `zh` locale

#### Scenario: Older client receives Chinese
- **WHEN** a device running a release without Simplified Chinese receives `language: "zh"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Simplified Chinese

#### Scenario: Older client receives Traditional Chinese
- **WHEN** a device running a release without Traditional Chinese receives `language: "zh-TW"` from another device
- **THEN** it behaves as `system` and keeps the stored value, and the newer device stays in Traditional Chinese

#### Scenario: Chosen offline
- **WHEN** the installed app is offline and the user picks 简体中文
- **THEN** the interface switches to Simplified Chinese immediately and the change reaches the other devices on the next sync, converging by last-writer-wins

#### Scenario: Chosen offline in Traditional Chinese
- **WHEN** the installed app is offline and the user picks 繁體中文（台灣）
- **THEN** the interface switches to Traditional Chinese immediately and the change reaches the other devices on the next sync, converging by last-writer-wins
