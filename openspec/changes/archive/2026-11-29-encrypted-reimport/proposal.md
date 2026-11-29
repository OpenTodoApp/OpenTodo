# Proposal

## Why

The readable copy (`readable-export`) gives an encrypted account a JSON file it can read. Importing that file back into an encrypted account sends every title and note to the server in plaintext, because the import runs there; a device then encrypts the text on sight, which seals text the server chose, and the plaintext stays in the history until a purge ([#2108](https://github.com/OpenTodoApp/OpenTodo/issues/2108), `readable-export` design D5). The owner chose option 2 of D5: structure on the server, content on the device.

## What Changes

- **Two phases for an encrypted account.** When the account encrypts and the file is an OpenTodo JSON export, the device reads the file itself and takes every content value out before anything is uploaded (preview and import alike). The server imports what is left, the structure, as today.
- **The job's id map.** A new read, `GET /api/v1/import/jobs/{id}/items`, returns the job's source id, entity, entity id and action per written item (already recorded in `import_items`). Additive, signed in, the job's owner only.
- **Content written on the device.** Once the job is finished and the device holds the imported rows, it writes the content values it kept from the file through the normal write path, so each one is sealed at upload with its operation's own timestamp. It writes only values from the file, only to items the job created or updated, and only to the id the file names.
- **A content option.** `options.content: "device"` tells the server the file comes without content; the server then refuses a non-own format and drops any plaintext content value it still finds, so none is stored or logged.
- **What can't go this way is left out and counted:** routines (their step text is not sealed on any device yet), attachments (name, type and link address are fixed when created) and guest replies (the guest's name is fixed when created). The preview and the result say how many.
- **Resume and undo.** The content waits on the device until it is written; leaving the screen or reloading resumes it. Undo tombstones what the job created, content included, and the device drops content of an undone job.
- **Plain accounts and other formats are unchanged.**

No **BREAKING** change: one additive route, one additive option, no op schema change, no environment variable.

**Out of scope:** foreign formats (CSV, Todoist and the rest) and the ZIP export into an encrypted account, which still go through the server in plaintext as documented; sealing routine step text on the device (`routines` spec) and routines in this import; attachments in this import; resuming the content phase on another device.

ROADMAP.md: none of its rows; this closes the gap left by `readable-export` D5 for #2108.

## Capabilities

### New Capabilities

### Modified Capabilities

- `data-import`: own-format imports with content written on the device, the job's item map, and what such an import leaves out.
- `end-to-end-encryption`: re-importing a readable copy no longer sends its text to the server.

## Impact

- **Server:** `internal/importer` (option, planning, items read), `internal/httpapi` (route, OpenAPI, v1 surface).
- **Web:** a new `web/src/lib/importContent.ts`, `web/src/app/ImportScreen.tsx`, `web/src/lib/api.ts`, `web/src/lib/types.ts`, the catalogs in `web/src/locales/`.
- **Docs:** `docs/e2ee.md`, `docs/import-export.md`, `docs/import-steps.md` or the import page that covers own exports, `docs/api.md`.
- **Dependencies:** none.
