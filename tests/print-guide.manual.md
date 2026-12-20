# Print guide browser regression

Run against the local preview and the published site. Use Safari for the reported expand-control regression; repeat narrow-viewport checks at 390 × 844.

1. Open **Print guide**. The highlighted introduction reads “Follow the workflow below, step by step.” The Configure stage contains five numbered headings matching the control sections; Test, Print and Assemble follow. Each stage link reaches its matching content. Select Advanced for checks 2–7 below.
2. Move the floating guide away from its initial position. Select **Expand print guide**. The panel and its content fill the browser viewport with reachable edges; at 1800 px wide, the content must grow beyond the old 1100 px limit; its button changes to **Restore print guide** and shows the pressed state. The old failure only reset the position and never enlarged the panel.
3. Select **Restore print guide**. The original floating size and position return. Repeat the cycle to check that it remains reversible.
4. Expand, resize the browser, then restore. The restored guide stays within the viewport and its close/expand controls remain reachable.
5. At 390 × 844, expand the guide and select **05 Print layers**. The section scrolls into view without horizontal overflow. Restore and close the guide.
6. Check Section 05’s enlarged comparison: both samples show the same centered 16 mm circle in a 20 × 20 mm area, with equal size and clear margins on all sides. Vector Artwork shows a smooth edge. Pixel Art shows a stair-stepped edge. Both must remain recognizable as circles, without clipping or extra shapes. The diagram and caption must remain readable at mobile width.
7. Reopen the guide, then close with Escape. Confirm the canvas controls remain usable.

Validation for the expand-control fix: reproduced the original failure and exercised expand/restore in native Safari; checked position restoration, mobile bounds, section navigation, and close in the in-app browser. Recheck the published build before release.

## Simple / Advanced guide

1. Open Print guide from the main canvas. Simple is selected; Configure contains Sections 01–05 with the essential choices, followed by Test, Print and Assemble. The circle comparison is visible in Section 05. Detailed tower settings and the sample grid table are absent.
2. Choose Advanced. Confirm the full section navigation, detailed instructions and same-circle visual are available. Navigate to Section 05, then choose Simple using the fixed mode switch. The shorter guide returns at the top.
3. Record printer, tile dimensions and filament assignments before switching modes; confirm all remain unchanged afterward. These controls change guidance only.
4. Close while Advanced is selected, then reopen. Simple must be the default again. Repeat the switch using keyboard activation.
5. Repeat at 390 × 844 and in Safari. Both mode buttons must remain reachable while scrolling, pressed state must identify the active mode, and content must not overflow horizontally. Expand and restore in each mode.

## Expanded layout, tile export and production stages

1. At 1800 × 1000 and 1280 × 1000, expand Simple and Advanced. Simple configuration cards use two columns in numbered reading order; Section 05 spans both columns. Advanced uses full-width chapters with parameter explanations and bounded illustrations alongside them. Text remains readable and illustrations do not stretch to the window width.
2. At 390 × 844, repeat both modes. Cards stack in order, stage navigation wraps, and neither the dialog nor its content overflows horizontally. Restore, expand and close remain reachable.
3. In Test, inspect the illustrated canvas → Selected tile → Export tile → Download tile path. Close the guide and open the actual Export tile menu below the canvas; verify its labels and position match the illustration.
4. Follow Print steps below, then navigate to Assemble. Print has its own Bambu Studio hardware, material, layer, slice-preview and spool-mapping checklist; Assemble explains row/column order separately. Repeat in Advanced.
5. Confirm switching guide modes and expanding/restoring does not change the board settings. Closing and reopening defaults to Simple.

The production checklist was checked against the generated 3MF settings and Bambu's Studio documentation. Guide-only changes do not establish physical print quality; no print job is sent as part of this regression.

## Advanced parameter walkthrough

1. Open Simple and record its text, then switch to Advanced. Sections 01–05 contain individual parameter explanations, including Build plate settings, Hole pattern, crop positions, per-filament overrides, backing, STL dimension import and settings files. Switch back and verify Simple is unchanged.
2. Follow each sticky section link in the expanded guide at 1440 px and 390 px. The heading must remain visible below the sticky navigation; diagrams and comparison tables must stay inside the guide without horizontal overflow. Also inspect the floating guide.
3. Check the annotated diagrams: tower versus edge reserve; rows/columns/gap; all three board styles; spacer outer diameter versus mounting-hole diameter/inset; capsule width/height/pitch; top/down seam examples; the same image under Fill/Fit; face-down/face-up; and the same-circle detail comparison.
4. Set 3 columns, 2 rows, 180 × 160 mm tiles and 2 mm gaps. The guide must show 544 × 322 mm. Enable solid-picture mounting spacers and choose four 0.2 mm colored layers: current cross-section must show 0.80 mm artwork, 4.20 mm backing and 15 mm overall depth with the default legs. Restore the starting controls afterward.
5. At maximum colored layers, verify full-depth terminology and zero backing depth. With invalid layer settings, show the correction prompt rather than misleading arithmetic.
6. Check the detail table against grid arithmetic: a 200 mm tile at 2 mm/pixel is 100 × 100; at 0.4 it is 500 × 500 and exceeds the 160,000-cell per-tile limit in Pixel Art. Vector Artwork permits that density on a 2 × 2 wall. Explain workload as sample cells, not promised print-time/file-size multipliers.
7. Test, Print and Assemble remain separate and reachable in Advanced. The export-location illustrations still identify the actual Export tile and Download All controls.


## v1.2 exports and runtime profiles

1. With an empty browser cache, select a Bambu printer. Preview remains usable while printer settings load; exports wait for the matching profile. Switching printers must not apply a late response from the previous selection.
2. Revisit the selected printer with its cache available. The pinned settings should be reused. Test an unavailable upstream source without cache: show a retry action, never a generic-printer fallback.
3. In both guide modes, check **Download All** in the text and toolbar illustration. Simple explains loading/retry; Advanced explains cached profiles and export identifiers.
4. Cancel first-export terms; no file should download. Reopen: agreement is still unchecked and the download action disabled. Accept for a local sample and export; review terms from the controls afterward. A new session requires acceptance again.
5. Verify all wall tiles appear once, at most 36 plates per 3MF. Metadata, rear code and internal code must share the export ID. Open the browser download in Bambu Studio, inspect first colored layers and identification details. Print a physical sample separately before making claims about strength or forensic readability.

## Artwork choices and contextual guidance

1. Start with the 8 × 5 wall at 200 mm per tile and 0.4 mm Vector Artwork. Both Section 05 and Simple → 05 Print layers should state 1.05 mm spacing. Switch to 2 × 2 and confirm both show fine detail instead.
2. Upload a colorful illustration. In Section 04, compare the Main colors pairs with the preview and guide. Switch cleanup between Balanced, Light and Off. Verify each hint changes, and that the cleanup control disappears with Classic matching.
3. Select Pixel Art. Check that Pixel Art is highlighted above the animated sunset and the spacing description and guide selection change. Return to Vector Artwork and check the smooth circle, 0.4 mm target and rematch guidance when the palette is stale.
4. Use the Simple shortcuts for missing colors and smoother outlines. Verify the Advanced cleanup diagram shows the same curve in both examples. Expand, restore and close the guide, checking that the chosen mode and artwork remain unchanged.

## Simple guide knockout covers

1. With covers off, open **Print guide → Simple**. Follow the **Knockout covers** link. Check that the illustrated section follows Board dimensions, the hook-slot animation loads and the instructions mention the two-layer default and automatic backing.
2. Enable covers in Section 02. Check for 0.60 mm at 0.20 mm per layer, then select one pattern layer and check for 0.40 mm. Changing the board’s Colored layers must leave this figure unchanged.
3. Switch to Solid picture board with mounting spacers. Check that the guide says to enable mounting holes and push from the back through the spacer. The illustration should be labeled as a hook slot. Check that Advanced still explains the different opening types.
4. Verify the section fits at 390 px wide and the animation controls stay hidden until hover or keyboard focus.

## Knockout illustration

1. In Section 02, try both Full flat board and Board with spacers. With **Knockout covers** off, verify that the explanation and animation are visible while the mural and tile show open slots. Turn covers on. The explanation and animation should stay in place and the previews should show covered slots. A hex key pushes one cover through the board, then withdraws. The mural and selected tile should retain all covers throughout the animation.
2. Hover over the example and use **Stop knockout animation**. Toggle covers off and on. Check that the illustration stays still and the explanation remains visible. Activate **Play knockout animation** by keyboard. Repeat in **Print guide → Advanced → Print and open knockout covers**.
3. With reduced motion enabled, confirm the board starts fully covered and motion starts only on request.
4. Switch to Solid picture board. With Mounting holes off, check that the tile is solid and Knockout covers is unavailable. The explanation should describe the four mounting holes and how to enable them. Enable mounting holes and toggle covers off and on. The instructions should remain visible throughout. Only the four corners should have circular gaps. Enable spacers and verify that the opening instructions now say to press from the back.
5. Switch back to Board with spacers. Check that the four mounting holes stay open and only the hook slots have covers. Disable covers and confirm the original style and spacer settings remain.

## Board and artwork animations

Check each animation in the controls and guide. With the pointer outside, the image should be unobstructed. Hover over the image, including its center, and confirm that only its own button appears. Click Stop and move away. The button should disappear without restarting playback or shifting the layout. Hover again to play. Tab to the control to check keyboard focus and activate with Space. On touchscreens, tap the image twice to stop and restart without a persistent overlay.

1. Change Board style through all three options and cycle mounting holes and spacers on the picture board. The example should turn from front to rear and show the selected combination. Check both the still and moving versions. Stopping one animation must leave the others running. Set Full flat board to 0 mm, Board with spacers to 10 mm and Solid picture board to 4.5 mm. Compare all three silhouettes in the Advanced guide. On Board with spacers, compare 0 mm and 10 mm. Check the rear silhouette first, both while playing and stopped. Change spacer height from 2 to 40 mm and diameter from 10 to 20 mm. Check the leg lengths and widths on the sample itself and in the Advanced guide. Reset spacers and repeat on a picture board with mounting spacers. Repeat with reduced motion.
2. Under Artwork geometry, watch both views zoom toward the same edge of the sun. Change the selection and verify the highlighted label and explanation change while the left and right examples stay in order. Repeat with reduced motion and in both print guide modes.
3. With 0.20 mm layers, four filament colors and three colored layers, count three horizontal artwork rows and four columns. Check 0.60 mm of artwork and 4.40 mm of backing on a 5 mm tile. Change to one and two layers, then reverse the print orientation and verify the build plate stays below the tile.
4. Enable Knockout covers. Check for a labeled opening, a single backing row over its artwork and tabs only in the bottom row. Check the default 0.60 mm cover with two pattern layers and one backing layer. Change Knockout pattern layers in Section 02 to 1 and 3 for 0.40 and 0.80 mm covers. The board should keep three colored layers. Reduce board color to one layer and confirm all three pattern rows and the backing remain on the cover. Save and reload settings to verify both counts. Verify the cutaway disappears when disabled. With picture-board mounting holes and spacers enabled, the opening should align with a hollow spacer.

## Cross-section of a multicolor wall

1. Load the default 8 × 5 sample and select R01-C01. Confirm the single beige surface filament in the tile details. The cross-section should still show four project colors in three rows, 22 backing layers and an open slot.
2. Check that the only Knockout covers checkbox is in Section 02 and there are no controls in the cross-section. Enable it and check that the mural, Section 05 and the Advanced guide show the covered slots with a single backing layer in each diagram. Select a different tile and verify the schematic palette stays the same. Switch covers off in Section 02 and verify both diagrams return to the open slot.
3. On Solid picture board, disable mounting holes. Verify the diagram has no opening. Enable mounting holes to see the open hole and check the covered version with and without spacers.

## Corner radius

1. In Section 02, check that Corner radius and Corner detail appear together directly below the Board style selector, above the animation. Confirm Full flat board and Board with spacers start at 10 mm and Solid picture board at 1 mm, including with mounting spacers. Set 0 mm, 6 mm and 10 mm. Check the enlarged corner, wall and selected tile. Width, height and tile placement must stay fixed. Set a different radius on each style. Switch back to each and toggle covers to verify its setting is retained.
2. With a multi-tile wall, verify curved junctions and square corners at 0 mm. Check the Simple and Advanced guides, including the selected radius in the Advanced wall diagram.
3. Save and restore settings. Older flat tiles should open square and older spacer boards at 10 mm. Test a 4 mm mounting hole inset by 4 mm at radius 10 mm. Confirm the clearance warning and move the inset to 6 mm to export.
4. Download a blank STL and a colored 3MF. In Bambu Studio inspect the first layer, backing, slot contours, tabs and mounting clearance at the chosen radius. Check the saved radius in the packaged print guide.

## Dense artwork

Use a detailed multicolor painting on a 4 × 3 wall of 200 mm tiles in Vector Artwork at 0.4 mm with 16–32 colors. Match image colors. When dense texture triggers a spacing adjustment, compare the value above the preview and under Surface detail. Both Extracted colors and Filament preview should show the painting. Select a different tile and verify its crop and color estimate. Rematch with fewer colors or a flat illustration. Confirm the texture note disappears when the requested grid fits. Check the Simple and Advanced guide advice against both cases.
