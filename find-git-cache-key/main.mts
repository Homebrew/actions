import { deprecateMaster } from "../deprecate-master.mts"
deprecateMaster("find-git-cache-key")
import * as core from "@actions/core";
import * as github from "@actions/github";
import { hash } from "node:crypto";

// Cache timestamps have fractional seconds and run timestamps don't.
function seconds(timestamp: string | null | undefined) {
  return Math.floor(Date.parse(timestamp ?? "") / 1000);
}

async function main() {
  try {
    const workflow = core.getInput("workflow", { required: true });
    const prefix = core.getInput("key-prefix", { required: true });
    const defaultBranch = core.getInput("default-branch", { required: true });
    const token = core.getInput("token", { required: true });

    const client = github.getOctokit(token);
    const { repo, ref } = github.context;
    const defaultRef = `refs/heads/${defaultBranch}`;

    const { data: { workflow_runs: [run] } } = await client.rest.actions.listWorkflowRuns({
      ...repo,
      workflow_id: workflow,
      branch: defaultBranch,
      event: "schedule",
      status: "success",
      per_page: 1,
    });
    if (!run) {
      core.info(`No successful scheduled run of ${workflow} found.`);
      return;
    }

    // A restore can match a longer key. The restoring runner also selects the cache version.
    const runPrefix = `${prefix}${run.id}-`;
    const { data: runCaches } = await client.rest.actions.getActionsCacheList({
      ...repo,
      key: runPrefix,
      ref: defaultRef,
      per_page: 1,
    });
    const [cache] = runCaches.actions_caches;
    if (
      runCaches.total_count !== 1 ||
      cache?.ref !== defaultRef ||
      !Number.isSafeInteger(cache.id) ||
      !cache.key?.startsWith(runPrefix) ||
      !/^[0-9a-f]{32}$/.test(cache.key.slice(runPrefix.length))
    ) {
      core.warning(
        `Run ${run.id} of ${workflow} does not have exactly one valid cache starting with ${runPrefix}, ` +
          "so not returning a key.",
      );
      return;
    }
    const created = seconds(cache.created_at);
    if (!(created >= seconds(run.run_started_at) && created <= seconds(run.updated_at))) {
      core.warning(`The cache of run ${run.id} of ${workflow} was not created while it ran, so not returning a key.`);
      return;
    }

    // Another job's cache could be the only one left after eviction. Only the scheduled run can
    // record the cache ID and key in its own artifacts. The raw file's digest lets us check the key.
    const name = `git-cache-${run.run_attempt}-${cache.id}`;
    const { data: records } = await client.rest.actions.listWorkflowRunArtifacts({
      ...repo,
      run_id: run.id,
      name,
    });
    const [record] = records.artifacts;
    if (
      records.total_count !== 1 ||
      record?.name !== name ||
      record.workflow_run?.id !== run.id ||
      record.expired !== false ||
      record.digest !== `sha256:${hash("sha256", cache.key)}`
    ) {
      core.warning(`Run ${run.id} of ${workflow} has no matching Git cache record, so not returning a key.`);
      return;
    }

    // A restore searches the current ref, then a pull request's base branch, before the default branch,
    // and an earlier run could have saved to either.
    const baseBranch = process.env.GITHUB_BASE_REF;
    const searchedFirst = new Set(baseBranch ? [ref, `refs/heads/${baseBranch}`] : [ref]);
    searchedFirst.delete(defaultRef);
    for (const searchedRef of searchedFirst) {
      const { data: { total_count: refCaches } } = await client.rest.actions.getActionsCacheList({
        ...repo,
        key: prefix,
        ref: searchedRef,
        per_page: 1,
      });
      if (refCaches !== 0) {
        core.warning(`${searchedRef} has its own ${prefix} cache, so not returning a key.`);
        return;
      }
    }

    core.setOutput("key", cache.key);
  } catch (error) {
    if (!Error.isError(error)) throw error;

    // Without a key, callers skip the restore, so this needn't fail the job.
    core.warning(`Could not find a Git cache key: ${error.message}`);
  }
}

await main();
