---
title: Billable tasks
summary: Mark tasks or whole projects billable, write the text for the invoice from reusable snippets, and list what to bill.
audience: user
section: Guides
specs: [billable-tasks, filter-queries]
screens: [features/billing]
order: 36
---
# Billable tasks

<picture><source srcset="images/billing-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/billing-light.webp" alt="A billable task with two lines of billing text and the snippet Quote comparison suggested under the field."></picture>

When you bill some of your work to clients, mark those tasks **billable** and write the text that goes on the invoice right on the task.

## Turn it on

Open **Settings → Features** and turn on **Billing**. It is off by default and personal: each person on a team turns it on for themselves. Turning it off hides the controls, never a value.

## Mark tasks billable

- **One task:** open it and turn on **Billable** in its **Billing** group.
- **A whole project:** in the project menu, check **Billable tasks**. Every task of the project is billable, including tasks added later. Its sub-projects are not: check them on their own. A task of a billable project shows **Billable** on and greyed out, naming the project.

## Write the billing text

A billable task shows **Billing text**, a field of several lines. It is saved when you leave the field; Escape puts back what was saved. The text stays on the task if it stops being billable.

- **Add snippets** inserts several of your snippets at once, one per line, in the order of your list. A line that is already in the text is not added twice.
- **Suggestions while typing:** type a few letters on a line and matching lines appear under the field: your snippets first, then lines used in other billing texts you can see, the most used first. Use the arrows to choose one, Enter or Tab to take it, Escape to close the list. A team that shares a project gets each other's wording this way.

## Snippets

While Billing is on, **Billing snippets**, under Billing in Settings → Features, holds your reusable lines, one per line, for example:

```
Analyse scanner problem
Install updates
Assign fixed IP address
Instructions for Scan to Mail
Misc. tests
```

Blank lines and duplicates are dropped when you leave the field. You can keep up to 100 snippets of up to 200 characters. Snippets are yours: they sync to your devices, not to other people's.

## List what to bill

The filter term `billable` matches tasks that are billable by their own flag or their project's; `!billable` matches the others. Save `billable & completed = last week` as a [view](filters.md) for the work to invoice.

## Offline, sync and encryption

Every change works offline and syncs like any edit. The billing text and your snippets are text you wrote, so an [encrypted account](e2ee.md) encrypts them.

## API and assistants

Tasks carry `billable` and `billing_text`, projects `billable`, in the [REST API](api.md#task-fields). Assistants and agents read and write both task fields through their task tools.
