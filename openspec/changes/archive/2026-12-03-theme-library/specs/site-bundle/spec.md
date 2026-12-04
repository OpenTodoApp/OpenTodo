# Spec Delta

## ADDED Requirements

### Requirement: Theme kit in the bundle
The bundle SHALL include a `theme-kit/` folder holding the theme format's JSON Schema, the shared example theme documents and theme links with what the app accepts and refuses for each, the theme template of OpenTodo Light and Dark, and one ES module that runs in current browsers and in Node 22 without any other file or dependency. The module SHALL offer what the app itself uses for themes: reading a theme document with comments, validating and migrating it with the same error codes as the app, deriving every token from it, listing its contrast failures, and encoding and decoding theme links. Given the same input, it SHALL give the same results as the app of that version, because it is built from the same source. It SHALL make no request, read no clock and hold no message text, only codes. The kit SHALL be listed in the bundle's README with its exports and the stability rule that applies to every bundle path.

#### Scenario: The library's check
- **WHEN** the themes repository's CI imports the kit of the pinned release in Node 22 and checks a theme document with a canvas of `blue`
- **THEN** it reports the same error code and path that the app shows for the same file

#### Scenario: Same colours as the app
- **WHEN** the website derives a theme with the kit and the app derives the same theme
- **THEN** every token has the same value

#### Scenario: Shared examples
- **WHEN** a contributor makes the app accept a shared example that the kit refuses
- **THEN** the bundle test fails naming the example
