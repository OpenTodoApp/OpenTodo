## ADDED Requirements

### Requirement: Helm chart route labels
The Helm chart SHALL add the labels in `httpRoute.labels` (none by default) to its Gateway API `HTTPRoute`, beside the chart's own labels. Without them, the rendered manifests SHALL be the same as before the option existed. The labels change no data, so offline behaviour and convergence are unaffected.

#### Scenario: No labels set
- **WHEN** the chart is installed with `httpRoute.enabled=true`, a parent Gateway and no `httpRoute.labels`
- **THEN** the `HTTPRoute` carries only the chart's own labels

#### Scenario: Labels set
- **WHEN** `httpRoute.labels` also holds `dns.example.com/public: "true"`
- **THEN** the `HTTPRoute` carries that label and the chart's own labels
