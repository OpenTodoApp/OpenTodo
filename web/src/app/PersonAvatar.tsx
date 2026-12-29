// An account's Avatar with its profile picture when this device knows one
// (OpenSpec change settings-refresh, design D10): every place that draws a
// person's initials uses it, so a picture shows everywhere at once.
import { useAvatarName, useAvatarSrc } from '../lib/avatars'
import { Avatar, type AvatarProps } from '../ui'

// The signed-in account's own avatar keeps its initials where the name beside it is "You".
export function PersonAvatar(props: Omit<AvatarProps, 'src'>) {
  return <Avatar {...props} name={useAvatarName(props.id, props.name)} src={useAvatarSrc(props.id)} />
}
