# Design: setup code by default

## D1. Default flips, values stay
`required` and `off` keep their meaning; only the empty value moves from off to on. Templates and `.env` files that set either value behave as before.

## D2. Loopback exemption stays
A browser on the server itself, connecting directly, still needs no code. Docker's port publishing arrives from the bridge address, so a container opened from the host's browser asks for the code: the setup screen already explains `docker logs opentodo`.

## D3. Existing servers
The code is generated only while no account exists, so an upgrade of a server with an owner changes nothing.

Data model: none. Image size and memory: unchanged.
