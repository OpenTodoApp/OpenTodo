# Spec Delta

## MODIFIED Requirements

### Requirement: Unlocking the account key on the user's machine
For an account with end-to-end encryption, `ot encryption unlock` SHALL read the passphrase without echo (or the recovery key with `--recovery`, or either from `--passphrase-file`), fetch the wrapped key record with the profile's token, which SHALL be the person's own `full`, `agent` or `admin` token, accept the record only within the key-derivation bounds devices accept, unwrap the account key on the user's machine and store it with its key version in an owner-only file, one per profile.

#### Scenario: Unlock with the passphrase
- **WHEN** the user runs `ot encryption unlock` for an encrypted account with a `full` or `agent` token and types the correct passphrase
- **THEN** the key is stored owner-only for that profile, `ot encryption status` reports `unlocked`, and the server received only the token-authenticated read of the wrapped key record

#### Scenario: Wrong passphrase
- **WHEN** the typed passphrase cannot unwrap the key
- **THEN** the command exits with a non-zero status naming the problem, stores nothing, and after 5 failures within a minute waits before trying again

#### Scenario: Account without encryption
- **WHEN** the user runs `ot encryption unlock` for an account that has no key record
- **THEN** the command exits with a non-zero status saying the account is not encrypted and stores nothing

#### Scenario: Token missing or revoked
- **WHEN** the profile's token is missing, unknown or revoked
- **THEN** the key record request is refused with 401, the command exits with the authentication status and stores nothing

#### Scenario: Profile with a read token
- **WHEN** the profile holds a `read` token and the user runs `ot encryption unlock`
- **THEN** the key record request is refused with 403 `insufficient_scope`, the command exits non-zero saying that unlocking needs a `full`, `agent` or `admin` token, for example through `OPENTODO_TOKEN` for this one command, and stores nothing

#### Scenario: Unlocked once with another token
- **WHEN** the user runs `OPENTODO_TOKEN=<full token> ot encryption unlock` for a profile that holds a `read` token, then starts `ot mcp --decrypt` with that profile
- **THEN** the key is stored for the profile and the bridge reads and decrypts with the profile's `read` token

#### Scenario: Key derivation out of bounds
- **WHEN** the server serves a key record with an iteration count outside the accepted range
- **THEN** unlocking fails with the out-of-range error and nothing is stored

#### Scenario: Lock
- **WHEN** the user runs `ot encryption lock`
- **THEN** the stored key for that profile is deleted and a decrypting bridge started afterwards refuses to start

## ADDED Requirements

### Requirement: The unlocked key stays on the user's machine
The passphrase, the recovery key and the account key SHALL never be sent to the server, printed or written to any file other than the profile's key file. After 5 failed unlock attempts within a minute further attempts SHALL be delayed. `ot encryption lock` SHALL delete the stored key; `ot encryption status` SHALL report `locked`, `unlocked` or `stale` (the stored key's version differs from the account's) without printing key material. Unlocking needs the network, like every CLI command.

#### Scenario: Stale key
- **WHEN** the passphrase was changed on another device after the user unlocked, and the user runs `ot encryption status`
- **THEN** it reports `stale` and prints no key material

#### Scenario: Offline unlock
- **WHEN** the user runs `ot encryption unlock` while the server cannot be reached
- **THEN** the command exits with the unreachable-server status and stores nothing
