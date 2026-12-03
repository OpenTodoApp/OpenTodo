// The project's website, which the app links to (About, Browse themes). A link is
// opened by the user; the app never requests these addresses itself.

export const WEBSITE_URL = 'https://open-todo.app'
export const DOCS_URL = 'https://open-todo.app/docs/'

/**
 * The theme library, told which instance to offer "Open in" for (theme-library D7):
 * only the origin, in the fragment, so it reaches neither the website's server logs
 * nor its analytics.
 */
export function themeLibraryUrl(origin: string): string {
  return `${WEBSITE_URL}/themes/#from=${encodeURIComponent(origin)}`
}
