// The way from the public demo to the project's website (OpenSpec demo-mode "Demo
// sign-in and banner"): in the banner, on the demo's sign-in card and on the expiry
// screen. The address is its own label, the same in every language. Rendered only
// where the server said it is a demo.
import { WEBSITE_URL } from '../lib/website'
import { LinkButton, type LinkButtonProps } from '../ui'

export function DemoWebsiteLink(props: Pick<LinkButtonProps, 'size' | 'className'>) {
  return <LinkButton external href={WEBSITE_URL} data-testid="demo-website" {...props}>open-todo.app</LinkButton>
}
