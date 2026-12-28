# Design

## Context

- About already links to Buy Me a Coffee and GitHub Sponsors, as plain links.
- The site promises that OpenTodo stays free, with no paid tier and nothing locked behind a donation. Nothing here may read as a locked feature.
- Immich, also self-hosted, sells lifetime keys that unlock nothing and are checked on the server with a public key; its badge can be hidden.
- GitHub's API lists past sponsors as well as current ones, one-off payments included.
- Buy Me a Coffee's API is only known here from third-party descriptions: members, active or not, and one-off supporters, with the payer's email. It has to be tried with the maintainer's account before the website's change is built.

## Goals / Non-Goals

**Goals:** a short, plain way from paying to the stamp; no contact between a person's server and anyone else; nothing for other people to miss.

**Non-Goals:** stopping someone who changes their own copy of OpenTodo from drawing themselves a stamp. The code is open; they gain nothing else.

## Decisions

### D1. What was chosen

Stories: `Proposals/supporting-member` in the workbench.

| Question | Chosen | Not chosen |
| --- | --- | --- |
| Badge | A stamp of the year | A heart on the avatar; a member's card |
| How long | For good, after one payment | A status that ends with the support |
| Decorations | Arrival, album, postcard, finished day | None left out |
| Letter | From the maintainer, inside the arrival; English is the original | |

The words of the letter are a draft until the maintainer approves them. They follow the points the maintainer listed on 2026-12-28. The Reddit address is still to come from them; email and Discord are those the app and the website already use.

### D2. The key

`OT1.<payload>.<signature>`, both parts base64url without padding, at most 512 characters.

- Payload: JSON `{"a":"<account code>","y":2026,"d":"2026-12-28"}`: the account it is for, the first year of support and the day the key was made. No name, email, amount or platform.
- Account code: SHA-256 of `opentodo-supporter:<user id>`, base64url. User ids are random, so the code tells nobody anything about the person or the server, needs no storage, and survives a backup and restore. It is not a secret: whoever knows it can only obtain a badge for that account.
- Signature: Ed25519 (`crypto/ed25519`) over the exact text `OT1.<payload>`. It is checked before the payload is parsed.
- The public keys are in the binary, in a list, so that a second one can be added before the first is retired.

The server checks the key, because a browser offers Web Crypto only on a secure page and home servers can be plain HTTP.

Rejected: a key that works for any account, since one that leaks would work everywhere. A key that expires and renews: each server would have to call home, against the project's rules, to take a thank-you back.

### D3. The data

Two additive fields of `user_prefs`, both strings, empty by default:

- `supporter`: the key.
- `supporter_look`: JSON `{"stamp":2027,"name":false,"days":false}`. Absent values mean the newest stamp and both decorations on.

Neither is content, so neither is encrypted.

The server refuses a non-empty `supporter` whose signature does not match or whose account code is not the author's. The check is in `applyBatch.applyOne`, where the author is known, so it covers sync, the REST route, imports and every other writer. A refused op is answered like any other, and the device takes back the server's value. An empty value is always accepted. A client shows the stamp when the payload parses: what reaches it through sync has been checked.

### D4. The route

`PUT /api/v1/supporter` with `{"key":"…"}`, for a browser session only and refused on a demo. It is rate limited like the other account routes, checks the key and writes `supporter` through `ApplyStrict` and `NotifyApplied`. Removing the badge is an ordinary preference write, so it works offline.

### D5. To the supporter page and back

1. "Get my badge" links to `https://supporter.open-todo.app/#from=<this server's origin>&account=<account code>`. A fragment is not sent to the web server.
2. The page checks the support (D9) and gets a key signed for that account code.
3. It shows the full address the key goes to and waits for a click on a link to `<origin>/settings/about#supporter=<key>`. It never redirects by itself. The key can also be copied.
4. OpenTodo takes the fragment out of the address at once and shows the envelope. The key is added when the person opens the letter.

The page accepts only an `http` or `https` origin, without credentials, path or query. A link prepared by somebody else gains them at most a badge: the key opens nothing, and works only for the account code it was made for.

The page has its own host because the website measures visits, and Umami records address fragments unless told not to. It loads no analytics and nothing from other sites, with a strict Content-Security-Policy, `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and no framing.

### D6. The album

The drawings ship with the app, one for each year from 2026. A member has those from their first year to the current one. A new year without a drawing shows nothing new and no gap. This asks the maintainer for one drawing a year.

### D7. In the native apps

Members see everything. The invitation to pay, "Get my badge" and the field for a key are hidden in the native shells (`shell()`), because app stores have rules about payments made outside them. The maintainer agreed to the web alone on 2026-12-28. A key added in the browser arrives by sync.

### D8. Interface budget

No row of chrome, destination, shortcut or scroll region is added. The stamp is 18 px at the end of the account row and gives way to the time-tracking pill. Motion runs once, and there is none under reduced motion.

### D9. What the supporter service must hold to

One small service run by the maintainer. No OpenTodo server ever contacts it. Its own change specifies it; the maintainer approves the design before it is built.

- **GitHub:** OAuth with no scope, `state` and PKCE. It reads the account's id, drops the token, and looks the id up among the maintainer's sponsors, past and private ones included, with the maintainer's own token.
- **Buy Me a Coffee:** no sign-in was found, so the person types the email they paid with. If it is a supporter's, a link is sent there: 32 random bytes, stored only as a hash, valid 30 minutes, used once, and only after a button is pressed, so mail scanners do not spend it. The email names the OpenTodo address that asked. The page answers before the lookup, with the same words for every address.
- **Limits** on attempts per network address and per email, and on emails sent in all.
- **No list of supporters.** Everything is in memory. Logs hold no email, name, network address or key.
- **Honest failures:** when a platform cannot be reached the page says so, never that the person has not supported.
- **By hand:** the page offers to write to the maintainer with the account code, and a command makes a key for it.
- **Privacy notice**, linked beside the form with the Impressum: who, which data, why and on what legal basis, how long, the recipients, that GitHub or Buy Me a Coffee is the source of the confirmation, and the person's rights. Supporters' data is used for the badge only.
- **A thank-you, not a sale:** the same badge for any amount, never worded as something bought, and not listed as a reward of a tier.
- **Secrets** live only in the service's secret variables; the signing key also in the maintainer's password manager. The signing key is not used by anything else.

A supporter could have keys made for friends' accounts. The service keeps no list, so it cannot count them; accepted.

## Risks / Trade-offs

- The signing key could leak: only badges are at stake. The next release swaps the public key; badges already stored stay, because a key is checked when it is written.
- A new server or a new account has another code: the person gets a new key the same way, free.
- Buy Me a Coffee's API may not offer a read-only token: checked with the maintainer's account before the service is built.
- A year without a drawing: members keep the earlier ones.

## Migration Plan

Additive. The supporter page goes live before the release that links to it.
