# Project share member picker

## Why
Sharing a project in the default workspace asked for an email address, although the people to add already have accounts on the server. People who were already members could also be added again by typing their address.

## What Changes
- Add `GET /api/v1/projects/{id}/directory`, listing active accounts for the project's owners and admins.
- Replace the email field in the Share dialog with a searchable multi-select picker of registered people, showing each person's name and email, and marking existing members and pending invitations.
- Keep the email-add flow as a separate **Invite by email** entry.
- Keep one role selection and an **Add members** action for the chosen people.
