# Tools (hosted list)

The Tools list is a JSON file **you host yourself**. The app only stores the address of that file, so no tool names or links are in the app or on GitHub, and you can change the list any time without a new release.

## Set up
1. Make the list (format below) and host it somewhere that gives a direct "raw" link, for example a GitHub **gist** (use the Raw link without the long commit id, so edits show up), or any static host.
2. Copy `tools-config.example.json` to `tools-config.json` and put your link in it. This file is ignored by git.
3. Build with `npm run dist`. For GitHub releases, add a repository secret `TOOLS_CONFIG_JSON` with the same one-line contents, e.g. `{"url":"https://..."}`.

The app checks the file when Tools opens (and remembers it for 5 minutes). If the host is down it uses the copy saved on the PC from last time.

Note: the address of your list is inside the built app, and the tool links are visible to anyone who opens the hosted file. Only host links you're fine sharing.

## Format
```json
{ "tools": [
  { "name": "Disk Cleaner", "description": "Clears temp files", "url": "https://your-filekeeper-link", "category": "Utilities", "size": "12 MB", "version": "2.1" }
] }
```
`name` and an `https://` `url` are required. The rest is optional.

`tools.json` next to `main.js` still works as a fallback if you don't set up hosting.


## Letting people add their own tools source

On the Tools page, **Add source** takes a link to a JSON list in the same format as above. Pastebin
(`pastebin.com/abc123`), GitHub file (`github.com/.../blob/...`) and gist links are turned into the plain-text
address automatically. The list can be a bare array: `[{"name": "Tool", "url": "https://...", "description": "..."}]`.
