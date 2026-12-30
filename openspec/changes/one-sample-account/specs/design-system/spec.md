## ADDED Requirements

### Requirement: One sample account for every picture
The preview, the public demo and the screenshots of the docs, the website and the stores SHALL use one sample account defined in one file, and one screenshot command SHALL produce every set of pictures. The account is data on a throwaway or demo server only: it is written through the same ops as any other account, so it works offline and converges like any other.

#### Scenario: A docs picture matches the preview
- **WHEN** a contributor opens Today in the preview and in a docs screenshot made the same day
- **THEN** both show the same projects and tasks

#### Scenario: One command for every set
- **WHEN** a contributor asks for the docs set of screenshots
- **THEN** the same command that takes pull request shots writes them
