---
title: Service desk
summary: Turn a shared project into a desk where clients open requests through a public form, follow them on a page of their own and talk with your team, without an account.
audience: user
section: Guides
specs: [service-desks, request-forms, task-pages, comments]
screens: [features/desk]
order: 76
---
# Service desk

<picture><source srcset="images/request-form-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/request-form-light.webp" alt="A request form as a client sees it: the logo and the name Studio Verdi, the form's name Printer support, an introduction, then the fields Subject, Details, Your name and Your email, and a Send button in the form's colour."></picture>

A desk is a project that takes requests from people without an account: clients, tenants, the rest of the office. They fill in a form, get a page where they follow their request, and talk with your team there.

Desks are off until the server owner turns on **Desk** in **Settings → Features**, under Work. Only the owner sees that switch; it applies to everyone on the server. Scripts can do the same through the [API](api.md#service-desks). Desks are not available on an account with [end-to-end encryption](e2ee.md): the server has to read requests to serve forms, pages and emails.

## Make a desk

Open the project's menu, then **Desk…**, and turn on desk mode (owner and admins). A task with a requester is a **request**, with a status: New, Open, Waiting, Resolved or Closed. It shows as a property, as a board column choice and in [filters](filters.md) as `request` or `request: waiting`.

## Build a form

In **Desk…**, choose **New form**. A form has a name and up to 20 fields, each filling a task field (title, description, priority, do date, deadline) or one of the project's [custom fields](custom-fields.md), with a label, optional help and Required. Every form asks for the requester's name and email. The preview on the right shows the form as clients see it.

The owner and admins also choose what every request starts with (section, assignee, priority, labels), where the visitor goes after sending, whether files can be attached, and whether a request waits until its requester confirms their email address.

### Give it your look

Under **Look**, the owner and admins can add a **logo** (a PNG or JPEG of up to 1 MB), the **name beside the logo**, an **introduction** of up to 500 characters and a **colour**. The colour goes on the Send button, links and focus, and is adjusted to stay readable in light and dark. Every part is optional: a form without a look shows only its name and fields. When the form is embedded in a site, the logo and name are left out, as the site already shows them.

## Publish it

**Share** gives the form a link, an embed snippet for the sites you allow, and a QR code. Anyone with the link can open the form, so share it like a key; **Revoke** stops it at once.

## Requests and replies

A request arrives as a task with status New. Its requester gets a **request page** with its status and the replies meant for them. In the task, a comment is an **internal note** unless you write it with **Reply to requester**; the requester never sees internal notes. When the requester answers a waiting request, it goes back to Open.

With [outgoing email](email.md) and email confirmation on, the requester gets the page's link by email, and a message for each reply and when the request is resolved. Without confirmation, the page's link is shown once after sending, and nothing is ever emailed to the typed address.

## Limits

A form takes 10 submissions an hour from one address, 200 requests a day and up to 3 files of 10 MB each. The API is in [Service desks](api.md#service-desks).
