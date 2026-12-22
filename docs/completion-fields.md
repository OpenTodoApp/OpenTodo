---
title: Completion fields
summary: Release, completion method and completion note on completed tasks.
audience: user
section: Guides
specs: []
screens: []
order: 70
---
# Completion fields

<picture><source srcset="images/group-and-order-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/group-and-order-light.webp" alt="A completed task with its completion fields in the details panel."></picture>

Completed tasks can record three extra fields. They are hidden on open tasks and appear again when a task is completed again.

- **Release**（是否发布）: a boolean, off by default. It is shown in Completed's rows (toggle **Show release column**) and edited in the task details.
- **Completion method**（完成方式）: a single choice among **修改完成**, **不是问题**, **暂不处理**, **无法复现**, **重复问题** and **其他**. Leaving it empty and saving stores **修改完成**.
- **Completion note**（完成说明）: required when the method is not **修改完成**; it can be cleared when the method returns to **修改完成**.

Completed's **Display options** filter by any combination of completion methods and by release state, alongside projects, grouping and order. The completion method is always a column in the Completed list; the release column can be hidden.

The same fields are available to API clients and assistants: `PATCH /api/v1/tasks/{id}` (agent token) accepts `release`, `completion_method` and `completion_note`; `GET /api/v1/tasks/{id}` and the task collection return them; and the MCP tools `update_tasks`, `get_task`, `list_tasks` and `search_tasks` read and write the same three fields.
