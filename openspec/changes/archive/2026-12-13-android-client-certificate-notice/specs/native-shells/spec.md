# Spec Delta

## ADDED Requirements

### Requirement: The Android app names a server that asks for a client certificate
When the server, or a proxy in front of it, asks the Android app for a client certificate during the TLS handshake (mutual TLS), the app SHALL offer none, as before, and SHALL say why the connection failed: the first-run check SHALL say that the server asks for a client certificate, which the app can't offer yet, and suggest using OpenTodo in the browser, and the app's error screen SHALL say the same instead of "offline". A server that asks for a certificate but lets the connection through without one SHALL work as before. Nothing here touches task data, so it has no offline or convergence behaviour of its own.

#### Scenario: A proxy that requires a client certificate
- **WHEN** the user enters the address of a server behind a proxy that requires a client certificate
- **THEN** the first-run screen says the server asks for a client certificate the app can't offer yet

#### Scenario: A server that only asks
- **WHEN** the proxy asks for a client certificate but accepts a connection without one
- **THEN** the check succeeds and the app connects as before
