// Builds the theme kit (OpenSpec change theme-library, design D8; site-bundle "Theme
// kit in the bundle"): web/src/lib/theme/kit.ts as one dependency-free ES module,
// with the format's JSON Schema and the shared examples beside it, so the themes
// repository's CI and the website read, check, colour and link themes exactly as
// the app of this version does. Uses the web app's own Vite (library mode, no
// externals, the derivation's reference table inlined); no new dependency.
//
//   theme-kit/
//     theme-kit.mjs                 the module (readTheme, parseTheme, validateTheme, migrate,
//                                   deriveTheme, checkTheme, encode/decodeThemeLink, …)
//     opentodo-theme.schema.json    the format's JSON Schema
//     examples/themes/              internal/themes/testdata: valid/, invalid/, template/, expected.json
//     examples/links.json           the shared theme link vectors
//     README.md
import { copyFileSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(import.meta.url)
const repoRoot = resolve(dirname(here), '..')

/** What the module exports, for the README and the bundle check. */
export const THEME_KIT_EXPORTS = [
  'readTheme', 'parseTheme', 'validateTheme', 'migrate', 'deriveTheme', 'checkTheme',
  'encodeThemeLink', 'encodeThemePayload', 'decodeThemeLink', 'decodeThemePayload', 'themePayloadOf', 'linkableKinds',
  'THEME_FORMAT', 'MAX_THEME_BYTES', 'MAX_THEME_FILE_BYTES', 'THEME_LINK_VERSION', 'MAX_LINK_PAYLOAD', 'MAX_LINK_JSON',
  'DERIVE_VERSION', 'GAMUT_TOLERANCE', 'THEME_TOKENS', 'CSS_TOKENS', 'cssName',
]

const README = `# OpenTodo theme kit

The app's own theme code, for tools that work with OpenTodo themes (the theme
library's checks, the website's previews). One ES module with no dependency; it
runs in current browsers and in Node 22, makes no request, reads no clock and
returns codes, never message text.

    import { readTheme, deriveTheme, checkTheme, encodeThemeLink } from './theme-kit.mjs'

    const r = readTheme(text)                 // a theme file: comments allowed, at most 64 KB
    if (!r.ok) console.log(r.error, r.path)   // the code and the key the app reports
    const resolved = deriveTheme(r.doc)       // every token, as the app colours it
    const failures = checkTheme(resolved)     // the pairs below their contrast minimum
    const link = await encodeThemeLink([r.doc], 'https://open-todo.app/themes/harbour/')

- \`readTheme\` reads a file as the app's importer does; \`parseTheme\` reads a document
  as written, as the server stores and measures it.
- A theme link carries one theme, or one light and one dark, in its fragment:
  \`#t=1.<base64url of raw DEFLATE of the JSON array>\` (docs/themes.md, "Theme links").
- \`examples/themes/\` holds the shared examples and \`expected.json\` (the code each one
  gives); \`examples/links.json\` the shared link vectors. The app and the server pass
  them; so does this module.
`

function copyDir(src, dst) {
  mkdirSync(dst, { recursive: true })
  for (const name of readdirSync(src)) {
    const s = join(src, name), d = join(dst, name)
    if (statSync(s).isDirectory()) copyDir(s, d)
    else copyFileSync(s, d)
  }
}

/** Builds the kit into `outDir` (created if needed). Returns the module's path. */
export async function buildThemeKit(outDir, root = repoRoot) {
  const { build } = await import(pathToFileURL(join(root, 'web/node_modules/vite/dist/node/index.js')).href)
  mkdirSync(outDir, { recursive: true })
  await build({
    root: join(root, 'web'),
    configFile: false,
    logLevel: 'warn',
    publicDir: false,
    build: {
      outDir,
      emptyOutDir: false,
      copyPublicDir: false,
      minify: false,
      sourcemap: false,
      reportCompressedSize: false,
      target: 'es2022',
      lib: { entry: join(root, 'web/src/lib/theme/kit.ts'), formats: ['es'], fileName: () => 'theme-kit.mjs' },
    },
  })
  copyFileSync(join(root, 'docs/themes/opentodo-theme.schema.json'), join(outDir, 'opentodo-theme.schema.json'))
  copyDir(join(root, 'internal/themes/testdata'), join(outDir, 'examples/themes'))
  copyFileSync(join(root, 'web/src/lib/theme/link.vectors.json'), join(outDir, 'examples/links.json'))
  writeFileSync(join(outDir, 'README.md'), README)
  return join(outDir, 'theme-kit.mjs')
}

if (process.argv[1] === here) {
  const out = resolve(process.argv[2] ?? 'dist/theme-kit')
  console.log(`theme kit: ${await buildThemeKit(out)}`)
}
