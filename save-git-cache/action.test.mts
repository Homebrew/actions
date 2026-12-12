import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { describe, it } from "node:test"
import { fileURLToPath } from "node:url"

const key = "git-snapshot-123-0123456789abcdef0123456789abcdef"
const list = "cache list --ref refs/heads/main --key git-snapshot- --limit 1000 --json id,key"

function run(script: string, env: Record<string, string> = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "save-git-cache-"))
  try {
    fs.writeFileSync(path.join(cwd, "gh"), `#!/bin/bash
set -eu
echo "$*" >> calls
if [[ "$1 $2" == "cache list" ]]; then echo "$CACHES"; fi
if [[ "$*" == "cache delete \${FAIL_DELETE:-}" ]]; then exit 1; fi
`, { mode: 0o755 })
    fs.writeFileSync(path.join(cwd, "calls"), "")
    fs.writeFileSync(path.join(cwd, "output"), "")
    const result = spawnSync("bash", [fileURLToPath(new URL(script, import.meta.url))], {
      cwd, encoding: "utf8",
      env: {
        PATH: cwd + ":" + process.env.PATH, GITHUB_OUTPUT: path.join(cwd, "output"),
        GITHUB_EVENT_NAME: "schedule", GITHUB_RUN_ID: "123", GITHUB_REF: "refs/heads/main",
        KEY_PREFIX: "git-snapshot-", KEY: key, CACHES: "[]", ...env,
      },
    })
    return {
      status: result.status,
      stdout: result.stdout,
      calls: fs.readFileSync(path.join(cwd, "calls"), "utf8").trimEnd().split("\n").filter(Boolean),
      output: fs.readFileSync(path.join(cwd, "output"), "utf8"),
    }
  } finally {
    fs.rmSync(cwd, { recursive: true, force: true })
  }
}

describe("save-git-cache", () => {
  it("generates a different masked key for each run", () => {
    const keys = [run("key.sh"), run("key.sh")].map(result => {
      assert.equal(result.status, 0)
      const match = result.output.match(/^key=git-snapshot-123-([0-9a-f]{32})\n$/)
      assert.ok(match, result.output)
      assert.ok(result.stdout.includes(`::add-mask::${match[1]}\n`))
      return match[1]
    })
    assert.notEqual(keys[0], keys[1])
  })

  it("only generates a key in scheduled runs", () => {
    const result = run("key.sh", { GITHUB_EVENT_NAME: "push" })
    assert.notEqual(result.status, 0)
    assert.equal(result.output, "")
  })

  it("requires a key prefix", () => {
    const result = run("key.sh", { KEY_PREFIX: "" })
    assert.notEqual(result.status, 0)
    assert.equal(result.output, "")
  })

  it("deletes the other caches with the key prefix", () => {
    const caches = [{ id: 1, key }, { id: 2, key: "git-snapshot-100-old" }, { id: 3, key: "git-snapshot-99-older" }]
    const result = run("delete.sh", { CACHES: JSON.stringify(caches) })
    assert.equal(result.status, 0)
    assert.deepEqual(result.calls, [list, "cache delete 2", "cache delete 3"])
  })

  it("warns and keeps deleting when a cache can't be deleted", () => {
    const caches = [{ id: 1, key }, { id: 2, key: "git-snapshot-100-old" }, { id: 3, key: "git-snapshot-99-older" }]
    const result = run("delete.sh", { CACHES: JSON.stringify(caches), FAIL_DELETE: "2" })
    assert.equal(result.status, 0)
    assert.deepEqual(result.calls, [list, "cache delete 2", "cache delete 3"])
    assert.ok(result.stdout.includes("::warning::Could not delete cache 2."))
  })

  it("keeps the other caches when this run's cache is not listed", () => {
    const result = run("delete.sh", { CACHES: JSON.stringify([{ id: 2, key: "git-snapshot-100-old" }]) })
    assert.notEqual(result.status, 0)
    assert.deepEqual(result.calls, [list])
  })

  it("deletes nothing without a matching key prefix", () => {
    const envs: Record<string, string>[] = [{ KEY_PREFIX: "" }, { KEY: "other-123-0123456789abcdef0123456789abcdef" }]
    for (const env of envs) {
      const result = run("delete.sh", env)
      assert.notEqual(result.status, 0)
      assert.deepEqual(result.calls, [])
    }
  })
})
