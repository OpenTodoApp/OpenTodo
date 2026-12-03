// Playwright from this checkout's node_modules, else from the global npm root (CI
// installs it globally at the pinned version; cloud sessions have it preinstalled).
export async function loadPlaywright() {
  return import('playwright').catch(async () => {
    const { createRequire } = await import('node:module')
    const { execSync } = await import('node:child_process')
    return createRequire(execSync('npm root -g').toString().trim() + '/')('playwright')
  })
}
