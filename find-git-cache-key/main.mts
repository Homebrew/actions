import { deprecateMaster } from "../deprecate-master.mts"
deprecateMaster("find-git-cache-key")
import * as core from "@actions/core";
import * as github from "@actions/github";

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

    // Any job on the default branch can save a cache under any key, and jobs that restore one trust its contents.
    // A restore also matches keys that only start with the one it's given. So only trust the run's cache if it's
    // the only one with the run's prefix, and was created while the run ran.
    const runPrefix = `${prefix}${run.id}-`;
    const { data: runCaches } = await client.rest.actions.getActionsCacheList({
      ...repo,
      key: runPrefix,
      ref: defaultRef,
      per_page: 1,
    });
    const [cache] = runCaches.actions_caches;
    if (runCaches.total_count !== 1 || !cache?.key?.startsWith(runPrefix)) {
      core.warning(
        `Run ${run.id} of ${workflow} does not have exactly one cache starting with ${runPrefix}, ` +
          "so not returning a key.",
      );
      return;
    }
    const created = seconds(cache.created_at);
    if (!(created >= seconds(run.run_started_at) && created <= seconds(run.updated_at))) {
      core.warning(`The cache of run ${run.id} of ${workflow} was not created while it ran, so not returning a key.`);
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
