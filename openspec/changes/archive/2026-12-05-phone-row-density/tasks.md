## 1. The phone row's height

- [x] 1.1 `--phone-row` (48 px, 44 px under `data-density="compact"`) and `--phone-row-pad` in `web/src/index.css`; `PhoneRow`'s check, tick box, mark, open control, inline field, end cell and fold use them instead of `h-14`. Verify: `npx vitest run src/phone/phoneRowDensity.test.tsx src/phone/phoneScreens.test.tsx` (the values and the classes; fails before the change).
- [x] 1.2 Look at it. Verify: `make shots SCREENS=inbox,project WIDTHS=390` before and after, light and dark, and in Compact; the rows are 48 and 44 px and no target is under 44 px.
- [x] 1.3 Gates. Verify: `npm run typecheck`, `npm run lint`, `npx vitest run src/phone src/ui/tokens` and `npm run build` in `web/`.
- [x] 1.4 Changelog fragment `changelog.d/Changed/phone-row-density.md`.
