## Context

Voice notes embed their recording with the image node (`![Voice note](attachment:id)`). Note pages show embedded raster images in place and list every other file as a download.

## Goals / Non-Goals

**Goals:** a guest hears a published voice note without downloading it.

**Non-Goals:** recordings on encrypted pages (the snapshot carries no files today); passage comments on pages (a separate decision of the person).

## Decisions

### D1 Audio in place
A file whose stored type is a single `audio/<subtype>` token (the same rule the app uses to serve media inline) is listed with `audio: true` and served inline, with the page file headers (`default-src 'none'; sandbox`, `nosniff`) and range requests through `http.ServeContent`. The page renders such an embed as `<audio controls preload="none">` named after the embed's text, and does not list it again among the downloads. The app's CSP already allows `media-src 'self'`.

## Risks / Trade-offs

- A guest can still save the audio → the same as for images; a published note is meant to be read and heard.
