---
title: Formulas and diagrams
summary: Write a formula in LaTeX or a diagram in Mermaid inside a note, and the note draws it.
audience: user
section: Guides
specs: [rich-text-editing]
screens: []
order: 18
---
# Formulas and diagrams

<picture><source srcset="images/formulas-diagrams-dark.webp" media="(prefers-color-scheme: dark)"><img src="images/formulas-diagrams-light.webp" alt="A project note with a formula and a four-step diagram drawn in place."></picture>

A note can hold a formula or a diagram. Type `/` and choose **Formula** or **Diagram**, or write a code block yourself:

- A block whose language is `math` (or `latex`, `tex`) is drawn as a formula, written in LaTeX: ```` ```math ```` then `a^2 + b^2 = c^2`.
- A block whose language is `mermaid` is drawn as a diagram, written in [Mermaid](https://mermaid.js.org/intro/syntax-reference.html): flowcharts, sequences, Gantt charts, mind maps and the other Mermaid kinds.

While you write, the source stays editable and the drawing follows under it after a short pause. Where the note is read, in a project, a comment or a public note page, the drawing takes the place of the source; **Copy** still copies the source ([Copy a code block](copy-code-blocks.md)). When something does not parse, the block says it could not draw it and keeps the source on screen.

The note stores the block as you wrote it, so it reads the same in exports, in a [Markdown vault](vault.md) and in other Markdown apps. Drawing happens on your device and works offline; nothing is sent anywhere. Formulas between `$` signs inside a sentence are not drawn, so prices stay prices.
