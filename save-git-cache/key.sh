#!/bin/bash
set -euo pipefail

# Every run that restores this cache trusts whatever it holds.
if [[ "${GITHUB_EVENT_NAME}" != schedule ]]; then
  echo "::error::Only scheduled runs may save this cache, not ${GITHUB_EVENT_NAME} runs."
  exit 1
fi

# The finder trims Unicode whitespace, including U+FEFF, when it reads the prefix.
if ! jq --null-input --exit-status '
  env.KEY_PREFIX | test("^$|^[[:space:]\uFEFF]|[[:space:]\uFEFF]$|[[:cntrl:]]") | not
' > /dev/null; then
  echo "::error::The key prefix must be non-empty and contain no surrounding whitespace or control characters."
  exit 1
fi

# A key that can't be guessed, and is masked in the log, can't be saved by another job first.
suffix="$(openssl rand -hex 16)"
echo "::add-mask::${suffix}"
echo "key=${KEY_PREFIX}${GITHUB_RUN_ID}-${suffix}" >> "${GITHUB_OUTPUT}"
