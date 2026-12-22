// Completion metadata of a task: whether it was released, how it was completed
// (修改完成 by default) and the note required for any other method. Only completed
// tasks show or edit these fields; the stored values stay on the task when it is
// reopened and appear again when it is completed.
import type { Task } from './types'

export const COMPLETION_METHODS = ['修改完成', '不是问题', '暂不处理', '无法复现', '重复问题', '其他'] as const
export type CompletionMethod = (typeof COMPLETION_METHODS)[number]
export const DEFAULT_COMPLETION_METHOD: CompletionMethod = '修改完成'

/** The method a completed task reads as: an empty stored value defaults to 修改完成. */
export function completionMethodOf(task: Pick<Task, 'completion_method'>): string {
  return task.completion_method || DEFAULT_COMPLETION_METHOD
}

/** Whether a method needs a reason. */
export function completionNeedsNote(method: string): boolean {
  return !!method && method !== DEFAULT_COMPLETION_METHOD
}
