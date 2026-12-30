# Design

- **The address is the label.** "open-todo.app" says where the link goes, is the same in every language, and is short enough for a phone.
- **A button's shape, not a text link.** It has to be found by someone who is not looking for it; next to "Learn more" a second underlined text would not be.
- **Dismiss stays.** It hides the whole banner for the session as before; Settings, About still has the website.
- **One component**, `DemoWebsiteLink`, in the three places, each of which is rendered only when the server says it is a demo.
