# Design

## D1. Confirming a managed address

`RequestEmailChange` refuses a managed account (`ErrEmailManaged`) unless the requested address is the account's own. `checkNewEmail` then accepts the own address only while it is unconfirmed (`confirmSame`), exactly as for a local account, so a confirmed managed address still answers `invalid_input`. `ConfirmEmailChange` refuses a link for any other address on a managed account, so a change requested before the account became managed cannot be applied either. `ChangeEmailNow` (no outgoing email) is unchanged: without a mailed link nothing proves the mailbox.

Security: the link proves control of the mailbox, as it does for local accounts. The route keeps its `recent` policy, the demo denial and the limit of 5 requests per hour per account. The request concerns the caller's own account, so it tells nobody anything about other accounts. Once confirmed, `email_verified_at` is set and `InviteeByEmail` and the mail recipient check find the account as they do any confirmed one: the rule "only confirmed addresses get invitations and mail" is unchanged.

## D2. A placeholder that now names an account

`InviteMember` reads the stored `invitee_id`. When it is NULL and the caller passes an account, the row gets the account, the role and the inviter, exactly the fields a refresh updates, and the outcome is `InviteAddressed`. Its `created_at` and `expires_at` stay: owners and admins see both in the pending list and the Share dialog, and a fresh date would tell them, by re-adding a batch of unknown addresses, which ones have gained an account. An expired placeholder is deleted and asked afresh like any expired invitation, with or without an account. The route announces `InviteAddressed` as it does `InviteCreated` (the in-app notification in line, dated now, which only the invitee sees; the email after the answer); `member_invitation.created` is recorded again for the same invitation id, now naming the account as its target (the audit log is the server owner's only, who sees every account anyway). Every other open row is still a refresh without a notification. The invitation keeps the placeholder's remaining time; the invitee can be added again once it expires.

No enumeration: the answer is the same `202 {pending: true}`; the pending row changes in the same fields as a refresh; the in-line work is the one notification insert that a new invitation to an account already does; the email waits for the answer.

## Data model

No new column or table. No dependency; no effect on image size or memory.

## Interface budget

The Profile card shows its existing confirmation notice to one more kind of account; no new chrome, property, destination, scroll region or shortcut.
