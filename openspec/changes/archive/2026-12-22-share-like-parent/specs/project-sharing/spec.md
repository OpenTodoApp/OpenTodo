## MODIFIED Requirements

### Requirement: Sharing in the client
The client SHALL mark shared projects in the sidebar, show the member list and roles from the project header, offer a share dialog to the owner and admins, and render the project read-only for viewers, all from the locally cached membership so it behaves the same offline. The share dialog SHALL list open invitations under "Waiting for an answer" with Cancel, and SHALL say after an add that became an invitation that the person gets an invitation to accept if they have an account. An invitation SHALL show in the notification list with Accept and Decline while it is unread, and in Settings → Account → Invitations while it is open. Every sharing action SHALL be reachable with the keyboard. After the user moves a project under a shared project, by a drag in the sidebar or with Move to, the move's toast SHALL offer "Share with them" when the parent has people the moved project lacks and the user may share the moved project: it SHALL add each of them with their role on the parent (the parent's owner as an admin), limited to the roles the user may grant, through the member route, so it needs a connection and converges like any membership change; nothing SHALL be shared without that choice (GitHub issue #3433).

#### Scenario: Viewer opens a shared project offline
- **WHEN** a viewer opens the app without a network and navigates to the shared project
- **THEN** the tasks are listed, the quick-add input and edit controls are disabled with a read-only notice, and the member list still shows

#### Scenario: Share dialog with the keyboard
- **WHEN** the owner presses the share shortcut in a project view, types the email of someone they already share a project with, picks a role and confirms
- **THEN** the member is added without any mouse interaction and appears in the member list

#### Scenario: Share with a stranger
- **WHEN** the owner adds the email of someone they share nothing with
- **THEN** the address appears under "Waiting for an answer" with its role and a Cancel button, and the dialog explains that an account with that address gets an invitation

#### Scenario: Accept from the notifications
- **WHEN** the invitee opens the notification list and chooses Accept on the invitation
- **THEN** the project appears in their sidebar after the sync that follows, and the notification is read without Accept and Decline

#### Scenario: Moved into a shared project
- **WHEN** the owner of "Garden" drags it into "Family", which is shared with Ana as an editor, and chooses Share with them in the toast
- **THEN** "Garden" is shared with Ana as an editor, and without the choice it stays private
