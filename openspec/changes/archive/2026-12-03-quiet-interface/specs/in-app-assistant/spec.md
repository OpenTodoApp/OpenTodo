# Spec Delta

## MODIFIED Requirements

### Requirement: Ask composer
When the assistant is available to the user, the Ask screen (`/ask`, named "Assistant" in the sidebar, the command palette and the page header) SHALL be the Assistant page: it SHALL hold the conversation itself, with History and New chat in its header. With no messages it SHALL show the assistant's mark at its small size (no faded watermark), a greeting with the user's first name for the time of day on the device as its only line, the composer in the middle of the page and up to three starter skills under it, with no explanation paragraph, no visible label and no dismiss button above the starters (the section keeps its accessible name "Start from a skill"); while the starters are shown, the Skills menu SHALL offer "Hide the skill suggestions". Under the composer the line SHALL name where a turn is sent (the provider, or "Model server", and the model), or the state that blocks or limits sending (offline, a project kept away from assistants); once a conversation runs, the messages SHALL fill a centred column with the composer at the foot. The Today view SHALL offer an "Ask" action in its page header that opens the assistant panel; no composer or cards SHALL be rendered inside Today's list. Choosing a starter SHALL put its skill in the composer without sending. A turn from the page SHALL carry no view as context, only tasks a prefill names. The starters can be hidden on the device; the Skills menu keeps every skill.

#### Scenario: Start from Today
- **WHEN** a user with the assistant available activates Ask in Today's page header, types "what is overdue in Work?" and presses Enter
- **THEN** the assistant panel opens and sends that message as a turn

#### Scenario: Card fills the panel
- **WHEN** a user with the assistant available chooses the "Plan my week" starter on the Assistant page, or in the panel's empty state
- **THEN** that composer shows the skill with its description and example, ready to send, and nothing is sent yet

#### Scenario: Greeting
- **WHEN** Ada Lovelace opens the Assistant page at 14:00 with no conversation
- **THEN** the page reads "Good afternoon, Ada." above the composer, with no second line, no paragraph under it and no watermark behind it

#### Scenario: Conversation on the page
- **WHEN** the user sends "Friday is too full" from the page's composer
- **THEN** the message appears at the right of a centred column, the answer streams beside the assistant's mark, any change set follows as a card, and the composer moves to the foot of the page

#### Scenario: Hide the starters
- **WHEN** the user chooses "Hide the skill suggestions" in the Skills menu while the starters are shown
- **THEN** the starters are gone on that device, also after a reload, and the Skills menu still lists every skill

#### Scenario: No model line under the composer
- **WHEN** the user opens the assistant panel online, with the server's provider set to a model server running `fake-model`
- **THEN** the line under the composer reads "Model server · fake-model", which says where the turn is sent; offline it reads the offline message instead
