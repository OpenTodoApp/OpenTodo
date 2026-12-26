## ADDED Requirements

### Requirement: Vocabularies load with their language
The web app's first load SHALL carry only the English quick-add vocabulary. Every other vocabulary SHALL be loaded on demand, once, when its language is among the active quick-add languages, starting when the app shell opens and whenever the quick-add languages are resolved. While a vocabulary is still loading, a line SHALL be read with the vocabularies already loaded, English always; the language SHALL read from the next line on. Settings SHALL list and keep every language with a vocabulary whether or not it is loaded, and a language's numeric date order SHALL not wait for its vocabulary. The vocabularies SHALL stay available offline once the app is installed.

#### Scenario: Only the languages in use are downloaded
- **WHEN** a person's quick-add languages are Italian and English
- **THEN** the Italian vocabulary is downloaded after the shell opens and no other language's vocabulary is

#### Scenario: Ready by the first line
- **WHEN** the interface language is German and the person opens quick add after the app has loaded
- **THEN** `Zahnarzt morgen um 15 Uhr` is due tomorrow at 15:00

#### Scenario: English while loading
- **WHEN** the German vocabulary has not loaded yet and a line is read
- **THEN** English phrases in the line are recognised and nothing fails
