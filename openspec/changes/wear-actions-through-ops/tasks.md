## Implementation

- [ ] Route native watch writes through one background command and remove the debug seed receiver. Verify Android builds, the merged app manifests, and Wear runtime dependencies.
- [ ] Apply allowlisted task and habit actions in the phone engine. Verify local ops, selective edits, dated writes, replay, and lock handling in web tests, then run `npm run build` and repository checks.
- [ ] Test edit, reopen, and check-in on the paired physical watch and phone before publishing.
