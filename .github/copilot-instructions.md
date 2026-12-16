# XiaoYun development notes

XiaoYun is an independent desktop status pet with an optional Pixel 3 companion. Read README.md for behavior, BUILD.md for commands, and HANDOFF.md for outstanding checks.

- `mac/` is a Swift/AppKit menu bar app with a transparent non-activating panel. `windows/` is a Go module with an embedded atlas, a native x64 layered window and a system-tray menu. `android/` is a Java activity with local WebView assets in `web/`.
- Keep color semantics consistent. A real approval interrupts rehearsals. In a phone desk sign the task light remains visible. Receipts only clear the local device. Never automate approvals or send messages.
- Desktop reads local state read-only. Keep queries narrowly projected and bounded. Do not collect prompts, commands, filenames, titles, responses or camera images. Prefer synthetic database fixtures over live data.
- Preserve USB provisioning, Wi-Fi authentication, the existing packet size budget and backward compatibility. Host CPU and RAM are optional integer percentages. Omit missing values and distinguish zero from unknown. Turning off the desktop load preference stops sampling and transmission.
- Update `web/pet.js` and `web/pet/` first. Use `tools/make-floats.js` to regenerate `windows/frames/` for both desktop builds. Copy the same rig to `docs/` via `tools/site-media.sh`. Keep the website self-contained, bilingual and independent of real devices.
- Test Go code inside `windows/` with `go test -count=1 ./...`. Use the native Windows tests on a Windows desktop and `tools/check.sh` on Mac after building. Cross-compilation is not proof of a Windows UI run.
- Never stage private configuration, signing files, device identifiers, pairings, local screenshots outside the curated set, database dumps, logs, build caches or generated .syso files. Keep dependencies pinned. Build ZIPs with `tools/package.sh`.
- Document changes in both languages. Do not claim a platform, signing state or test that has not been verified.
