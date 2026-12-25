## ADDED Requirements

### Requirement: Counts written as words

Wherever quick add reads a count (after "in", in a recurrence phrase, in a reminder phrase), it SHALL also read the numbers two to twelve written as words in the active languages that define them, as the same count. A count word that no unit follows SHALL stay in the title. The web parser and the server's parser SHALL read the same words.

#### Scenario: French in two weeks

- **WHEN** someone with French active types "Appeler le notaire dans deux semaines" on 25 December 2026
- **THEN** the task is titled "Appeler le notaire" and due 8 January 2027

#### Scenario: A count word without a unit

- **WHEN** someone types "Buy two apples"
- **THEN** the title is "Buy two apples" and the task has no date
