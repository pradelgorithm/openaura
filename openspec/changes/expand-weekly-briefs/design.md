# Design

Use GitLab.com REST v4 with an encoded path and fixed host. Follow page numbers, never arbitrary pagination URLs. Keep partial failures visible. Count distinct merged requests, measure time to merge, count explicit blockers and closed bugs. Use the model for custom KPIs, targets and prose. Reconcile metrics before summarization. Store bounded comparison data in the weekly Markdown so the CLI stays stateless. Compare exact weekly periods and hash identifiers for repeated blockers and decisions. Never pass prior Markdown to a model.

Generate one platform starter without overwriting local files. Diagnostics make read-only connector checks and report model key presence. The demo renders bundled fictional data. None of these commands sends telemetry.
