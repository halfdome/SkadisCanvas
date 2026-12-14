# Vector Artwork validation gate

This branch introduces shared fitted polygon contours and source-guided region cleanup. It is staged for integration verification, not a production release.

## Verified during development

- Dependency-free Node unit tests: seven passed (including 25 deterministic randomized multi-color grids, diagonal contacts, nested holes, circle contours, small-island cleanup, and resolution bounds).
- Independent 2D polygon validation on seven private, previously matched eight-color artwork maps using the final source-guided implementation: all output polygons valid, no uncovered or outside area, maximum numerical overlap below 1.1e-9 sample-cell square units. Disconnected regions decreased 22.3–47.9%. These tests isolate geometry and fill cleanup; they are not end-to-end rematching or slicer results.
- Synthetic flat-art stress test with the same eight colors: 243 of 250 intentionally injected isolated fill errors corrected, recognizable curved contours and eye highlights retained.
- Private artwork and its renderings are not committed to the public repository.

## Required before production publication

1. Install locked dependencies and run `pnpm test` and `pnpm build`.
2. Run existing `pnpm test:bambu`, then `BAMBU_VECTOR=1 pnpm test:bambu`. The vector fixture uses the real solid extruder and two tiles with curved shared bands, clipping and board holes. Run across supported printer profiles.
3. In the browser, upload an authorized representative flat illustration, choose Vector Artwork and Balanced cleanup, check color matching, direct tile preview and tile material estimates. Switch to Pixel Art and back, manually recolor a filament without changing contours, and test saved settings.
4. Download a representative vector-mode 3MF through the actual UI after the user has accepted the export terms. Open and slice it in Bambu Studio. Inspect plate layout, first colored layers, common boundaries, minimum printable features, holes, and backing. Do not treat unit tests or 2D checks as slicer validation.
5. Test a physical tile separately; report physical validation as pending until actually printed.

The full application build, integrated tests, Bambu Studio and live deployment were unavailable in the development runtime used for this change. The exact source artwork of the reported screenshot was also unavailable, so the controlled visual test is not a recreation of that design. The vector engine reconstructs sampled artwork rather than recovering the original Bézier paths; detailed paintings can still need palette or region cleanup.
