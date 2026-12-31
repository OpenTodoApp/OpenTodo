# Tasks

## 1. Chart

- [x] 1.1 `httpRoute.labels` in `templates/httproute.yaml`, `values.yaml` (empty by default) and `values.schema.json`. Verified by `helm lint --strict` and `helm template` with and without labels.
- [x] 1.2 `scripts/deploy/helm.mjs`: `helm template` with `httpRoute.labels` renders the label beside the chart's own. Verified by `HELM=helm node --test scripts/deploy/helm.test.mjs` and `node scripts/deploy-check.mjs`.

## 2. Docs and release

- [x] 2.1 `docs/self-hosting/kubernetes.md` and the chart's `README.md`. Verified by `make docs-check`.
- [x] 2.2 Changelog fragment `changelog.d/Added/helm-httproute-labels.md`. Verified by `make repo-check`.
