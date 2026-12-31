# Proposal

## Why

GitHub issue #3538: the chart's `HTTPRoute` accepts annotations but not labels. Tools that select routes by label, such as external-dns with `--label-filter`, skip the route, and `values.schema.json` refuses `httpRoute.labels`.

## What Changes

- An optional `httpRoute.labels` (default `{}`), added to the chart's own labels on the `HTTPRoute`.
- Without it, every install renders the same manifests as before.

No new mandatory environment variable, no op log change, no API route.

## Out of scope

- Labels on the Ingress or on the chart's other resources.

ROADMAP.md: none (an improvement from an issue).

## Capabilities

### Modified Capabilities

- `self-hosting`: the Helm chart's `HTTPRoute` accepts labels.

## Impact

`deploy/helm/opentodo` (template, values, schema, README), `scripts/deploy/helm.mjs`, the Kubernetes guide. No change to the image or its size.
