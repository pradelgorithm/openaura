# Design

Use GitLab.com REST v4 with an encoded path and fixed host. Follow page numbers, never arbitrary pagination URLs. Keep partial failures visible. Count distinct merged requests, measure time to merge, count explicit blockers and closed bugs. Use the model for custom KPIs, targets and prose. Reconcile metrics before summarization. Store bounded comparison data in the weekly Markdown so the CLI stays stateless. Compare exact weekly periods and hash identifiers for repeated blockers and decisions. Never pass prior Markdown to a model.

Generate one platform starter without overwriting local files. Diagnostics make read-only connector checks and report model key presence. The demo renders bundled fictional data. None of these commands sends telemetry.

Keep weekly filenames stable. A dot before the on-merge suffix separates it from every slug. Stage each report beside its destination and rename the completed file. For init, finish both files in private staging before linking them into place without replacing existing paths. Roll back the configuration on a failed second link. Document recovery if the process is killed between those two operations.
