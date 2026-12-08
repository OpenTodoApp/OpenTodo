## 1. Name

- [x] 1.1 The row's link item is named "Open link <name>, <host>", or "Open link <host>" when the name is the host (vitest `src/app/taskRow.test.tsx`)
- [x] 1.2 The accessibility gate reports no label-content-name-mismatch on Today, the filter and the label at 1280 px (`A11Y_ONLY=1 ONLY=today,filter,label WIDTHS=1280 TEXT_SIZE=20 node scripts/ux-audit/tour.mjs`)

## 2. Check

- [ ] 2.1 `make check` passes on the pull request (CI)
