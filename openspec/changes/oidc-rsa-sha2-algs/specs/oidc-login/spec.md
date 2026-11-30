## MODIFIED Requirements

### Requirement: Sign-in through the provider
When a provider is configured, `GET /api/v1/auth/oidc/start` SHALL redirect to the provider using the authorization-code flow with PKCE, a single-use `state` and a `nonce`, and `GET /api/v1/auth/oidc/callback` SHALL exchange the code, verify the identity token (signature, issuer, audience, expiry, nonce) and start a session under the same cookie rules as password sign-in. Both routes SHALL be rate limited per client address. The token's signature SHALL be accepted only for the algorithms RS256, RS384, RS512, PS256, PS384, PS512, ES256 and EdDSA, verified with a key from the provider's published keys that has the token's `kid`, the key type the algorithm needs (`RSA` for the RS and PS algorithms, `EC` on P-256 for ES256, `OKP` Ed25519 for EdDSA), when the key names an `alg`, the token's `alg` and, when it names a `use`, `sig`; an RSA key SHALL have at least 2048 bits. `none`, HMAC and every other algorithm SHALL be refused.

#### Scenario: Successful sign-in
- **WHEN** a user completes the provider's login and returns to the callback with a valid code and matching state
- **THEN** the session cookie is set and the browser is redirected to the app

#### Scenario: Accepted signature algorithms
- **WHEN** the identity token is signed with RS256, RS384, RS512, PS256, PS384, PS512, ES256 or EdDSA by a matching key of the provider of at least 2048 bits for RSA
- **THEN** the signature is accepted and the sign-in continues with the other verification steps

#### Scenario: Refused signature algorithm
- **WHEN** the identity token's header names `none`, HS256 or any algorithm not in the accepted list, such as ES512
- **THEN** the token is refused before any key is used, the browser is redirected to the sign-in screen with an `oidc_failed` indication and no session is created

#### Scenario: Key does not match the algorithm
- **WHEN** the token names an RS or PS algorithm but its `kid` is an `EC` or `OKP` key, or the key names a different `alg` (an `RS256` key for an RS512 token), or the RSA key has fewer than 2048 bits
- **THEN** that key is not used, the signature is not verified, the browser is redirected to the sign-in screen with an `oidc_failed` indication and no session is created

#### Scenario: State mismatch or replay
- **WHEN** the callback carries a `state` that was not issued, has expired after ten minutes, or was already used
- **THEN** the response is a 400 `oidc_state_invalid` error (a browser navigation is instead returned to the sign-in screen with that indication) and no session is created

#### Scenario: Provider refuses or token invalid
- **WHEN** the provider returns an error, or the identity token fails any verification step
- **THEN** the browser is redirected to the sign-in screen with an `oidc_failed` indication, no session is created and nothing about the failure reason leaks beyond a generic message

#### Scenario: Provider not configured
- **WHEN** a client calls either route while no provider is configured
- **THEN** the response is a 404 `oidc_disabled` error
