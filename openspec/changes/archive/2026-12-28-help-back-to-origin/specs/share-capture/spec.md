# share-capture Specification (delta)

## ADDED Requirements

### Requirement: Extension stores in Settings
The Browser extension row of Settings → Capture SHALL link to the extension's page in the Chrome Web Store and in Firefox Add-ons, each opening in a new tab, beside the link to the install guide. Both SHALL be shown in every browser, and nothing SHALL be requested from a store before its link is activated.

#### Scenario: Install from Settings
- **WHEN** the user activates "Chrome Web Store" or "Firefox Add-ons" in the Browser extension row
- **THEN** the extension's page in that store opens in a new tab and Settings stays where it was

#### Scenario: Offline
- **WHEN** the device is offline and the user opens Settings → Capture
- **THEN** the row shows both links, and How to install opens the guide from the bundled help
