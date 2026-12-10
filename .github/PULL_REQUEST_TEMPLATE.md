## Summary

<!-- What does this change do, and why? One or two sentences. -->

## Changes

- [ ] ...

## Testing

<!-- How did you verify this? Commands run, fixtures used, edge cases. -->

## Checklist

- [ ] Tests added or updated; `uv run pytest` passes in `python/` (includes the `shared/` golden cases)
- [ ] `ruff check`, `ruff format --check`, `mypy openaura`, `bandit -r openaura -ll` all clean
- [ ] If `shared/` changed: golden files regenerated and reviewed; `pnpm openspec validate --all --strict` passes
- [ ] Coverage still ≥ 80%
- [ ] Commits signed off (`-s`) and signed (GPG or Sigstore)
- [ ] No secrets committed (double-check)
- [ ] No raw LLM calls outside Pydantic AI
- [ ] If AI-assisted: disclosed, human-reviewed, and checked for security/licensing impact
- [ ] If touching `aura.core.md`: rationale included below

## Additional notes

<!-- Deployment considerations, breaking changes, follow-ups. -->
