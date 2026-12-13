# Find Git cache key GitHub Action

An action that finds the key of the Git cache saved by the latest successful scheduled run of a workflow that uses
[`save-git-cache`](../save-git-cache), so a job can restore the repository's `.git` with `actions/cache/restore`
instead of cloning it.

The action returns no key in any of these cases.

- there is no successful scheduled run
- the run's cache isn't the only one whose key starts with `<key-prefix><run ID>-`, or wasn't created while the run
  was running
- the cache ID and key don't match the artifact recorded by that run attempt, including when the artifact is
  missing or expired
- the current branch or pull request, or the pull request's base branch, has its own cache with the same prefix,
  which `actions/cache/restore` searches first. This doesn't apply to the default branch itself.
- an input is missing or the GitHub API returns an error

The job still passes so callers can fall back to cloning. Caches saved before the workflow started recording
artifacts are skipped.

## Security

**Only restore if you trust every job that can write to a cache scope searched by the restore.** This includes
the current ref, a pull request's base branch and the default branch. Use
[`cache-mode: read`](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching#controlling-cache-access-with-cache-mode)
on jobs that only need to restore caches. If untrusted code can write to any of these scopes, clone instead.

The scheduled run records the cache ID and the SHA-256 digest of its key. This catches a replacement with a
different ID even if the original cache has been evicted. The digest covers only the key.

`actions/cache/restore` looks up the key again. Between the check and the restore, another writer could replace
an evicted cache or save the same key on a ref searched first. Even `cache-hit: true` can't distinguish those
entries. The action extracts files before reporting a hit, so removing `.git` afterwards can't undo all writes
from a malicious archive.

## Usage

Find the key just before restoring it to minimise the time between checks. Restore that key to `.git` without
`restore-keys`, which would match other caches. A restore also matches keys that only start with the one it's given,
and one that fails part-way sets no outputs, so remove `.git` again unless `cache-hit` is `true`. Do this before
anything else checks out the repository, because it removes that `.git` too.

```yaml
jobs:
  test:
    runs-on: ubuntu-latest
    cache-mode: read
    permissions:
      actions: read
      contents: read
    steps:
      - name: Find Git cache
        id: find
        uses: Homebrew/actions/find-git-cache-key@main

      - name: Restore Git cache
        id: git-cache
        if: steps.find.outputs.key
        uses: actions/cache/restore@55cc8345863c7cc4c66a329aec7e433d2d1c52a9 # v6.1.0
        with:
          path: .git
          key: ${{ steps.find.outputs.key }}

      - name: Discard inexact Git cache
        if: steps.find.outputs.key && steps.git-cache.outputs.cache-hit != 'true'
        run: rm -rf .git
```

The cache holds only `.git`. The restoring runner needs the compression tool the saving one used, or the cache
won't be found. GitHub's macOS and Ubuntu runners both have `zstd`, but container images might lack it.

## Inputs

- `workflow`: file name of the scheduled workflow that saves the cache. Defaults to `git-cache.yml`.
- `key-prefix`: prefix of the cache key, as given to `save-git-cache`. Defaults to `git-snapshot-`.
- `default-branch`: branch the scheduled workflow runs on. Defaults to the repository's default branch.
- `token`: token with `actions: read` permission. Defaults to `github.token`.

## Outputs

- `key`: the cache key to restore, or empty if there isn't one that can be used.
