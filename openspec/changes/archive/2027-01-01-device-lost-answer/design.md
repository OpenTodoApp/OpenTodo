## Context

Device sign-in (archived change `device-sign-in`) hands out tokens once and rotates the refresh token on every use. A refresh token that comes back revokes the grant. That is the right answer to a copied token and the wrong answer to a device that never received the reply to its refresh: the server cannot tell the two apart by the request alone. The review of `device-sign-in` kept the detection strict until real devices reported a problem; OpenTodoApp/OpenTodo#4254 is that report, from a Wear OS app.

The server can tell them apart by what happened since. A device that received its answer uses the new access token or exchanges the new refresh token. A device that did not, does neither. The design uses that difference and nothing else.

## Decisions

### D1. When an answer counts as received

**This replaces the last paragraph of D4 of `device-sign-in`** ("reuse detection is strict, as for the app ... a grace period for a just-exchanged token is not part of this change"). Strict detection stays the rule for everything older than one answer.

An *answer* is the pair of tokens one exchange or one collection produced. It counts as **received** when any of these happens first:

1. Its access token is used for the first time.
2. Its refresh token is exchanged.
3. Five minutes (`LostAnswerTTL`) have passed since the exchange or collection it belongs to.

While the answer does not count as received, the refresh token that produced it (or the device code, while the server holds it) gets a new pair of the same grant:

- The new refresh token replaces the one of the lost answer, whose hash is kept as used, so it counts as reused if it ever comes back.
- The access token of the lost answer is deleted with it, and a new one is attached through the same swap as in any refresh.
- The old refresh token keeps pointing at the newest answer, so a device that loses a second answer is answered again. The five minutes are counted from the first exchange, so repeated retries cannot keep an answer open.

Otherwise the request is a reuse and ends the grant as today.

Rule 1 needs the access token of the answer. A grant whose current access token is older than the answer means that the answer's access token was never attached, for example because the server stopped between the rotation and the swap. That answer was not received either, so it may be answered again.

### D2. Where the state is kept

- **A refresh.** `device_sign_in_refresh_used` gets a column `successor`: the hash of the refresh token given in exchange for the used one. The answer to an exchanged token is therefore the grant's current refresh token, if that equals the successor. A row from before the column has an empty successor, which never equals a live token, so an older version's row is answered as before (reuse). The column is added at start like the other late columns (`internal/store/columns.go`), with an empty default.
- **The first poll.** The pending sign-in already lives in memory until two minutes after its lifetime (`deviceKeepExpired`). A collected sign-in stays there and remembers its grant and its answer, so a second poll is answered again. A restart forgets it, and the device starts over as it does today; the grant it never received stays in the person's list.
- **Atomicity.** The successor and the time of the exchange are read inside the transaction that replaces the answer (`BEGIN IMMEDIATE` on the single writer). Read before it, two parallel refreshes with one token would look like a theft and end the grant. The access token of the lost answer is deleted in the same transaction, so the lost pair stops working as a whole, also when no new access token can be made.
- **The bounds stay as they are.** A collected sign-in used to be removed at once. It is now kept apart from the waiting ones, so it still does not count towards the 20 per address and the 500 in total.
- **A person's decision wins.** A grant that was ended in Settings, by signing out everywhere, by a password change or by a deactivation is gone, so the device code finds no grant and answers `invalid_grant`. The device code never creates a second grant.
- **One refresh at a time.** Requests wait for the one database connection, and a request the device gave up on could get it after the one sent instead. It would then replace the answer the device holds, and the device's next refresh would end the grant. So refreshes run one after the other, from the exchange to the new access token.
- **A device that hangs up.** Before the exchange this stops its request, which changes nothing. Once the refresh token is exchanged, the server attaches the new access token whether the device waits or not (`context.WithoutCancel`). A poll that found the approval always finishes; the next poll waits for it (D3).

### D3. Two polls at the same moment

While one poll makes the tokens, until the access token is attached, the pending sign-in is busy and every other poll is answered `slow_down`. The spec's "exactly one is answered with tokens" stays true. The other poll hears that it asked too early, which a device already handles, instead of `invalid_grant`, which a device takes for the end of the sign-in. A poll that arrives after the first finished is answered again under D1.

### D4. Alternatives

| Alternative | Why not |
|---|---|
| Keep reuse detection strict (today) | Each lost answer needs a person with a phone. Reproduced 40 of 40 times on `main` for a refresh and for the first poll. |
| Accept the old refresh token for a fixed time after the exchange (a grace period of seconds) | It covers a retry that comes fast and nothing else. A copy sent inside the window is not noticed, and a device that is offline for a minute still loses its sign-in. |
| Return the same tokens again to a repeated request | The server would have to keep the refresh token in a form it can return, where today it keeps only a hash. A copied token would get the same tokens as the device and nobody would collide. |
| Answer again for an hour, the life of the access token | It covers longer outages. But a lost answer is normally retried at once, and when the device never comes back, a copy of its old refresh token would work unnoticed for an hour (D5). |
| Accept the old refresh token once more without rotating | The same token then lives on in two places, and a copy is never found out. |
| Let the client send an idempotency key | A new field on a public route, and a device that lost its state loses the key too. |
| A long-lived access token or API token | Rejected already in D4 of `device-sign-in`: it never expires and a copy goes unnoticed. |

The chosen rule adds no field, route or setting, asks nothing new of the device, and keeps detection for everything that is not a repeated request for one lost answer.

### D5. The weaker case

A device loses an answer and never comes back. Someone with a copy of its old refresh token can exchange it within the five minutes and keeps the grant, and the real device never shows up to collide with the copy. Today the same copy is refused, so this is a step back for that one case.

What stays as strict as before:

- The copy is found the next time the device refreshes or uses its access token: the replaced pair stops working, so the device's next refresh sends a token that counts as reused, and the grant ends.
- After the answer counts as received, or five minutes later, or once the refresh token was exchanged once more, the old token ends the grant.
- Signing the device out in Settings, signing out everywhere and a password change end the copy too.
- Signing out with the old token still ends the grant, recorded as a reuse.

The exposure is the same as a device whose tokens were copied while it is offline, which reuse detection cannot catch either.

The four orders of a copied refresh token, each with a test:

| Order | Result |
|---|---|
| The copy is sent after the device used its new access token | Answer received: reuse, the grant ends |
| The copy was exchanged and used before the device sends the old token | Answer received: reuse, the grant ends |
| The copy was exchanged and not used, then the device sends the old token | The device gets a new pair, the copy's tokens stop working, and the copy's next refresh is a reuse that ends the grant |
| The copy is sent between the device's refresh and its first request | The copy gets a pair, the device's access token stops working, and the device's next refresh is a reuse that ends the grant |

In every order the grant ends at the latest when the holder of the replaced pair sends its refresh token, or that holder is left with nothing that works.

### D6. Messages

A reused refresh token noticed between the lookup and the rotation, with nothing to answer again, keeps today's message: "the refresh token was already used; sign in again". The shared steps of `grant_access.go` (`rotateRefresh`, `swapAccess`) carry the refresh, so the device and the app word their errors in one place.

## Data model impact

One additive column, `device_sign_in_refresh_used.successor` (`TEXT NOT NULL DEFAULT ''`). No op field, no new table, no index: rows are found by their primary key or by the existing index on the grant.

## Size and memory

No dependency. The pending map keeps one entry per collected sign-in for at most the twelve minutes it already lived in, and a collected sign-in holds an id and a hash.

## Offline and convergence

Device sign-in touches no synced data, so nothing has to converge between devices.

## Risks

- **A copy found late.** See D5.
- **The clock is set back.** The five minutes then last longer by that much. If it happens between the exchange and the new access token, that token looks older than its answer, and its use does not show that the answer arrived. In both cases the old refresh token is answered for longer, and a copy is still found at the device's next refresh.
- **A request that arrives after its retry was answered.** On a slow network the request a device gave up on can reach the server late. It looks like a copy of the token, so the sign-in can end, as before this change.
- **Two servers on one database,** for a few seconds of a rolling update: refreshes run one after the other in each of them, not across both. A device that sends a refresh twice in that time can lose its sign-in.
- **A first use that is not recorded.** The time of the last use is written after the access token was accepted, and a failed write does not fail the request. The old refresh token then stays answerable until the next recorded use, at most for the five minutes. The same holds for a use that crosses with the replacement of its answer.
- **A crash between the rotation and the new access token** leaves a grant with a refresh token nobody holds. The next request with the old token is answered again, because the old access token predates the answer.
- **A longer outage.** A device that loses an answer and is offline for more than five minutes must be signed in again, as today.
- **Slow poll after a lost first answer.** A device that retries after the server's memory of the code ended (12 minutes after the start, or a restart) must start over, as today.
