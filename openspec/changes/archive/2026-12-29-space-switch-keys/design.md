## Decisions

### D1. Every space has a key, named in the switch's tooltip

The keys that already open a space's home are reused (Tasks: the start view, `g Shift+V`; Notes `g e`; Habits `g Shift+H`). Goals and People get `g Shift+G` and `g Shift+O`: `g g` is vim's first task, `g p` Process Inbox and `g Shift+P` All projects. Like `g Shift+H`, they do nothing while their space is off. The tooltip of each option (row and rail) shows the key with the same `KeySequence` as every icon control's tooltip; tooltips show keys whether hints are on or off, so the switch now follows "Shortcut hints live in tooltips and menus". No badge is printed inside the icon squares: they have no room for "G then Shift+G", and a new badge layout would need a workbench proposal.

### D2. The selected name shows only when it fits

The other options keep 44 px (#3834). A hidden copy of the selected name is measured against the row's width less the other options, the icon and the padding, again on resize; when it does not fit, the selected option shows its icon alone with its selected background. Without a layout (tests, first paint) the name shows. No data model impact, no dependency.
