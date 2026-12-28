import { deprecateMaster } from "../deprecate-master.mts"
deprecateMaster("find-related-workflow-run-id")
import * as core from "@actions/core";
import * as github from "@actions/github";

type RelatedRun = {
  databaseId: number | null;
  workflow: { name: string };
};

type WorkflowRun = {
  checkSuite: {
    commit: {
      checkSuites: {
        nodes: Array<{ workflowRun: RelatedRun | null } | null> | null;
      } | null;
    };
  };
};

async function main() {
  try {
    const runId = core.getInput("run-id", { required: true });
    const workflowName = core.getInput("workflow-name", { required: true });
    const repository = core.getInput("repository", { required: true });
    const token = core.getInput("token", { required: true });

    const client = github.getOctokit(token);

    const serverUrl = github.context.serverUrl;
    const runUrl = `${serverUrl}/${repository}/actions/runs/${runId}`;
    const response = await client.graphql<{ resource: WorkflowRun | null }>(
      `
        query($runUrl: URI!) {
          resource(url: $runUrl) {
            ... on WorkflowRun {
              checkSuite {
                commit {
                  checkSuites(last: 100) {
                    nodes {
                      workflowRun {
                        databaseId
                        workflow {
                          name
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      `,
      { runUrl }
    );

    const relatedRunId =
      response.resource?.checkSuite.commit.checkSuites?.nodes
        ?.reverse()
        .find(node => node?.workflowRun?.workflow.name === workflowName)
        ?.workflowRun?.databaseId;

    if (relatedRunId == null) {
      core.setFailed(`No related run found for workflow ${workflowName}`);
      return;
    }

    core.setOutput("workflow-run-id", relatedRunId);
    core.exportVariable("workflow_run_id", relatedRunId);
  } catch (error) {
    if (!Error.isError(error)) throw error;

    core.setFailed(error.message);
  }
}

await main();
