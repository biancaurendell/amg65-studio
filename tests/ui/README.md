# Studio UI integration test

Use a local **Studio** build and a machine with Node.js, Playwright and Microsoft Edge. Set PW_BROWSER to a Chromium executable if Edge is not in its standard Windows location. Playwright must resolve through normal Node module lookup or NODE_PATH.

    node tests/ui/demo.cjs "C:\path\to\amg65-studio.exe"

Never point this test at the normal end-user profile. It starts its own --demo --headless subprocess with an isolated home, a second mock device and a temporary browser profile. The suite requires the backend to report demo mode and to enumerate the isolated fixture before any UI interaction. It does not accept a listening server URL. It intercepts the copy action without accessing the OS clipboard. The non-demo-looking gate is a browser-only fixture: API writes are rejected and no consent is accepted.

The checks exercise the compiled browser assets, the device-first home, list/grid layouts, keyboard preview shortcuts, 7 views at 3 viewport sizes, local font loading, two locales, keyboard focus and Escape, saved visual theme, accent-only theme isolation, intentional lighting/per-key changes, a simulated unavailable/busy device, key remapping and rollback, macro editing and recording, matrix generation, scrolling text, PNG conversion and LCD upload, settings and the AI prompt copier. All device acknowledgements are simulated. E2E readbacks refer to the isolated local demo model, not physical profile data.

The test prints a fresh OS temporary directory containing screenshots and results.json. Exit code 0 means all checks passed. The application and browser close automatically. This is not a hardware, firmware, installation, signature, WebView2, hot-plug or suspend/resume certification.

## Matrix regression cases

By default a two-frame GIF is generated only in memory. For an optional local fit comparison, set STUDIO_MATRIX_GIF to a small multi-frame GIF; prefer a non-panel aspect ratio and non-black art in the fifth frame. For the owner format, optionally set STUDIO_MATRIX_PNG to a 1300 x 100 pixel PNG exported as 65 columns x 5 rows. The test samples the first 63 columns at cell centres, checks all 315 source RGB triples against the backend, then checks visible points against the canvas after a delay. The two right-hand columns do not belong to the panel. A PNG is a single frame, not an animation. Neither source file is bundled.


## Session and layout checks

Keep live.cjs beside demo.cjs. The runner checks both appearances at 900 x 640 and 1440 x 900, verifies control hit targets, font sizes and dropdown bounds, and checks a new session has no hardware readback. A second read-only browser fixture overrides device status locally to exercise USB, 2.4 GHz, busy, receiver-only, disconnected and restored states. It rejects non-GET requests. A completed demo upload supplies mock session receipts only after running and failed jobs have been tested. A decoded LCD must occupy visible 16:9 bounds, not just load successfully. All screenshots named mock-* are browser fixtures and must never be described as actual keyboard observations.

The preview verification checks all three chassis colorways in both the device and lighting views, plus both procedural sample animations, reduced-motion startup, pause/resume and no automatic send. The application displays a sample only when it has no write receipt for that display.


## KeycapLab checks

Keep workspace.cjs, visual.cjs, auto-lighting.cjs, lab.cjs, live.cjs and demo.cjs together. No installer, desktop personalization or real HID is involved. For the 1300 x 100 source-grid check, supply STUDIO_MATRIX_PNG as above. The lab checks all 67 physical legends and key indices on the device, lighting and mapping views, the same 20 glass positions, rendered cap luminance versus color mode, unchanged paused media, the theme-only poster, selection and unsaved-change indicators, and cancellation. It also tests the per-key editor, macro validation and rollback, game-mode restrictions, every sleep option, and an isolated startup-animation upload. The empty vendor library must not offer an unverified factory restore. No vendor content is imported by the runner.

These tests cannot establish physical HID transport, real startup timing, actual wireless readings, or correct firmware playback. All generated inputs go only to the isolated headless browser. The screenshot files contain simulated data.

Auto-lighting checks verify one guarded update per committed action, no write on entry, brush selection or sampling, no intermediate drag sends, serialization of rapid updates, cancellation before leaving the page and no automatic retry on reconnect. A failed preflight must surface a retry option. Only the isolated demo is ever eligible to receive these updates.

The visual checks verify the orbit illustration and geometric wordmark fingerprints, reject legacy home-art requests, and compare the LCD atlas and all matrix frames against the canvas renderer on a synthetic preview timeline. This changes neither system time nor device state.

Workspace regression checks cover screen defaults, 2.4 GHz write restrictions for screen uploads, draft preservation, sidebar layout persistence and narrow fallback, vector keycap selection and key dimensions at four widths, and application-only lighting profiles with explicit palette activation.
