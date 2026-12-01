# Design

## D1. An unconfirmed ready phase

The start fallback sets the ready phase with `confirmed: false`: the shell renders from the local copy, and sync and the device relay (both gated on the confirmed phase) do not start. The status answer sets the confirmed phase after `prepareAccount` (which clears another account's copy) and `adoptProfile`; a failure confirms the open copy, as the offline path always did. Moving from unconfirmed to confirmed turns sync on, also when the answer names another account.

## D2. Only the latest read may fall back

Each status read takes a number. The fallback captures the stored account when its read starts and applies only while its read is the latest and unanswered, so a read started later (a sign-out, an enrolment or account change) is never replaced by an older fallback. The timer is cleared on answer and on unmount.

## D3. Two seconds

A healthy connection, mobile included, answers the status read well within two seconds; the Android shell's own wait for an unreachable server is three seconds, and the shells' launch screen cap is five.

## D4. Data model, size, screens

No data model change, no dependency, no new screen or chrome: the cold-start skeleton is shown for at most two seconds instead of up to thirty.
