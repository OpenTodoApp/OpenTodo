## 1. Delete on the heading

- [x] 1.1 `handleRowKey` calls the row's `remove` on Delete or Backspace, outside text fields and without modifiers (vitest `src/app/menus/useRowMenuShortcut.test.ts`)
- [x] 1.2 `SectionHeader` answers it with the menu's confirmation (`sectionDeleteConfirm`), only for an editor (vitest `src/app/sectionMenu.test.tsx`)
- [x] 1.3 `section.delete` in the shortcut registry; the menu item shows Delete; `make docs` regenerates `docs/keyboard.md`

## 2. Check

- [x] 2.1 `vitest` of the row keys, the section menu and the shortcut registry, `make openspec-validate`, `make docs-check`
