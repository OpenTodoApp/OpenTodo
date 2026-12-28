# Two saved people who are one

## Why

An address book, a file and a name typed by hand easily leave the same person in People twice, with half of what is open on each page. The maintainer chose this on 2026-12-28 as one of six things worth taking from Monica.

## What Changes

- People says when two people may be the same: the same name, a nickname that is the other's name, the same email address, the same number with names that fit, or a surname one letter apart.
- The two are compared side by side. The user chooses the name to keep; everything else of both is kept, with the tasks, ties and links in notes. One Undo takes it back.
- **Two different people** is remembered on every device. Nothing ever merges alone.
- **Merge with…** in a person's menu merges two that were not suggested.
- `GET /api/v1/people/same`, `POST /api/v1/people/{id}/merge`, `ot people same`, `ot people merge`, and for AI apps `maybe_same` in `list_people` and `merge_people`.

## Impact

- Spec: `people`.
- Two additive fields on `person`: `merged_ids` and `distinct_ids`.
