#!/bin/bash
set -euo pipefail

# actions/cache/save doesn't return the cache ID and can succeed without saving.
id="$(
  gh cache list --ref "${GITHUB_REF}" --key "${KEY}" --limit 2 --json id,key |
    jq --raw-output --arg key "${KEY}" 'select(length == 1 and .[0].key == $key) | .[0].id'
)"
if [[ ! "${id}" =~ ^[1-9][0-9]*$ ]]; then
  echo "::error::Expected exactly one cache with this run's key, so not deleting the other caches."
  exit 1
fi

# find-git-cache-key checks the artifact name and the SHA-256 digest of the key without a trailing newline.
printf '%s' "${KEY}" > "${RUNNER_TEMP}/git-cache-${GITHUB_RUN_ATTEMPT}-${id}"
echo "id=${id}" >> "${GITHUB_OUTPUT}"
