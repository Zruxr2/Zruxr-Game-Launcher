# Secret tab (GitHub list)

The Secret tab is locked behind a code. After it is entered, the tab shows a list of GitHub projects as cards.
The list is a file you keep yourself, so no repository names are in the app or on GitHub.

## Set up
1. Copy `secret-link.example.json` to `secret-link.json` (next to `main.js`). This file is ignored by git.
2. Fill in the `repos` list (format below).
3. Build with `npm run dist` (or run it with `npx electron .`). The file is bundled when you build, so rebuild after changing it.
4. For GitHub releases, add a repository secret `SECRET_LINK_JSON` with the same contents. The release workflow writes it to `secret-link.json` before building.

## Format
```json
{
  "repos": [
    { "repo": "https://github.com/owner/project-one", "name": "Project One", "description": "What it does", "language": "JavaScript", "stars": "1.2k" }
  ]
}
```
- `repo` is required: a `https://github.com/owner/name` link, or just `owner/name`. Nothing else is accepted, and a card always opens `https://github.com/owner/name`.
- `name`, `description`, `language` and `stars` are optional. Stars are typed in by hand; the app does not look them up.
- Up to 30 repositories. Entries that are not valid GitHub repositories are skipped.
- The file must be valid JSON. A missing or extra comma makes the whole list disappear without an error.

## Note
The code is checked in the app, and only its hash is stored. It keeps the tab hidden from casual users but is not strong security: anyone with the app's files can read `secret-link.json`. Don't put anything in it you couldn't share.
