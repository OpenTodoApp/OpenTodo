---
name: suggest-feature
description: Use when asked to suggest, request, propose or post a feature, an idea or an improvement for OpenTodo on GitHub, or to add support to an existing OpenTodo feature request.
---

# Suggesting a feature

The person's idea, in their scope, in the shape of `.github/ISSUE_TEMPLATE/feature_request.yml`, on `OpenTodoApp/OpenTodo`, and only when it isn't already there.

## 1. Route it

- **Still vague, or a question** ("would it make sense to…"): Discussions, which `.github/ISSUE_TEMPLATE/config.yml` names for ideas before an issue.
- **A new language:** the Translation template, not this one.
- **Something broken:** the `report-bug` skill.
- **A clear request:** continue.

## 2. Check it isn't already there

Pass `-R OpenTodoApp/OpenTodo` to every `gh` command, even inside the clone: without it `gh` can search another repository.

```sh
gh issue list -R OpenTodoApp/OpenTodo --state all --search "<two or three key words>" --limit 20
grep -in "<key word>" ROADMAP.md
ls openspec/changes
```

Search two or three wordings. Open every candidate before you mention it:

```sh
gh issue view <n> -R OpenTodoApp/OpenTodo --json number,title,state,stateReason,body,comments
```

Its state and its **last** comment say where it stands. Early comments are history: an issue that was "claimed" in March may have shipped in May.

| What you find | What to do |
|---|---|
| Closed as done | Tell the person it shipped and in which release; post nothing |
| Open, same idea | Comment only if they add something it lacks; otherwise tell them to react with 👍 |
| On `ROADMAP.md` or an open `openspec/changes/<name>` | Tell them it's planned; link it |
| Closed as not planned | Tell them why it was declined before writing a new one |
| Nothing | A new issue |

The issue's state wins over `ROADMAP.md` and `openspec/changes`, which can lag behind a release.

## 3. Draft in their scope, with the template's headings

Write the problem and the behaviour the person asked for. Something you think it also needs (notifications, API fields, settings, edge cases) is not theirs: list it under **Open questions**, each as a question, or ask them before drafting.

```markdown
### What problem would this solve?
The situation and why it hurts, in a few sentences.

### What would you like to happen?
The behaviour they asked for. Where it lives (Settings → Appearance, the task row…).

### Alternatives or workarounds you considered
What they do today, and why it falls short.

### Open questions
- Should it also …?
```

- Name related issues only after opening them in step 2.
- One feature per issue. Two ideas: two issues.
- The bar is "simple purpose, simple design" (`AGENTS.md`): a small first version reads better than a full system.
- If they will build it, end with "I'd like to build this. As it changes behaviour, I'll start with an OpenSpec change once the direction is agreed." (`CONTRIBUTING.md`, "Specs first").
- A title that names the feature: `Optional completion animation before a ticked task leaves the list`.

## 4. Show it, then post

Show the person the exact title and body and wait for their OK. If they already said to post without seeing it, post, then show them the posted text with the link. Either way:

```sh
gh issue create -R OpenTodoApp/OpenTodo --title "<title>" --body-file <file>
```

No `--label`: triage labels issues. Give them the link; a video or screenshot can be added by editing the issue on GitHub.
