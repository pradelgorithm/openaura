## MODIFIED Requirements

### Requirement: `main` and release tags are protected
Changes to `main` SHALL arrive only through squash-merged pull requests with every review thread
resolved, the branch up to date, every required check passing and every commit signed, for every user
including admins. An approving review SHALL NOT be required while the project has one maintainer;
automated review is advisory. `v*` tags SHALL NOT be moved or deleted.

#### Scenario: A direct push
- **WHEN** anyone pushes a commit straight to `main`
- **THEN** GitHub rejects the push

#### Scenario: A blocking finding is open
- **WHEN** the maintainer's PR passes every check but a review thread, such as a CodeRabbit finding, is unresolved
- **THEN** the PR cannot be merged until the thread is resolved

#### Scenario: A push after approval
- **WHEN** a commit is pushed to a PR, whether or not CodeRabbit has reviewed or approved it
- **THEN** the PR can merge once its checks pass and its threads are resolved, without waiting for an approval
