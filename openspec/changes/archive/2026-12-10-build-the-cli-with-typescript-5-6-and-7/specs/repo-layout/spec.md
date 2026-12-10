## ADDED Requirements

### Requirement: The TypeScript CLI builds with TypeScript 5.x, 6.x and 7.x
`typescript/` SHALL type-check and build with the newest TypeScript 5.x and 6.x releases as well as its pinned 7.x compiler, and CI SHALL check each on every pull request.

#### Scenario: Code a 5.x compiler rejects
- **WHEN** a change uses syntax or a compiler option that TypeScript 5.9 or 6.0 does not support
- **THEN** the `typescript-compat` CI job fails for that compiler
