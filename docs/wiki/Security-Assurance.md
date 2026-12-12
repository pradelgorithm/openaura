# Security assurance for a weekly brief

Open AURA reads potentially hostile text and writes a report using the authority of its CI job.
The security goal is to limit what the text can influence, keep credentials out of the report
and let users check the origin of the CLI they run.

## Who and what to trust

Trust the runner, its filesystem, the checked-out workflow and configuration, and the people
allowed to edit them. Run from a reviewed revision. Never give an unreviewed fork or modified
workflow a job with secrets. Treat issue text, commit messages, review comments, API results,
model responses and links in the rendered brief as untrusted.

The configured model provider receives project context and delivery data for scoring and
summarization. Select a provider authorized to process those data. Keep sensitive material out
of the input. The optional [[Telemetry]] event is a separate data flow. Turning it off leaves
the model calls enabled. A brief can contain private project information, so restrict its
destination and CI logs to the intended audience.

## Controls and their limits

| Boundary and threat | Why the control helps | Evidence and remaining risk |
| --- | --- | --- |
| CI secrets → external API. A redirect or pagination link could send credentials elsewhere. | The connectors use fixed HTTPS API hosts. GitHub pagination checks the API prefix before following a link. Use read-only source permissions and grant write access only where a job commits a brief. | [Python connector](https://github.com/pradelgorithm/openaura/blob/main/python/openaura/connectors/github.py) and [Node connector](https://github.com/pradelgorithm/openaura/blob/main/typescript/src/connectors/github.ts). These checks cannot protect a compromised runner or provider. |
| API data → model. A contributor could put misleading instructions in an issue. | Code retains the signals returned by the connector tools. A failed or incomplete gather step can fall back to a direct fetch. Typed models constrain the shape of the later results. | [Gathering tests](https://github.com/pradelgorithm/openaura/blob/main/python/tests/test_agents.py) and [pipeline tests](https://github.com/pradelgorithm/openaura/blob/main/typescript/test/pipeline.test.ts). Validate claims against the linked evidence before acting. A well-formed summary can still be wrong. |
| Configuration and model output → local files. Unexpected paths or markup could affect readers. | The configuration checks the output directory and rejects parent segments separated by slashes. The filename uses a normalized project slug. Both renderers escape HTML. | [Shared cases](https://github.com/pradelgorithm/openaura/tree/main/shared/cases) and [render tests](https://github.com/pradelgorithm/openaura/blob/main/python/tests/test_output_markdown.py). Use a trusted output directory without untrusted symlinks. HTML escaping cannot make arbitrary Markdown links trustworthy. |
| Errors and usage data → logs or analytics. A token or a private project name could be exposed. | The shared error handler redacts known token formats. Both Azure DevOps connectors can return work item query (WIQL) errors before this step. Telemetry selects specific fields and restricts model names. | [Randomized tests](https://github.com/pradelgorithm/openaura/blob/main/typescript/test/properties.test.ts). Review errors before sharing. Avoid secrets in free text. A project identifier can be guessed from a known repository name. |
| Dependencies and build outputs → users. An unexpected update or substituted package could change execution. | Lockfiles, dependency audits and review reduce unexamined changes. Publication uses separate release jobs and short-lived credentials. | [Security and Supply Chain](https://github.com/pradelgorithm/openaura/wiki/Security-and-Supply-Chain) explains verification. Provenance connects bytes to a build. It cannot prove the source is safe. |

## Review procedure

When a connector, model, output format or release step changes, identify the data crossing each
affected boundary, the authority available there and what happens on failure. Add negative tests
for new restrictions and run both suites for shared behavior. Report suspected failures through
the [private channel](https://github.com/pradelgorithm/openaura/blob/main/SECURITY.md).
