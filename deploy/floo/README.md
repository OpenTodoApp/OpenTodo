# Floo template

[Floo](https://getfloo.com) runs production web apps for agents: hosting, Postgres, auth, scheduled jobs and storage, managed through its MCP server (`https://api.getfloo.com/mcp`, Streamable HTTP, OAuth or `Authorization: Bearer` with a Floo API key in `FLOO_KEY`) and its API. Floo offers a 7-day free trial.

Floo has no template store and no template file to import. [`template.json`](template.json) is the record of exactly what a Floo deploy holds, checked by `node scripts/deploy-check.mjs` (part of `make check`; `scripts/deploy/floo.mjs`) against [`deploy/deploy.json`](../deploy.json). It is laid out like [`deploy/railway/template.json`](../railway/template.json), the other platform whose template is a record rather than an importable file.

**Status: not yet deployed.** No live Floo deploy has been run from this record yet (see "Not verified"); the steps below are the deploy an agent performs, and step 5 is the check that confirms them.

## The template

- One service from the Docker image `ghcr.io/opentodoapp/opentodo:stable` (public, no registry credential), named `OpenTodo`, one replica (SQLite has one writer).
- A persistent volume on `/data` (the SQLite database, attachments and backups).
- Healthcheck path `/healthz`; HTTP networking with an https address on target port 8080.
- Variables, each with the description in `template.json`:
  - `OPENTODO_BASE_URL` = the https address Floo assigns the app (or a custom domain), set after the first deploy, since the address is only known then;
  - `OPENTODO_SETUP_TOKEN` = a random value of at least 16 characters, set as a secret in the app's Floo environment, never in this file (no default credential);
  - `OPENTODO_ALLOW_SIGNUP` = `false`, `OPENTODO_TRUSTED_PROXIES` empty;
  - `PORT` = `8080`, the port Floo routes to and health-checks.

## Deploying it (an agent with a Floo account)

1. Connect the agent to Floo's MCP server at `https://api.getfloo.com/mcp`, signing in with OAuth or with `Authorization: Bearer $FLOO_KEY`.
2. Create one app service from the image `ghcr.io/opentodoapp/opentodo:stable`, with a persistent volume mounted on `/data`, HTTP on port 8080 and the health check on `/healthz`.
3. Set the variables from `template.json` in the app's environment, with `OPENTODO_SETUP_TOKEN` generated fresh and stored as a secret.
4. Deploy, take the https address Floo assigns, and set `OPENTODO_BASE_URL` to it (or to a custom domain added on Floo), then redeploy.
5. Check: the deploy is healthy, `https://<address>/healthz` answers `ok`, the owner account is created with the setup token, a task survives a redeploy.

## Updates (policy: stable)

The image is `stable`, which every release moves. Floo deploys pull the image again, so a release reaches an install when the app is redeployed on Floo (by the agent, or on a schedule the owner sets up); nothing updates by itself between deploys.

## On a release

Nothing to do here. Users redeploy on Floo.

## Not verified

Without a live Floo deploy, these were not tried on Floo itself: that a volume on `/data` is writable by the image's user 65532, that Floo's proxy passes `X-Forwarded-For` from a private address (OpenTodo trusts proxies on private addresses by default), and the exact address Floo assigns. The file is valid JSON and agrees with `deploy/deploy.json` under `scripts/deploy/floo.mjs`; step 5 above checks the rest on the first real deploy.
