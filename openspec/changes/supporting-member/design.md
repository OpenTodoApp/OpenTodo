# Design

## Context

- About already links to Buy Me a Coffee and GitHub Sponsors, as plain links.
- The site promises that OpenTodo stays free, with no paid tier and nothing locked behind a donation. Nothing here may read as a locked feature.
- Immich, also self-hosted, sells lifetime keys that unlock nothing and are checked on the server with a public key; its badge can be hidden.
- GitHub's API lists past sponsors as well as current ones, one-off payments included.
- Buy Me a Coffee's API is only known here from third-party descriptions: members, active or not, and one-off supporters, with the payer's email. It has to be tried with the maintainer's account before the website's change is built.

## Goals / Non-Goals

**Goals:** a short, plain way from paying to the stamp; no contact between a person's server and anyone else; nothing for other people to miss.

**Non-Goals:** preventing forgery. The code is open and the badge is a thank-you, so a forged one harms nobody.

## Decisions

### D1. What was chosen

Stories: `Proposals/supporting-member` in the workbench.

| Question | Chosen | Not chosen |
| --- | --- | --- |
| Badge | A stamp of the year | A heart on the avatar; a member's card |
| How long | For good, after one payment | A status that ends with the support |
| Decorations | Arrival, album, postcard, finished day | None left out |
| Letter | From the maintainer, inside the arrival; English is the original | |

The words of the letter are a draft until the maintainer approves them. They come from open-todo.app/support/.

### D2. The key

`OT1.<payload>.<signature>`, both parts base64url, at most 512 characters.

- Payload: JSON `{"y":2026,"d":"2026-12-28","n":"<16 random bytes>"}`: the first year of support, the day the key was made, and a random number. No name, email, amount or platform.
- Signature: Ed25519 over the text `OT1.<payload>`.
- The public key is in the binary, in a list, so that a second one can be added before the first is retired.

The server checks the key, because a browser offers Web Crypto only on a secure page and home servers can be plain HTTP.

Rejected: a key that expires and renews. It would need each server to call home, against the project's rules, to take a thank-you back.

### D3. The data

Two additive fields of `user_prefs`, both strings, empty by default:

- `supporter`: the key.
- `supporter_look`: JSON `{"stamp":2027,"name":false,"days":false}`. Absent values mean the newest stamp and both decorations on.

Neither is content, so neither is encrypted. A client shows the stamp when the payload parses. It does not check the signature: only adding a key does.

### D4. The route

`PUT /api/v1/supporter` with `{"key":"…"}`, for a browser session only and refused on a demo. It checks the key and writes `supporter` through `ApplyStrict` and `NotifyApplied`. Removing the badge is an ordinary preference write, so it works offline.

### D5. From open-todo.app and back

1. "Get my badge" links to `https://open-todo.app/supporter/#from=<this server's origin>`. A fragment is not sent to the web server, so the address stays in the person's browser.
2. The page checks the support: a GitHub sign-in, or a link sent to the email used on Buy Me a Coffee.
3. The page shows the key, and a link to `<origin>/settings/about#supporter=<key>` that names the host.
4. OpenTodo takes the fragment out of the address at once and shows the envelope. The key is added when the person opens the letter, so a link from somebody else adds nothing by itself.

The page accepts only an `http` or `https` origin, without credentials or path.

### D6. The album

The drawings ship with the app, one for each year from 2026. A member has those from their first year to the current one. A new year without a drawing shows nothing new and no gap. This asks the maintainer for one drawing a year.

### D7. In the native apps

Members see everything. The invitation to pay, "Get my badge" and the field for a key are hidden in the native shells (`shell()`), because app stores have rules about payments made outside them. The maintainer agreed to the web alone on 2026-12-28. A key added in the browser arrives by sync.

### D8. Interface budget

No row of chrome, destination, shortcut or scroll region is added. The stamp is 18 px at the end of the account row and gives way to the time-tracking pill. Motion runs once, and there is none under reduced motion.

## Risks / Trade-offs

- A key can be shared: accepted, as a forged one is.
- The signing key could leak: only badges are at stake; a second public key replaces it.
- A year without a drawing: members keep the earlier ones.

## Migration Plan

Additive. The page on open-todo.app goes live before the release that links to it.
