import { msg, translatedMap } from '../../lib/i18n'
import type { RowProperty } from '../../lib/types'

export const PROPERTY_LABEL = translatedMap<RowProperty>({
  date: msg('Date'), project: msg('Project'), labels: msg('Labels'), estimate: msg('Estimate'), assignee: msg('Assignee'),
  deadline: msg('Deadline'), start: msg('Start'), origin: msg('Origin'), energy: msg('Energy'), notes: msg('Notes'), priority_details: msg('Priority details'), workspace: msg('Workspace'),
})
