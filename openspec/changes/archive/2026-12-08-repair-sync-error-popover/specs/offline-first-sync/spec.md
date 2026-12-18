## ADDED Requirements

### Requirement: Copy safe sync diagnostics

The sync status SHALL offer retry and a copyable diagnostic containing bounded operational fields. It SHALL exclude server response bodies and report success only after copying succeeds.

#### Scenario: Rejected copy

- **WHEN** the platform cannot write to the clipboard
- **THEN** the status does not indicate that the report was copied
