# Save Git cache GitHub Action

An action that saves the repository's `.git` as a cache from a scheduled workflow, so other workflows can find it with
[`find-git-cache-key`](../find-git-cache-key) and restore it instead of cloning. Once the new cache is saved, every
other cache on the branch whose key starts with the key prefix is deleted, so the prefix must not be the start of any
other cache's key.

The action fails if the workflow wasn't triggered by `schedule`, so the cache can't be saved from a push or pull
request. The key ends with a random suffix that's hidden in the logs, so another job can't save a cache with the same
key first.

If the new cache doesn't show up in the cache list, the action fails and deletes nothing, so
`find-git-cache-key` keeps using the last one that worked. A cache that can't be deleted is left for the next run,
with a warning.

## Usage

Check out the history to cache first, with `persist-credentials: false` so the checkout's token isn't saved in the
cache. Name the workflow `git-cache.yml`, or pass its file name to `find-git-cache-key`. Give the workflow a
`concurrency` group, because runs that overlap can each delete the other's cache.

```yaml
on:
  schedule:
    - cron: "17 3 * * *"

concurrency:
  group: git-cache
  cancel-in-progress: false

jobs:
  save:
    runs-on: macos-latest
    permissions:
      actions: write
      contents: read
    steps:
      - name: Check out full history
        uses: actions/checkout@v7
        with:
          fetch-depth: 0
          persist-credentials: false

      - name: Save Git cache
        uses: Homebrew/actions/save-git-cache@main
```

See [`find-git-cache-key`](../find-git-cache-key#usage) for how other workflows restore the cache.

## Inputs

- `key-prefix`: prefix of the cache key. The full key is `<key-prefix><run ID>-<random suffix>`. Every other cache on
  the branch whose key starts with the prefix is deleted. Defaults to `git-snapshot-`.
- `token`: token with `actions: write` permission, used to delete the other caches. Defaults to `github.token`.
