import { hash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

describe("find-git-cache-key", () => {
  const token = "fake-token";
  const workflow = "git-cache.yml";
  const prefix = "git-snapshot-";
  const run = { id: 123, run_attempt: 2, run_started_at: "2026-12-01T03:20:00Z", updated_at: "2026-12-01T03:30:00Z" };
  const key = `${prefix}${run.id}-0123456789abcdef0123456789abcdef`;
  const cache = { id: 456, key, ref: "refs/heads/main", created_at: "2026-12-01T03:30:00.500Z" };
  const record = {
    name: "git-cache-2-456",
    workflow_run: { id: run.id },
    expired: false,
    digest: `sha256:${hash("sha256", key)}`,
  };

  let directory: string;
  let githubOutput: string;

  beforeEach(async () => {
    directory = await fs.promises.mkdtemp(path.join(os.tmpdir(), "find-git-cache-key-"));
    githubOutput = path.join(directory, "github-output");
    await fs.promises.writeFile(githubOutput, "");
    process.env.GITHUB_OUTPUT = githubOutput;
    process.env.GITHUB_REF = "refs/heads/main";
    delete process.env.GITHUB_BASE_REF;

    mockInput("workflow", workflow);
    mockInput("key-prefix", prefix);
    mockInput("default-branch", "main");
    mockInput("token", token);
  });

  afterEach(async () => {
    await fs.promises.rm(directory, { recursive: true });
  });

  function outputs() {
    const lines = fs.readFileSync(githubOutput, "utf8").split("\n");
    const result: Record<string, string> = {};
    for (let i = 0; i < lines.length; i++) {
      const match = lines[i].match(/^(.+)<<(\S+)$/);
      if (!match) continue;
      const [, name, delimiter] = match;
      const value = [];
      while (++i < lines.length && lines[i] !== delimiter) value.push(lines[i]);
      assert.ok(i < lines.length, `Unterminated heredoc for ${name} in GITHUB_OUTPUT`);
      result[name] = value.join("\n");
    }
    return result;
  }

  function intercept(query: string, reply: object, status = 200) {
    githubMockPool().intercept({
      method: "GET",
      path: query,
      headers: {
        Authorization: `token ${token}`,
      },
    }).defaultReplyHeaders({
      "Content-Type": "application/json",
    }).reply(status, reply);
  }

  function interceptRuns(runs: object[]) {
    intercept(
      `/repos/${GITHUB_REPOSITORY}/actions/workflows/${workflow}/runs` +
        "?branch=main&event=schedule&per_page=1&status=success",
      { total_count: runs.length, workflow_runs: runs },
    );
  }

  // The action asks for one cache per page, and relies on the total count for the rest.
  function interceptRunCaches(caches: object[]) {
    intercept(
      `/repos/${GITHUB_REPOSITORY}/actions/caches?key=${prefix}${run.id}-&per_page=1&ref=refs%2Fheads%2Fmain`,
      { total_count: caches.length, actions_caches: caches.slice(0, 1) },
    );
  }

  function interceptRefCaches(ref: string, caches: object[]) {
    intercept(
      `/repos/${GITHUB_REPOSITORY}/actions/caches?key=${prefix}&per_page=1&ref=${encodeURIComponent(ref)}`,
      { total_count: caches.length, actions_caches: caches.slice(0, 1) },
    );
  }

  function interceptScheduledCache(records: object[] = [record], candidate = cache, status = 200) {
    interceptRuns([run]);
    interceptRunCaches([candidate]);
    intercept(
      `/repos/${GITHUB_REPOSITORY}/actions/runs/${run.id}/artifacts?name=git-cache-${run.run_attempt}-${candidate.id}`,
      { total_count: records.length, artifacts: records },
      status,
    );
  }

  it("outputs the only cache key saved by the newest scheduled run", async () => {
    interceptScheduledCache();

    await loadMain();

    assert.deepEqual(outputs(), { key });
  });

  it("outputs the key for a pull request without a cache of its own", async () => {
    process.env.GITHUB_REF = "refs/pull/1/merge";
    process.env.GITHUB_BASE_REF = "main";
    interceptScheduledCache();
    interceptRefCaches("refs/pull/1/merge", []);

    await loadMain();

    assert.deepEqual(outputs(), { key });
  });

  it("outputs the key for a pull request whose base branch has no cache of its own", async () => {
    process.env.GITHUB_REF = "refs/pull/1/merge";
    process.env.GITHUB_BASE_REF = "release";
    interceptScheduledCache();
    interceptRefCaches("refs/pull/1/merge", []);
    interceptRefCaches("refs/heads/release", []);

    await loadMain();

    assert.deepEqual(outputs(), { key });
  });

  it("outputs no key for a ref with a cache of its own", async () => {
    process.env.GITHUB_REF = "refs/pull/1/merge";
    interceptScheduledCache();
    interceptRefCaches("refs/pull/1/merge", [{ key: `${prefix}1-fake` }]);

    await loadMain();

    assert.deepEqual(outputs(), {});
  });

  it("outputs no key for a pull request whose base branch has a cache of its own", async () => {
    process.env.GITHUB_REF = "refs/pull/1/merge";
    process.env.GITHUB_BASE_REF = "release";
    interceptScheduledCache();
    interceptRefCaches("refs/pull/1/merge", []);
    interceptRefCaches("refs/heads/release", [{ key }]);

    await loadMain();

    assert.deepEqual(outputs(), {});
  });

  it("outputs no key without a successful scheduled run", async () => {
    interceptRuns([]);

    await loadMain();

    assert.deepEqual(outputs(), {});
  });

  for (const replacementKey of [key, `${prefix}${run.id}-${"a".repeat(32)}`]) {
    it(`rejects a replacement with ${replacementKey === key ? "the same" : "another"} key after eviction`, async () => {
      interceptScheduledCache([], { ...cache, id: 789, key: replacementKey });

      await loadMain();

      assert.deepEqual(outputs(), {});
    });
  }

  const invalidRecords: [string, object[]][] = [
    ["missing", []],
    ["ambiguous", [record, record]],
    ["expired", [{ ...record, expired: true }]],
    ["from another run", [{ ...record, workflow_run: { id: 122 } }]],
    ["from a previous attempt", [{ ...record, name: "git-cache-1-456" }]],
    ["for another key", [{ ...record, digest: `sha256:${"a".repeat(64)}` }]],
  ];
  for (const [reason, records] of invalidRecords) {
    it(`outputs no key when the scheduled run's cache record is ${reason}`, async () => {
      interceptScheduledCache(records);

      await loadMain();

      assert.deepEqual(outputs(), {});
    });
  }

  it("outputs no key if the run's artifacts can't be listed", async () => {
    interceptScheduledCache([], cache, 403);

    await loadMain();

    assert.deepEqual(outputs(), {});
  });

  const untrusted: [string, object[]][] = [
    ["the run has no cache", []],
    ["two caches were saved during the run", [cache, { ...cache, key: `${prefix}${run.id}-other` }]],
    ["a cache saved after the run extends the key", [cache, { key: `${key}0`, created_at: "2026-12-01T03:31:00Z" }]],
    ["the key has another version", [cache, { ...cache, created_at: "2026-12-01T03:31:00Z" }]],
    ["the cache has another prefix", [{ ...cache, key: `other-${run.id}-0123456789abcdef0123456789abcdef` }]],
    ["the cache has an invalid suffix", [{ ...cache, key: `${key}0` }]],
    ["the cache has no ID", [{ ...cache, id: undefined }]],
    ["the cache belongs to another ref", [{ ...cache, ref: "refs/heads/release" }]],
    ["the cache was saved before the run", [{ ...cache, created_at: "2026-12-01T03:19:59.900Z" }]],
    ["the cache was saved after the run", [{ ...cache, created_at: "2026-12-01T03:30:01Z" }]],
    ["the cache has no creation time", [{ ...cache, created_at: undefined }]],
  ];
  for (const [reason, caches] of untrusted) {
    it(`outputs no key when ${reason}`, async () => {
      interceptRuns([run]);
      interceptRunCaches(caches);

      await loadMain();

      assert.deepEqual(outputs(), {});
    });
  }

  it("outputs no key without failing when the API fails", async () => {
    intercept(
      `/repos/${GITHUB_REPOSITORY}/actions/workflows/${workflow}/runs` +
        "?branch=main&event=schedule&per_page=1&status=success",
      { message: "Not Found" },
      404,
    );

    await loadMain();

    assert.deepEqual(outputs(), {});
  });
});
