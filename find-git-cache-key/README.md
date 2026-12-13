# Find Git cache key GitHub Action

An action that finds the key of the Git cache saved by the latest successful scheduled run of a workflow that uses
[`save-git-cache`](../save-git-cache), so a job can restore the repository's `.git` with `actions/cache/restore`
instead of cloning it.

No key is returned if:

- there is no successful scheduled run
- the run's cache isn't the only one whose key starts with `<key-prefix><run ID>-`, or wasn't created while the run
  was running
- the current branch or pull request, or the pull request's base branch, has its own cache with the same prefix,
  which `actions/cache/restore` searches first. This doesn't apply to the default branch itself.
- an input is missing or the GitHub API returns an error

In these cases the job still passes, and the cache just isn't restored.

## Usage

Find the key once in its own job and pass it to the jobs that need it. Restore that key to `.git` without
`restore-keys`, which would match other caches. A restore also matches keys that only start with the one it's given,
and one that fails part-way sets no outputs, so remove `.git` again unless `cache-hit` is `true`. Do this before
anything else checks out the repository, because it removes that `.git` too.

```yaml
jobs:
  git-cache:
    runs-on: ubuntu-slim
    permissions:
      actions: read
    outputs:
      key: ${{ steps.git-cache.outputs.key }}
    steps:
      - name: Find Git cache
        id: git-cache
        uses: Homebrew/actions/find-git-cache-key@main

  test:
    needs: git-cache
    runs-on: ubuntu-latest
    steps:
      - name: Restore Git cache
        id: git-cache
        if: needs.git-cache.outputs.key
        uses: actions/cache/restore@v6
        with:
          path: .git
          key: ${{ needs.git-cache.outputs.key }}

      - name: Discard inexact Git cache
        if: needs.git-cache.outputs.key && steps.git-cache.outputs.cache-hit != 'true'
        run: rm -rf .git
```

The cache holds only `.git`, not the working tree. The restoring runner needs the compression tool the saving one
used, or the cache won't be found: GitHub's macOS and Ubuntu runners both have `zstd`, but container images might
not.

## Inputs

- `workflow`: file name of the scheduled workflow that saves the cache. Defaults to `git-cache.yml`.
- `key-prefix`: prefix of the cache key, as given to `save-git-cache`. Defaults to `git-snapshot-`.
- `default-branch`: branch the scheduled workflow runs on. Defaults to the repository's default branch.
- `token`: token with `actions: read` permission. Defaults to `github.token`.

## Outputs

- `key`: the cache key to restore, or empty if there isn't one that can be used.
