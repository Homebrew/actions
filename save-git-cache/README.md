# Save Git cache GitHub Action

An action that saves the repository's `.git` as a cache from a scheduled workflow, so other workflows can find it with
[`find-git-cache-key`](../find-git-cache-key) and restore it instead of cloning. Use a dedicated key prefix because
the action deletes other caches with the same prefix on the branch.

The action only runs on `schedule`. It masks a random suffix in the logs to keep the key unpredictable until
the cache is saved. It then uploads a small workflow artifact called `git-cache-<run attempt>-<cache ID>`
containing the key. The finder checks the artifact's name and digest against the cache list.

If the new cache can't be identified, the artifact upload fails or the recorded cache disappears before the
cleanup check, the action fails without deleting older caches. A cache that can't be deleted is left for the
next run, with a warning.

## Security

Keep all jobs in the scheduled workflow trusted. Any job in that run can upload artifacts. Use a clean checkout
of the default branch and never run untrusted code before saving it. Anyone who can read the cache can read
`.git`, including its configuration and credentials.

`actions/cache/save` doesn't return the cache ID, so the action looks it up by key immediately after saving.
A writer able to remove and recreate the cache in that interval could change which ID gets recorded. Restrict
cache writes to trusted jobs and review the [restore race](../find-git-cache-key#security) before using this action.

## Usage

Check out the history to cache first, with `persist-credentials: false` so the checkout's token isn't saved in the
cache. Name the workflow `git-cache.yml`, or pass its file name to `find-git-cache-key`. Give the workflow a
`concurrency` group, because runs that overlap can each delete the other's cache. Avoid re-running older
scheduled runs because they can delete newer caches.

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
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 0
          persist-credentials: false

      - name: Save Git cache
        uses: Homebrew/actions/save-git-cache@main
```

See [`find-git-cache-key`](../find-git-cache-key#usage) for how other workflows restore the cache.

## Inputs

- `key-prefix`: non-empty prefix of `<key-prefix><run ID>-<random suffix>`. Leading or trailing whitespace and
  control characters are rejected. Cleanup considers up to 1,000 matching caches on the branch. Defaults to
  `git-snapshot-`.
- `token`: token with `actions: write` permission, used to list and delete caches. Defaults to `github.token`.
