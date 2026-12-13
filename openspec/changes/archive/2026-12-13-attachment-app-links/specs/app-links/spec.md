## MODIFIED Requirements

### Requirement: Links open for the viewer's list only
A note or comment link, a `url` origin and a link attachment whose URL is an app link SHALL be stored as written, and SHALL be clickable for a viewer only when the viewer's own list allows its scheme. The first time a scheme opens on a device, a confirmation SHALL show the full link with **Open** and "Don't ask again for `<scheme>:`". An app link SHALL carry no address the browser can follow: a click, a middle click, Enter, a tap, and a plain click in a read-only note SHALL each open it only through that confirmation. The assistant tools SHALL never write an app link as an origin, and an import SHALL never restore the list of schemes.

#### Scenario: Shared project
- **WHEN** Ana, who allowed `zotero`, and Ben, who did not, view the same task whose origin is `zotero://select/items/ABC`
- **THEN** Ana's chip opens it after the first confirmation on her device, and Ben's chip is plain text

#### Scenario: A read-only note
- **WHEN** Ben, who allowed `shortcuts`, views a read-only note of Ana's with a `shortcuts://run-shortcut?name=X` link and clicks it, or middle-clicks it
- **THEN** the confirmation shows the full link first, and nothing opens until he chooses Open

#### Scenario: A link attachment
- **WHEN** Ben, who did not allow `obsidian`, opens a link attachment `obsidian://open?vault=V&file=Note` that Ana added to a shared task
- **THEN** nothing opens and he is told which Settings page lists the apps, while for Ana it opens after the first confirmation on her device
