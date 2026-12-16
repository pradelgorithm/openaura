# Open AURA roadmap

## OpenAURA 1.0 · Connect code changes to business decisions

[Follow the roadmap](https://github.com/pradelgorithm/openaura/issues/41) · [View the milestone](https://github.com/pradelgorithm/openaura/milestone/1) · [Try a first contribution](https://github.com/pradelgorithm/openaura/issues/42)

A pull request shows what changed. A product ticket often explains why the team made
the change and who still needs to make a decision. In 1.0, a reader should be able to
follow both sources from a weekly brief.

> **Example** — The team merged retry handling in PR 84 to reduce duplicate charges.
> The linked task BILL-42 still requires finance approval for rollout. Deployment and
> the effect on duplicate charges remain unverified.

This is planned work with no release date. The connectors will be optional and read-only.
Existing configurations will keep working without project management credentials.

### What to build

Start with the [shared data and API tests](https://github.com/pradelgorithm/openaura/issues/43)
and [linking rules](https://github.com/pradelgorithm/openaura/issues/44). Match an in-window
GitHub PR, issue or commit to an explicit URL, an unambiguous key in a configured project,
or a verified link back from the tracker. Cite both records. If access fails or the key
matches two trackers, keep the GitHub evidence, flag the gap and omit the unsupported claim.

| Planned connector | Business question | Test that protects the answer |
| --- | --- | --- |
| [Jira Cloud](https://github.com/pradelgorithm/openaura/issues/45) | Which requirement did this fix address? | A moved issue keeps its identity. A later edit cannot count as a new resolution. |
| [Linear](https://github.com/pradelgorithm/openaura/issues/46) | Which project does this PR advance? | Two linked issues can explain one merge without doubling throughput. |
| [Asana](https://github.com/pradelgorithm/openaura/issues/47) | Was the rollout approved? | A completed approval task can record a rejection. |
| [monday dev](https://github.com/pradelgorithm/openaura/issues/48) | What still blocks the sprint? | A renamed board column keeps its mapping. An active item can still be blocked. |
| [Notion](https://github.com/pradelgorithm/openaura/issues/49) | What goal does this task support? | An inaccessible project relation leaves the goal unknown. |

These five vendors led [Ramp’s December 2026 project management sample](https://ramp.com/vendors/categories/project-management/)
of US businesses buying software in the category. Ramp measures monday.com across products.
Our scope is monday dev. For Notion, the scope is explicitly shared project data sources.

### When a connector is ready

- Document each supported read against the official API, including version or schema date,
  permissions, field meanings, pagination, limits and gaps. Publish a dated comparison with
  an authorized test workspace before marking a capability verified.
- Replay the same offline cases in Python and TypeScript. Check both citations, partial
  results and warnings. A linked task must never inflate delivery counts.
- Keep model input and publication permissions separate. Withhold tracker fields by default
  and keep private content and links out of diagnostics and telemetry.

Anyone can contribute a fictional example, correct an API mapping or pick a task above.
Comment on the issue to coordinate, then follow the [contribution guide](CONTRIBUTING.md).
The [OpenSpec proposal](openspec/changes/connect-business-context/proposal.md) describes
the planned behavior. The priorities below continue alongside 1.0.

## December 2026 through December 2027

Our priority is a weekly brief that teams can check against their own delivery records.
These are intended outcomes. Timing depends on contributor capacity and feedback.

| Period | Focus | What users should be able to verify |
| --- | --- | --- |
| Dec 2026–Mar 2027 | Report accuracy | Missing connector data stays visible in the brief. Regression cases cover failures and partial results in both implementations. |
| Apr–Jun 2027 | Installation and upgrades | A new user can follow the Python or Node.js quick start, upgrade and verify the downloaded package. |
| Jul–Sep 2027 | Privacy and operational resilience | Users can review what leaves their CI environment. Maintainers can rehearse the recovery procedure and document outstanding access gaps. |
| Oct–Dec 2027 | Compatibility and usability | Both CLIs pass the same examples on supported runtimes. Review feedback on accessibility, language support and the clarity of evidence links. |

We intend to keep the CLI stateless and the output in version-controlled Markdown. A hosted
dashboard, a proprietary database for project history, automated employee rankings and
autonomous merge or release decisions are outside this year's scope.

[Propose a change](https://github.com/pradelgorithm/openaura/issues/new/choose) with an example
of the problem and how to tell whether the result is better. The maintainer reviews priorities
using the [decision process](GOVERNANCE.md).
