## Design

Generate the brief on the default branch with a read-only GitHub token and the model credential
from the `aura-brief` environment, which allows only the `main` branch.
Use the repository's locked Python environment and upload the Markdown as a workflow artifact.
The publication job downloads that artifact and updates the `aura-briefs` branch. It receives a
contents-write token and uses a normal fast-forward push. Manual runs preview the brief unless
publication is explicitly selected.
