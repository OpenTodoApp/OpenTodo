---
title: The supporter service
summary: "How a payment becomes a supporter's badge, and how the project runs the service that signs it."
audience: developer
section: Internals
specs: []
screens: []
order: 95
---
# The supporter service

People who support OpenTodo on GitHub Sponsors or Buy Me a Coffee get a badge: a decoration that unlocks nothing. `cmd/opentodo-supporter` is the small service, run by the project at badges.open-todo.app, that finds the support and signs the badge's key. **You do not need it to run OpenTodo**, and no OpenTodo server ever contacts it: the person's browser carries the key.

## From the payment to the badge

1. **Settings → About → Support OpenTodo** opens the page with the server's address and the account's code after the `#`, which browsers do not send.
2. With GitHub, the person signs in (no permission is asked) and the service asks GitHub whether that account ever sponsored, also in private or in the past. If not yet, the page waits and notices the payment by itself.
3. With Buy Me a Coffee, the person types the address they pay with. The page says the same whoever it belongs to. When a payment from it is there, now or within the hour, a link goes to the address Buy Me a Coffee has. It works once, for 30 minutes, when the person presses the button.
4. The page shows the address of the person's OpenTodo and one button. The key travels after the `#` again, and the server checks it with the public key in `internal/supporter/public-keys.json`.

A key is `OT1.<payload>.<signature>`: base64url JSON with the account's code, the first year of support, the day it was made and any special stamps, signed with Ed25519. There is no name, email, amount or platform in it, and it never expires.

## What it keeps

Nothing on disk. In memory: a finished GitHub sign-in or an address waiting for its payment, for an hour at most; a link not opened yet, for 30 minutes; and counts of attempts, under a hash, for an hour, or 30 days for emails per recipient. It logs one line of counters an hour. A restart forgets everything, and the person starts again.

## Running it

Build it from the repository's root with `docker build -f cmd/opentodo-supporter/Dockerfile .`, and put it behind a proxy with HTTPS on a host of its own, without analytics. It listens on port 8080 and answers `GET /healthz` with 204.

| Variable | What it is |
|---|---|
| `SUPPORTER_SIGNING_KEY` | 32 random bytes in base64: `openssl rand -base64 32`. Keep a copy in a password manager |
| `SUPPORTER_LAUNCH_DAY` | optional, `YYYY-MM-DD`: who supported before this day gets the first-day stamp. Until it is set, everyone does |
| `SUPPORTER_HELPERS` | optional: GitHub account numbers (the `id` at `https://api.github.com/users/<login>`), separated by commas, of people who help without paying. A login can pass to someone else; the number cannot. They sign in with GitHub and get the helper stamp |
| `SUPPORTER_GITHUB_CLIENT_ID`, `SUPPORTER_GITHUB_CLIENT_SECRET` | a GitHub OAuth app whose callback is `https://badges.open-todo.app/github/callback` |
| `SUPPORTER_GITHUB_TOKEN` | the sponsored account's classic token with `read:user` only |
| `SUPPORTER_COFFEE_TOKEN` | the Buy Me a Coffee account's token, which can only read. It lasts six months |
| `SUPPORTER_SMTP_HOST`, `_PORT`, `_USER`, `_PASSWORD`, `_FROM` | the outgoing email; port 465 uses TLS from the start, any other (587 by default) needs STARTTLS |
| `SUPPORTER_REPLY_TO` | optional: where an answer to an email goes |
| `SUPPORTER_MAILS_A_MONTH` | optional: how many emails it may send in 30 days, 280 by default. At most 100 go out in a day, and to one address 3 in a day and 10 in 30 days. A restart starts the count again, so the sender's own cap is the hard one |
| `SUPPORTER_TEST_EMAIL` | optional: an address that counts as having paid, to try the whole way. Take it out afterwards |
| `SUPPORTER_CLIENT_IP_HEADER`, `SUPPORTER_TRUSTED_PROXIES` | the header with the caller's address, and the proxies it is believed from. Without them every visitor behind the proxy shares one limit |
| `SUPPORTER_ORIGIN`, `SUPPORTER_ADDR` | its own address and where it listens, when they differ from `https://badges.open-todo.app` and `:8080` |

Only the signing key is required. The page offers GitHub once its three variables are set, and Buy Me a Coffee once its token and the email are; before that it says it is not open yet.

Buy Me a Coffee allows 60 requests a minute and gives five payments a page, so the service reads at most 50 pages a minute, and starts a reading at most once a minute.

The proxy in front must overwrite `SUPPORTER_CLIENT_IP_HEADER`, or refuse whoever did not come through the one that does: the limits per visitor rest on it. The service logs no request, and the proxy must not either.

The project's own service sends through [Lettermint](https://lettermint.co/docs/guides/send-email-with-smtp) from a subdomain, over plain SMTP, so another sender is only a change of variables. The page names Lettermint and how long it keeps an email: change those words with it.

The project's own service is on Coolify, from this Dockerfile. Traefik labels there admit only [Cloudflare's addresses](https://www.cloudflare.com/ips/) and turn this host's access log off; changing the domain in Coolify can write the labels again, so check them after. The container has limits on processor and memory, so that it cannot slow the other sites. Its watch paths name only the service's files, because every deploy restarts it and forgets who is waiting.

It prints its public key when it starts, and whether the email server accepts its sign-in. That key goes in `internal/supporter/public-keys.json`; until a release carries it, every key is refused.

## A key by hand

For a payment from an address the person lost, or for someone who helps without a GitHub account, ask for the account code (the page's "Write to me" link includes it) and run, on the service's machine:

```bash
docker exec <container> /opentodo-supporter key -account <code> -year 2026
docker exec <container> /opentodo-supporter key -account <code> -stamps helper
```

Send the key back: it is pasted in Settings → About.

## If a secret leaks

- **The signing key:** make a new one, add its public key, and remove the old one in the next release. Badges already added stay, because a key is checked when it is written.
- **A platform's token or the email password:** withdraw it there and make another. The Buy Me a Coffee token can read supporters' names and addresses, so consider whether they must be told.
