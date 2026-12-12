# Liquid Glass on Windows

This experimental branch implements its own WebView2 materials, not the Apple compositor. Glass is divided into three pieces: a backdrop-only optical pass (SVG RG displacement map with rectangular and rounded edge falloff), a quiet content surface, and a separate input-response layer. The keyboard, LED pixels, and LCD preview are not blurred or refracted.

## Reference implementations

- [Apple's Landmarks sample](https://developer.apple.com/documentation/SwiftUI/Landmarks-Building-an-app-with-Liquid-Glass) and [WWDC Dynamics](https://developer.apple.com/videos/play/wwdc2025/219/): group the floating controls; a button can grow into its attached menu. Do not make all content one sheet of glass.
- [ChromeLabs' technical demo](https://github.com/GoogleChromeLabs/css-web-ui-demos/tree/main/html-in-canvas/public/assets/liquid_glass_reference): SVG background displacement and specular lighting are separate inputs. Studio generates its own maps and checks the resulting pixels in Windows Edge.
- [FlClash's controls](https://github.com/chen08209/prism_ui/blob/main/lib/navigation_dock.dart) and [popup](https://github.com/chen08209/prism_ui/blob/main/lib/popup.dart): an independent elastic press and anchored popup maintain continuity on a quick tap. The GPL code is not bundled or copied.
- [WinUI Composition glass controls](https://github.com/Millennium-Science-Technology-R-D-Inst/WinUI.Composition.Hlsl/blob/master/docs/liquid-glass-controls.md): animate the slider's visible thumb rather than moving its input track. This project keeps the browser's native range, checkbox and select semantics and avoids Windows Graphics Capture.

Eligible app controls react across all seven workspaces and dialogs. A rerender can carry a release animation within the same view, but must never send or replay an action. File chooser and color-tool windows remain system UI; disabled controls and native window caption buttons do not bounce. Reduced motion/high contrast use their corresponding fallbacks. Hardware writes retain their existing gates and explicit confirmation.

## Verification

In Windows with Playwright and Edge, run each against the exact staged `amg65-studio.exe`:
- `node tests/ui/demo.cjs <exe>` (isolated demo regression)
- `node tests/ui/liquid-global-motion.cjs <exe>` (control sweep, true input and rapid redirects)
- `node tests/ui/liquid-optics.cjs <exe>` (capture and compare rim/center against no displacement)
- `node tests/ui/liquid-motion.cjs <exe>`, `liquid-choices.cjs`, `liquid-scrollbars.cjs` (frame overflow, dialogs/forms and real scrollbar interaction).
