#!/bin/bash
set -euo pipefail

# Every run that restores this cache trusts whatever it holds.
if [[ "${GITHUB_EVENT_NAME}" != schedule ]]; then
  echo "::error::Only scheduled runs may save this cache, not ${GITHUB_EVENT_NAME} runs."
  exit 1
fi
if [[ -z "${KEY_PREFIX}" ]]; then
  echo "::error::A key prefix is required."
  exit 1
fi

# A key that can't be guessed, and is masked in the log, can't be saved by another job first.
suffix="$(openssl rand -hex 16)"
echo "::add-mask::${suffix}"
echo "key=${KEY_PREFIX}${GITHUB_RUN_ID}-${suffix}" >> "${GITHUB_OUTPUT}"
