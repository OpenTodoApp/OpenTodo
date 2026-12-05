# The bridge contract

Every JSON payload that crosses the bridge between the web app and the native apps is defined once here, as JSON Schema, and generated into TypeScript, Kotlin and Swift (bridge-contract D1, D2). Neither side writes a payload type by hand.

| Path | What it holds |
| --- | --- |
| `schema/*.json` | The definitions, one file per family (reminders, widgets, focus…). `x-methods` maps a bridge method to its payload. |
| `fixtures/*.json` | The exact strings the web app hands a shell, written by `web/src/lib/shellBridge.fixture.test.ts` and read by the Android, iOS and Go tests. Each payload is validated against its definition. |
| `VERSION` | The contract version: what a shell reports as `schema`, and the highest `x-since` allowed. Raised by one when a release adds to the contract. |
| `released.json` | The shape of the last released contract, for the additive rule. Updated by `node scripts/bridge-contract.mjs --release` when a release is prepared. |

Generated, committed, never edited by hand:

- `web/src/generated/bridge.ts`: types, `BridgeMethods` and the `SINCE` table.
- `web/src/generated/bridgeSchema.ts`: the schema and `validate(name, value)`, for tests and lazy chunks only.
- `mobile/android/app/src/main/java/app/opentodo/contract/*.kt`: data classes with `fromJson`, `parse` and `toJson` over `org.json`, and enums with `fromWire`.
- `mobile/ios/Shared/Contract/*.swift`: `Codable` structs and enums, with `validate()` and `Contract.decode`.

## Changing the contract

1. Edit or add a definition in `schema/`.
2. Run `make bridge-contract`.
3. Commit the schema and the generated files together. `make repo-check` fails when they differ.

## The supported subset

`type` (`object`, `array`, `string`, `integer`, `number`, `boolean`), `properties`, `required`, `additionalProperties` (`false` with properties, or a schema for a string-keyed map), `enum` (strings, only as a definition of its own), `const`, `items` with `maxItems` (required), `minLength`, `maxLength`, `pattern`, `$ref` to a definition, `oneOf` of `$ref`s told apart by a `const` `kind`, `description` and `x-since` (required on each definition: the contract version that added it). There is no `null`: a value that can be missing is an optional field. Anything else fails the generator with the file and the path.

For the version 2 channel (bridge-contract D4): a property `{ "type": "object", "x-payload": true }` holds a JSON object whose definition the message's `name` picks, read in a second step (TypeScript `Record<string, unknown>`, Kotlin `JSONObject`, Swift `ContractRaw` with `decode(_:)`). A file's `x-channel` names the channel's `views`, `intents` and `events`, each with `since` and the definitions of its `args` and `data`, and for an event `from` (`page` or `shell`). The generator writes them to `CHANNEL` (TypeScript) and `Contract` (Kotlin, Swift), with `VERSION`.

## The additive rule

A released shell keeps working with a newer web app, so a change may add definitions, optional fields, enum values, `oneOf` variants and channel names, and nothing else. Removing or renaming a field or a channel name, changing its type, or making a field required fails the check. The web app reads the shell's contract version and sends nothing newer than `x-since` allows. Shells ignore fields they do not know. An enum value they do not know, or another value in an optional `const` field (such as `urgent: true`), reads as absent; an unknown enum value is dropped from an array; in a required field it refuses the payload, like a value of the wrong type or out of range. So a new enum value can only go into an optional field or an array unless the web app checks the shell's version first.
