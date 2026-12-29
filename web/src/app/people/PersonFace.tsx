// A kept person's face: their photo, or their initials in their own colour (OpenSpec changes people,
// design D6, and person-pictures, D3). Grey reads as nobody in particular, so a person whose id falls
// on it takes another colour.
import { isPictureURL } from '../../lib/personPictureUrl'
import type { Person } from '../../lib/types'
import { Avatar, avatarHue, type AvatarProps } from '../../ui'

export const personHue = (id: string) => {
  let key = id
  while (avatarHue(key) === 'slate') key += '.'
  return avatarHue(key)
}

export function PersonFace({ person, ...rest }: { person: Pick<Person, 'id' | 'name'> & Partial<Pick<Person, 'photo'>> } & Pick<AvatarProps, 'size' | 'className'>) {
  return <Avatar id={person.id} name={person.name} hue={personHue(person.id)} src={isPictureURL(person.photo) ? person.photo : undefined} {...rest} />
}
