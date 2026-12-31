# Design

## D1. The bundler already knows what a story shows

`storybook build --stats-json` writes each module with the modules that import it. `scripts/ui-check/affected.mjs` walks from the changed files up to the story files. It chooses all of them when a changed file reaches the preview, which wraps every story, or when it cannot tell: the workbench, `web/public`, a dependency, the Playwright version, the checks themselves, a deleted picture.

Two files are narrower than the graph says. A catalog is imported by the preview, but a story is in English unless it names its language, so a catalog brings the stories in that language. A new baseline brings its own story.

Over 70 of the 227 interface pull requests of 23 to 30 December this leaves out a third of the comparisons: half of them change a shared file and still reach most stories. The rest take one or two runners instead of three.

A story the walk misses is compared at night, and a red night opens an issue.

## D2. Static Go checks beside the tests

They need no web build and no server binary. The server job then runs the tests, the build, the smoke tests and the contract tests, about 5.5 minutes.
