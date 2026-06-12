<!--
Thanks for the PR. Fill the sections below — anything blank gets a request-for-changes.

If your change is a docs-only fix, you can delete most of this template.
-->

## Summary

<!-- One-sentence description of what this PR does. -->

## Why

<!-- The user problem, not the technical change. -->

## What changed

<!-- Bullet list of files / modules touched. -->

-
-

## Screenshots / recordings

<!-- For UI changes: before/after. For API changes: an example request/response. -->

## Test plan

<!-- How you verified the change. The reviewer should be able to run these steps. -->

- [ ] `yarn lint` passes
- [ ] `yarn test` passes (where applicable)
- [ ] Ran the affected page(s) in the browser, no 500s in API log
- [ ] If you touched an AI provider: tested with at least one real API call (or marked the catalog `notes` accordingly)
- [ ] If you added a new endpoint: documented in [`docs/06-api-reference.md`](../docs/06-api-reference.md)
- [ ] If you added a new doc page: indexed in [`docs/README.md`](../docs/README.md)
- [ ] If you bumped a schema: ran `yarn db:migrate` locally and committed the migration file
- [ ] If you added a dep: justified it in the description (one-time install, not a runtime tax)

## Breaking changes

<!-- API shape changes, env var renames, schema drops. None? Say "None". -->

None

## Related issues

<!-- Closes #123, refs #456 -->
