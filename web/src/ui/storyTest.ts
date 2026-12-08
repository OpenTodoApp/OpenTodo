// Stories as tests (design-workbench-hardening, "Interaction states are shown in stories"): a
// unit test imports a story module and composes it with the workbench's preview (theme frame,
// frozen clock, language), so one story is the source of both the workbench and the test.
// Call it at the top level of a test file; it registers the preview's setup for that file.
//
// Not part of the shared vitest setup: the preview loads the stylesheet and the catalogs, which
// a test that composes no story does not need.
import { composeStories, setProjectAnnotations } from '@storybook/react-vite'
import { beforeAll } from 'vitest'
import * as preview from '../../.storybook/preview'

const annotations = setProjectAnnotations(preview)

export function storiesOf<T extends Parameters<typeof composeStories>[0]>(stories: T) {
  beforeAll(annotations.beforeAll)
  return composeStories(stories)
}
