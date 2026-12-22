# Restoring the Tri + Rugby plan (v1)

The 16-week Tri + Rugby plan was live at the site root until the marathon plan replaced it.
It is kept in three places, all byte-identical:

| Where | What |
|---|---|
| Tag `tri-plan-v1` | points at commit `240d6968d43c59ce6ee1e8c084bc08a9423d3d9d` (29 Sep 2026) |
| Commit `240d6968d43c59ce6ee1e8c084bc08a9423d3d9d` | on `main`'s history, so it cannot be lost |
| Folder `archive/tri-plan-v1/` | a copy of the four files in that commit |

`index.html` in all three has this SHA-256:

```
6d1082cb85633cea4a727bc3b5cb9e1b2ef7275ab8359119382bb1d552aed7e4
```

## Look at it without restoring anything

https://james-rice-phd.github.io/tri-plan/archive/tri-plan-v1/

## Put v1 back as the live plan

Run these in a clone of the repository, in two steps. The marathon plan stays in the history and can be
brought back with the last command on this page.

**Step 1. Fetch the old page and check it is the right file.**

```bash
git fetch origin --tags
git checkout main
git pull --ff-only origin main
git checkout tri-plan-v1 -- index.html && sha256sum index.html
```

The last line must print a hash that starts `6d1082cb85633cea`. If your Mac has no `sha256sum`, use
`shasum -a 256 index.html`.

If it says `fatal: invalid reference: tri-plan-v1` instead, the tag is not in your clone. Use the commit,
which gives the same file:

```bash
git checkout 240d6968d43c59ce6ee1e8c084bc08a9423d3d9d -- index.html && sha256sum index.html
```

Or copy it from the archive folder, which needs neither the tag nor the history:

```bash
cp archive/tri-plan-v1/index.html index.html && sha256sum index.html
```

**Step 2. Only when the hash matches: rename the offline cache and publish.**

```bash
cmp index.html archive/tri-plan-v1/index.html \
  && sed -i.bak 's/^const CACHE = ".*";/const CACHE = "restored-tri-plan-v1";/' sw.js && rm sw.js.bak \
  && grep -q '^const CACHE = "restored-tri-plan-v1";' sw.js \
  && git add index.html sw.js \
  && git commit -m "Restore tri-plan-v1 as the live plan" \
  && git push origin main
```

The commands are chained, so if `index.html` is not the v1 file, or the cache line was not renamed, nothing is
committed or pushed. The `sed`
line works on Linux and on macOS. GitHub Pages redeploys from `main` within a minute or two.

## Check the restore worked

Open https://james-rice-phd.github.io/tri-plan/ : it should show the Tri + Rugby plan. A phone that had the
marathon plan installed shows it the next time it opens the page online.

## Why `sw.js` is touched, and what to leave alone

The marathon plan added four files that v1 never had: `sw.js` (the service worker that makes the plan open
offline), `manifest.webmanifest`, `icon-192.png` and `icon-512.png`. v1's page does not use them, but a phone
that opened the marathon plan keeps its service worker. Leave all four in place when you restore:

- The service worker fetches the newest `index.html` whenever the phone is online, so it picks up the
  restored plan by itself.
- Renaming `CACHE` (the `sed` line in step 2) makes it throw away its saved copy of the marathon plan as well.
- Deleting `sw.js` would not remove the worker from phones. It would only stop it updating.

## If the tag is missing on GitHub

`git ls-remote --tags origin` lists the tags GitHub has. If `tri-plan-v1` is not there, create and push it:

```bash
git fetch origin
git tag -a tri-plan-v1 240d6968d43c59ce6ee1e8c084bc08a9423d3d9d -m "Tri + Rugby 16-week plan (v1)"
git push origin tri-plan-v1
```

If `git tag -l tri-plan-v1` already prints the name, the tag exists in your clone: skip the `git tag` line and run only the push.

## Go back to the marathon plan after a restore

```bash
git revert --no-edit HEAD
git push origin main
```

This undoes the restore commit, provided nothing else was committed after it.
