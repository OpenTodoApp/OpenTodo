// A kept person's initials in their own colour (OpenSpec change people, design D6). Grey reads as
// nobody in particular, so a person whose id falls on it takes another colour.
import type { Person } from '../../lib/types'
import { Avatar, avatarHue, type AvatarProps } from '../../ui'

export const personHue = (id: string) => {
  let key = id
  while (avatarHue(key) === 'slate') key += '.'
  return avatarHue(key)
}

export function PersonFace({ person, ...rest }: { person: Pick<Person, 'id' | 'name'> } & Pick<AvatarProps, 'size' | 'className'>) {
  return <Avatar id={person.id} name={person.name} hue={personHue(person.id)} {...rest} />
}
