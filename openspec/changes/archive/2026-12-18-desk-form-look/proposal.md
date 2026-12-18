# A request form's own look

## Why

A desk's public form (OpenSpec change `desk-forms`) shows only the form's name and its fields. A team that sends a client to `/f/<token>` wants the page to look like theirs: their logo, their name, a few words on what the form is for and when they answer, and their colour. Without it the page reads as someone else's tool, and clients hesitate to type their details into it. Desk stays inside OpenTodo (decided 2026-12-18 after weighing a separate app on the OpenTodoFamily model).

## What Changes

- **Four optional parts of a form's look**, set in the form builder by the desk's owner and admins (they publish the link, so they decide what strangers see):
  - `form.logo`: a picture, PNG or JPEG of at most 1 MB, uploaded through `PUT /api/v1/forms/{id}/logo` and removed through `DELETE`. Checked by its first bytes, re-encoded by the server, served at `/api/v1/forms/{token}/logo` with a fixed type and `nosniff`, and to the desk's members at `/api/v1/form-logos/{id}`. No SVG: a picture on a public page must carry no script.
  - `form.brand`: the name beside the logo, at most 60 characters on one line.
  - `form.intro`: an introduction under the form's name, plain text of at most 500 characters, line breaks kept, no links or markup.
  - `form.accent`: a colour, chosen with the app's accent picker and stored with the values derived for light and dark, so the page needs no colour code of its own.
- **The public page** (`/f/<token>`) draws the chosen layout, "A · Sobria": logo and name on top, then the form's name, the introduction, a rule and the form, on the page's own background. The colour goes only on the Send button, links and the focus ring. Embedded (`?embed=1`), the logo and name are left out, as the site around it already shows them. A form without a look looks as it does today.
- The request page and the request emails keep their current look: out of scope here.

Not **BREAKING**: four additive fields on the `form` entity, three new routes under existing policies, one public read-only route under the form's token. No new environment variable.

Out of scope: fonts, background pictures, custom CSS, colours beyond the accent, a look for the request page and emails, a look shared by all of a desk's forms, removing the app's name from the page title.

ROADMAP: not on the roadmap; follows `desk-forms` (#2497, umbrella #2501).

## Capabilities

### Modified Capabilities

- `request-forms`: ADDED "A form's look".
