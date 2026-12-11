# Open AURA roadmap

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
