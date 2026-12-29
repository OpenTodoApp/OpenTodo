## ADDED Requirements

### Requirement: Open in maps destination
Settings → Features → Maps SHALL offer "Open in maps" with Automatic, OpenStreetMap, Google Maps, Apple Maps and Custom, kept on the device and never synced. Automatic SHALL keep the behaviour of "Setting a location" and "Open in maps on an iPhone or iPad". A provider SHALL open its own https address for the coordinates on every device. Custom SHALL take a link with `{lat}` and `{lon}` and use it only when it is an `https://` address with a host and both placeholders; otherwise "Open in maps" SHALL behave as Automatic.

#### Scenario: Google Maps on a computer
- **WHEN** the person picks Google Maps on a computer and opens a task's location with coordinates 45.4642, 9.19
- **THEN** "Open in maps" opens `https://www.google.com/maps/search/?api=1&query=45.4642,9.19`

#### Scenario: A custom link
- **WHEN** the person picks Custom and enters `https://yandex.com/maps/?pt={lon},{lat}&z=16`
- **THEN** "Open in maps" opens that link with the place's longitude and latitude in it

#### Scenario: A link that is not https
- **WHEN** the custom link is `javascript:alert({lat},{lon})` or lacks `{lon}`
- **THEN** "Open in maps" behaves as Automatic
