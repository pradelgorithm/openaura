# OpenAURA

OpenAURA writes an **evidence-based weekly project brief** from your delivery signals (merged PRs,
closed issues, commits, blockers, releases, pipelines, sprints) and writes it into your repository as
markdown; a CI step (or you) commits it. The agents are instructed to link every claim to the signal it
came from and to report missing data as missing.

It ships as one CLI in two languages, with the same config, prompts, template and output:

| | Python | TypeScript |
|---|---|---|
| Package | [`open-aura` on PyPI](https://pypi.org/project/open-aura/) | [`openaura` on npm](https://www.npmjs.com/package/openaura) |
| Install | `pip install open-aura` | `npm install -g openaura` or `npx openaura` |
| Runtime | Python 3.12+ | Node.js 22.12+ |
| Agents on | Pydantic AI | Vercel AI SDK |

```bash
aura demo                # preview a fictional brief offline
aura init                # create a config and CI starter
aura doctor              # probe source access without a model call
aura validate            # check config and env vars, no API calls
aura feedback --useful yes   # say whether a brief helped: fixed choices, never text
aura run                 # gather → score → summarize, write the brief
aura run --dry-run       # print the brief JSON instead
aura manifesto           # print the AURA Protocol manifesto
```

Without a global install, prefix each command with `npx openaura`, for example `npx openaura run`.

## Pages

- [[Architecture]]: how the pipeline works and how two languages stay identical
- [[Configuration]]: `aura.config.yml`, models, keys, token scopes, exit codes
- [[Running in CI|Running-in-CI]]: GitHub Actions, GitLab CI/CD and Azure Pipelines
- [[Development]]: setup, checks, golden files, live tests, OpenSpec
- [[Releasing]]: how a release is cut, approved and published
- [[Telemetry]]: the pseudonymous usage event and how to turn it off
- [[Security and Supply Chain|Security-and-Supply-Chain]]: what protects users and the build
- [[Security Assurance|Security-Assurance]]: threat model, trust boundaries and limits
- [[Repository Rules|Repository-Rules]]: branch, tag and merge rules

These pages are generated from [`docs/wiki/`](https://github.com/pradelgorithm/openaura/tree/main/docs/wiki)
in the repository. Edit them there through a pull request; edits made in the Wiki UI are overwritten.
