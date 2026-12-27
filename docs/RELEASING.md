# Releasing an update and how auto-update works

The installed version (`Zruxr-Setup-x.y.z.exe`) checks GitHub Releases on start and every few hours, downloads new versions in the background and installs them when Zruxr closes (or right away via **Restart now**). The portable `.exe` doesn't update itself.

To publish an update, either let GitHub do it or do it by hand.

**Automatic (recommended).** Bump `version` in `package.json`, add the version to [CHANGELOG.md](CHANGELOG.md), commit, then push a tag that matches it:

```bash
git tag v4.0.0
git push origin v4.0.0
```

The **Release** workflow (`.github/workflows/release.yml`) runs the tests, checks the tag matches `package.json`, builds the installer and portable `.exe` on Windows, and publishes them with `latest.yml` and the `.blockmap` to a normal (non-draft) GitHub release. The release text is taken from `docs/release-notes/vX.Y.Z.md` if that file exists. The animated `Zruxr-Installer` is built locally with `npm run dist` and can be added to the release by hand.

**By hand.** Run `npm run dist`, then create a GitHub release tagged `vX.Y.Z` and attach **all** of these from `dist/`: `Zruxr-Setup-X.Y.Z.exe`, `Zruxr-Setup-X.Y.Z.exe.blockmap`, `latest.yml` (and the portable `.exe` if you want). Without `latest.yml` installed copies can't see the update.

**If people on the old version don't see the update**, check these in order:

1. **The version number.** `latest.yml` is generated from `version` in `package.json`. If it is the same as (or lower than) what people already have, nobody is offered an update. Open `latest.yml`: its `version:` line must be higher than the old version. (Release 1.2.5 is offered to everyone on 1.2.4 and older.)
2. **Use the `latest.yml` that was built with the installer.** Don't write it by hand or copy it from another build: it contains the installer's file name, size and `sha512`, and a mismatch makes the download fail.
3. **All three files on the release:** `Zruxr-Setup-X.Y.Z.exe`, its `.blockmap` and `latest.yml`. The file name inside `latest.yml` must match the uploaded asset exactly. The animated `Zruxr-Installer-X.Y.Z.exe` on its own is not enough.
4. **The release must be published**, not a draft or a pre-release, and the repository must be public. The tag must be `vX.Y.Z`.
5. **Only the installed version updates.** The portable `.exe` and `npm start` never do.
6. **The old version must already contain the updater.** A version built before auto-update existed has to be reinstalled by hand once.
7. Open **Settings > Updates** or `updater.log` in the data folder on an old copy: it says what the updater saw and why it failed.
