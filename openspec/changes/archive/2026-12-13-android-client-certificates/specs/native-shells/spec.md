# Spec Delta

## REMOVED Requirements

### Requirement: The Android app names a server that asks for a client certificate
**Reason**: The app now offers a client certificate installed on the phone; naming the server's request stays part of the new requirement.
**Migration**: See "The Android app offers a client certificate installed on the phone".

## ADDED Requirements

### Requirement: The Android app offers a client certificate installed on the phone
When the server, or a proxy in front of it, asks the Android app for a client certificate during the TLS handshake (mutual TLS), the app SHALL offer the certificate chosen for that host and port on this phone. With none chosen, a screen of the app SHALL open Android's certificate picker, which lists the certificates installed in Android's credential store, and SHALL remember the one chosen, keeping only its name; the key SHALL stay in Android's store and SHALL never be sent anywhere by the app. A background run SHALL never open the picker and SHALL offer the chosen certificate only.

The certificate SHALL be offered to every request of the app to that server: its pages, the offline copy, downloads, the sign-in question and the background runs. A certificate removed in Android's settings SHALL no longer be offered, and the next request SHALL ask again.

When no certificate is chosen or the server refuses the one offered, the first-run screen SHALL say that the server asks for a client certificate, or that it did not accept the one offered (which is then forgotten), and SHALL offer to choose one; the app's error screen SHALL say the server asks for a client certificate instead of "offline", and trying again SHALL open the picker again.

**Change server** SHALL forget every chosen certificate, and its dialog SHALL offer **Forget certificate** while one is chosen for the current server. Signing out SHALL keep the choice. A server that asks for a certificate but lets the connection through without one SHALL work as before. Nothing here touches task data, so it has no offline or convergence behaviour of its own.

#### Scenario: First connection to a server behind mutual TLS
- **WHEN** the user enters the address of a server behind a proxy that requires a client certificate, and has installed theirs in Android's settings
- **THEN** Android's certificate picker opens, and after choosing the certificate the app connects

#### Scenario: The choice is remembered
- **WHEN** the app is opened again later, or a widget's tick runs in the background
- **THEN** the chosen certificate is offered without asking

#### Scenario: The picker is cancelled
- **WHEN** the user cancels the picker on the first-run screen
- **THEN** the screen says the server asks for a client certificate and offers Choose certificate

#### Scenario: The server refuses the certificate
- **WHEN** the certificate offered is not accepted by the server during the first-run check
- **THEN** the screen says the server did not accept it, the choice is forgotten, and Choose certificate opens the picker

#### Scenario: Forget certificate
- **WHEN** the user chooses Change server, then Forget certificate
- **THEN** the server's data stays, and the next request of the server opens the picker again

#### Scenario: A server that only asks
- **WHEN** the proxy asks for a client certificate but accepts a connection without one, and none is chosen
- **THEN** the app connects as before
