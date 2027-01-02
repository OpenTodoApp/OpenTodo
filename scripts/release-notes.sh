#!/bin/sh
# Print the CHANGELOG.md section for a version (without the leading "v"), plus
# install pointers, for the GitHub release body. Fails if the section is missing,
# so a tag cannot be released without notes.
set -eu
version="$1"
file="${2:-CHANGELOG.md}"
section=$(awk -v v="$version" '
  /^## \[/ { if (found) exit; if (index($0, "## [" v "]") == 1) { found = 1; next } }
  /^\[[^]]+\]: / { if (found) exit }
  found { print }
' "$file")
if [ -z "$(printf '%s' "$section" | tr -d '[:space:]')" ]; then
  echo "release-notes: no section for $version in $file" >&2
  exit 1
fi
# Relative links (docs/…, CHANGELOG.md) do not resolve in a release body: point
# them at the tagged tree instead. Absolute URLs, anchors and mailto stay.
printf '%s\n' "$section" | sed -E "s#\]\((\./)?([A-Za-z0-9_][^):]*)\)#](https://github.com/OpenTodoApp/OpenTodo/blob/v$version/\2)#g"
cat <<NOTES

---

**Install**

- Docker: \`docker run -d -p 8080:8080 -v opentodo:/data ghcr.io/opentodoapp/opentodo:$version\`
- Binary: download \`opentodo-<os>-<arch>\` below, then run it (data goes to \`./data\`).
- Command-line client: \`ot-<os>-<arch>\`. Browser extension: \`opentodo-browser-extension-chrome.zip\` and \`opentodo-browser-extension-firefox.zip\`.

Verify downloads with \`sha256sum -c SHA256SUMS\`. Self-hosting guides: [docs/self-hosting](https://github.com/OpenTodoApp/OpenTodo/tree/v$version/docs/self-hosting). The API description of this release is \`openapi.json\` below.

OpenTodo is free and always will be. If it helps you, you can [buy a coffee](https://buymeacoffee.com/pixari) or [sponsor it](https://github.com/sponsors/pixari); [what it costs and where the money goes](https://open-todo.app/support/).
NOTES
