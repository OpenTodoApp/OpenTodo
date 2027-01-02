---
name: suggest-feature
description: Use when asked to suggest, request, propose or post a feature, an idea or an improvement for OpenTodo on GitHub, or to add support to an existing OpenTodo feature request.
---

# Suggesting a feature

The person's idea, in their scope, as a discussion in the [Ideas category](https://github.com/OpenTodoApp/OpenTodo/discussions/categories/ideas) of `OpenTodoApp/OpenTodo`, and only when it isn't already there. People vote on ideas there; the maintainer turns the ones they pick into issues. Ideas for Family, Read and Wall go to the same place.

## 1. Route it

- **A new language:** the Translation issue template, not this.
- **Something broken:** the `report-bug` skill.
- **An idea, clear or still vague:** continue.

## 2. Check it isn't already there

Look in both places: ideas are discussions, and what was picked (and every request from before 2027) is an issue.

```sh
gh api graphql -f q='repo:OpenTodoApp/OpenTodo <two or three key words>' -f query='query($q: String!) { search(query: $q, type: DISCUSSION, first: 20) { nodes { ... on Discussion { number title url closed upvoteCount } } } }'
gh issue list -R OpenTodoApp/OpenTodo --state all --search "<two or three key words>" --limit 20
ls openspec/changes
```

Search two or three wordings. Open every candidate before you mention it. Its state and its **last** comment say where it stands:

```sh
gh issue view <n> -R OpenTodoApp/OpenTodo --json number,title,state,stateReason,body,comments
```

| What you find | What to do |
|---|---|
| Issue closed as done | Tell the person it shipped and in which release; post nothing |
| Open discussion or issue, same idea | Tell them to vote for it (the arrow on a discussion, 👍 on an issue); comment only if they add something it lacks |
| An open `openspec/changes/<name>` | Tell them it's being worked on, without a date; link it |
| Issue closed as not planned | Tell them why it was declined before writing a new one |
| Nothing | A new discussion |

The issue's state wins over `openspec/changes`, which can lag behind a release.

## 3. Draft in their scope, with these headings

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

- Name related discussions and issues only after opening them in step 2.
- One idea per discussion.
- The bar is "simple purpose, simple design" (`AGENTS.md`): a small first version reads better than a full system.
- If they want to build it, say so in the text. Building starts once the idea is picked, with an OpenSpec change (`CONTRIBUTING.md`, "Specs first").
- A title that names the feature: `Optional completion animation before a ticked task leaves the list`.

## 4. Hand it over

Show the person the exact title and text, with [the page that opens a new idea](https://github.com/OpenTodoApp/OpenTodo/discussions/new?category=ideas). The page is a form: say which app to choose, and give the text field by field, with the open questions at the end of "What would you like to happen?". They paste it and post it themselves: an idea is a conversation in their name, and they get the replies.
