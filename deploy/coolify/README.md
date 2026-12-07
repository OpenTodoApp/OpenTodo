# Coolify one-click template

`opentodo.yaml` is a Coolify service template, in the format of Coolify's built-in service list (`templates/compose/` in the Coolify repository), and `opentodo.svg` is its logo (`public/svgs/`).

**Status: prepared for Coolify's service list, ready to submit.** Coolify lists a service only once its repository has 1,000 GitHub stars; the repository passed that on its way to 1,113 (2026-12-05). Until it is listed:

- **Use it now:** in Coolify choose **+ New → Docker Compose** (without a Git repository; "Docker Compose Empty" in older versions), paste `opentodo.yaml`, set the `opentodo` service's domain and click **Deploy**. Then open the domain right away: the first visitor becomes the owner. Details are in [docs/self-hosting/coolify.md](../../docs/self-hosting/coolify.md#one-click-template-not-yet-in-coolifys-service-list).
- Or deploy from the repository with `docker-compose.yml` (Option A in the same guide).

What the template does: it pulls the `stable` image, which every release moves (each release arrives on **Deploy**), routes the domain to port 8080 (`SERVICE_URL_OPENTODO_8080`) and passes it as `OPENTODO_BASE_URL` (secure cookies, passkeys, web push). It keeps sign-up closed, stores everything in one named volume, checks health with `/opentodo healthcheck`, and lists the useful optional variables, with their defaults, in Coolify's Environment Variables tab. No variable is required.

## Files

| Path | What |
| --- | --- |
| `opentodo.yaml`, `opentodo.svg` | The template (edit it) and the logo (rendered from the brand mark by `make brand-icons`, with every copy under `deploy/`). |
| `upstream/` | Ready to submit: byte-identical copies at the paths they take in `coollabsio/coolify`, a draft docs page for `coollabsio/coolify-docs`, `PR.md` (title and body) and `HOW-TO-SUBMIT.md` (test first, then submit). |

`make check` runs `scripts/coolify-template-check.mjs`. It fails when the template breaks Coolify's conventions, when its image is not `ghcr.io/opentodoapp/opentodo:stable`, when it names an `OPENTODO_*` variable the server does not read, or when the upstream copies differ. With Docker it also validates the file with `docker compose config`. `make coolify-smoke` starts the image the way Coolify does and checks the health check, the owner setup, closed sign-up, the https base URL and data surviving a redeploy.

Releases need no template change: the template names `stable`, which every release moves, and **Deploy** pulls it.
