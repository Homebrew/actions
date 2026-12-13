#!/bin/bash
set -euo pipefail

# An empty prefix would match every cache on the ref.
if [[ -z "${KEY_PREFIX}" || "${KEY}" != "${KEY_PREFIX}"* ]]; then
  echo "::error::The key must start with a non-empty key prefix."
  exit 1
fi

caches="$(gh cache list --ref "${GITHUB_REF}" --key "${KEY_PREFIX}" --limit 1000 --json id,key)"
if ! jq --exit-status --arg key "${KEY}" --argjson id "${CACHE_ID}" \
  'any(.[]; .id == $id and .key == $key)' <<< "${caches}" > /dev/null; then
  # Failing the run makes find-git-cache-key use the previous run's cache, so keep it.
  echo "::error::This run's cache is not listed, so not deleting the other caches."
  exit 1
fi

jq --raw-output --arg key "${KEY}" --arg prefix "${KEY_PREFIX}" \
  '.[] | select(.key != $key and (.key | startswith($prefix))) | .id' <<< "${caches}" |
  while read -r id; do
    # The next run deletes what's left, and find-git-cache-key returns no key while another cache has this run's ID.
    gh cache delete "${id}" || echo "::warning::Could not delete cache ${id}."
  done
