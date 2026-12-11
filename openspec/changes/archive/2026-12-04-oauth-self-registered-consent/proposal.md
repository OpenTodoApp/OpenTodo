# Proposal

## Why

Dynamic client registration is anonymous, and its redirect addresses are shared platform hosts (Google's `oauth-redirect*.googleusercontent.com`, ChatGPT's and Claude's callbacks). Anyone can register a client for one of them under any name, such as "OpenTodo Official Backup", point it at their own connector, and send a signed-in person the authorize link. The consent screen showed that name as the app's identity ("Connect OpenTodo Official Backup to your account?"), so a person could be talked into pressing Allow and give the attacker's connector read access. The name was also what Connected apps and the `MCP:` access token showed afterwards. A security audit of the MCP OAuth work (#876) found this consent-phishing risk.

## What Changes

- A self-registered client is shown under the name of the platform its registered redirect addresses belong to (Gemini, ChatGPT, Claude), derived on the server from the stored addresses, never under the name the registrant chose. A client whose addresses belong to no single platform is shown as the host of its first address.
- The consent screen's title and its "Only allow this if you started connecting {app} yourself just now" line use that platform name. The claimed name, when it differs, appears only quoted in the secondary line: "This app registered itself with your server as “…”."
- Connected apps in Settings and the name of the access token (`MCP: Gemini`) use the same platform name.
- A client an owner creates in Settings keeps the name the owner gave it.

Out of scope:
- Binding the authorize request to a flow the person started in this browser.
- The owner's list of registered clients in Settings, which keeps the stored name with its "Registered by the app" badge so an owner can audit what was registered.
- Changing what registration stores; existing rows need no migration.

No ROADMAP item; this hardens `mcp-oauth` and `mcp-oauth-connector-redirects`. No new environment variable, no op-log change.
