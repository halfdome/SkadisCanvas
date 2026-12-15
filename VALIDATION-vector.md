# Vector Artwork validation gate

This branch introduces shared fitted polygon contours and source-guided region cleanup. The release checks below cover software validation. Physical printing remains pending.

## Integration results, 2026-12-14

- The production build and all 182 automated tests passed. The Bambu Studio integration runs passed for 15 profiles each in Pixel Art and Vector Artwork, with two plates per profile and mode.
- Browser checks covered flat PNG, SVG and painted JPEG artwork, mode switching, manual recoloring, wall and tile estimates, project save and restore, and loading a pre-vector project.
- Compared a browser export from 1.2.0 at 2 mm with a 1.3.0 Vector Artwork download of the same 400 × 400 mm design at 0.4 mm. The latter used a 1,000 × 1,000 wall raster and nine surface filaments. Bambu Studio sliced all four H3C plates. Inspected the plate bounds and plotted the generated paths for layers 1–4, including slots, narrow details, curved color boundaries and seams. G-code checks found all nine surface tools on layers 1–3 and only the backing tool on layers 4–25. Minimum measured tower clearance was 6.446 mm.
- The H3C slicer log reports an invalid T65535 command at the end-of-print filament retraction on both versions. Slicing completed successfully. No hardware test was run.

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

The vector engine reconstructs sampled artwork rather than recovering the original Bézier paths; detailed paintings can still need palette or region cleanup.
