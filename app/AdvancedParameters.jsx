import {guideBoardConfig} from '../lib/board-illustration.mjs';
import BoardStylePreview,{KnockoutPreview} from './BoardStylePreview.jsx';
import PrintCrossSection from './PrintCrossSection.jsx';
import SurfaceDetailExample from './SurfaceDetailExample.jsx';
import {CleanupExample,PlateSpaceDiagram,WallDimensionsDiagram,MountingDiagram,SlotDiagram,SeamComparison,CropComparison,OrientationDiagram} from './GuideDiagrams.jsx';
import {layerPlan} from '../lib/layers.mjs';

function Parameters({items}){return <dl className="guide-parameters">{items.map(([name,description])=><div key={name}><dt>{name}</dt><dd>{description}</dd></div>)}</dl>;}
function Topic({title,children,visual}){return <div className={`guide-topic${visual?' has-visual':''}`}><div><h4>{title}</h4>{children}</div>{visual&&<aside className="guide-topic-visual">{visual}</aside>}</div>;}
function Towers(){return <figure><svg viewBox="0 0 320 160" role="img" aria-label="Standard reserves a compact square beside the tile. Wall-style reserves a wide shallow strip behind it. Schematic comparison.">
 {[false,true].map((wall,i)=><g key={i} transform={`translate(${i*160} 0)`}><rect x="9" y="9" width="142" height="115" rx="5" fill="#fff" stroke="#839b89"/>{wall?<><rect x="24" y="22" width="112" height="18" rx="3" fill="#df9360"/><rect x="24" y="51" width="112" height="58" rx="3" fill="#dce7de"/></>:<><rect x="21" y="22" width="41" height="41" rx="3" fill="#df9360"/><rect x="73" y="22" width="65" height="87" rx="3" fill="#dce7de"/></>}<text x="80" y="147" textAnchor="middle" fontSize="13">{wall?'Wall-style':'Standard'}</text></g>)}
 </svg><figcaption>Orange = tower reserve · green = tile. Schematic, not a clearance guarantee.</figcaption></figure>;}

export default function AdvancedParameters({config:c,colors,Step,ColorDiagram}){
 const layers=layerPlan(c),validLayers=layers?.valid;
 return <section className="guide-group" id="guide-configure" aria-labelledby="guide-configure-title">
  <h2 id="guide-configure-title">Configure</h2>
  <nav className="guide-step-nav advanced-section-nav" aria-label="Configuration sections">{['Printer','Board dimensions','Artwork','Color palette','Print layers'].map((name,i)=><a key={name} href={`#guide-step-${i+1}`}>{String(i+1).padStart(2,'0')} {name}</a>)}</nav>
  <Step number={1} title="Printer">
   <Topic title="Choose the machine before sizing the tiles" visual={<PlateSpaceDiagram/>}>
    <Parameters items={[
     ['Printer model','Select the machine you will use. This sets the build-volume limits, compatible filament presets and the exported printer profile. Bambu settings are downloaded on demand from a fixed, tested upstream version and cached in this browser. A new printer or cleared cache needs an internet connection. If loading fails, use Retry printer settings; exports wait until the settings are ready. Changing the printer can rematch the palette and change the initial color count; review Section 04 afterward.'],
     ['Build volume / Usable maximum tile area','Build volume is the machine’s overall limit. Usable maximum tile area is the smaller rectangle left after edge margins, printer exclusion zones and the tower reserve. Size each tile against the usable area, not the overall bed.'],
     ['Use maximum tile size','Applies the displayed usable width and height to every tile. Columns and rows stay the same, so the total wall size changes. Recheck the wall dimensions, crop and seam pattern afterward.']
    ]}/>
   </Topic>
   <Topic title="Choose a prime tower style" visual={<Towers/>}>
    <Parameters items={[
     ['Automatic','Tries Standard first, then Wall-style when needed to fit the layout. Use this as a starting point; the preview identifies the chosen style.'],
     ['Standard','Reserves a compact square tower. Choose it to keep that style in the Bambu project; a large tile may need to shrink to leave room.'],
     ['Wall-style','Reserves a wide, shallow tower behind the tile. It can free depth for a larger tile, but still needs enough room across the plate.'],
     ['One filament','A single-filament project needs no prime tower. A different backing color also counts as a filament. The reserved footprint is an estimate; inspect the actual tower after slicing.']
    ]}/>
   </Topic>
   <Topic title="Open Build plate settings">
    <Parameters items={[
     ['Edge / brim margin','Reserved space at the bed edges, in millimeters; the default is 5 mm. Increasing it reduces usable width and depth. This allowance does not add a brim. If you enable a brim in the slicer, check that it fits.'],
     ['Minimum tower clearance','Minimum total depth to reserve for the tower area—not just the empty gap between tower and tile. Leave 0 for the calculated footprint, sizing buffer and 3 mm separation. Increase it for extra space; entering a smaller value does not override the calculated minimum.'],
     ['Bed width / Bed depth / Build height','Shown for Custom printer. Enter the usable machine dimensions in millimeters: left-to-right, front-to-back, and vertical height. Board thickness plus spacer height must fit the build height. Custom-printer projects need manual plate arrangement and printer setup in your slicer.']
    ]}/>
    <p className="guide-checkpoint"><strong>Before moving on:</strong> confirm the printer, then set the tile size in Section 02. Review the usable area again after changing filaments, layers or tower style.</p>
   </Topic>
  </Step>
  <Step number={2} title="Board dimensions">
   <Topic title="Set the wall grid and each tile’s size" visual={<WallDimensionsDiagram config={c}/> }>
    <Parameters items={[
     ['Columns / Rows','Columns count across the wall; rows count down. These are tile counts, not millimeters. The wall supports up to 100 tiles in total. More tiles add seams and print jobs.'],
     ['Board width / Board height','Dimensions of one tile, in millimeters. Changing them changes every tile and the full wall size. Spacer designs can resize: the legs follow the corners while the original slot and mounting-hole profiles keep their size.'],
     ['Board thickness','Total body thickness, including artwork layers. It is adjustable from 1–20 mm without spacers; spacer styles use a fixed 5 mm body. This value excludes the rear legs.'],
     ['Tile gap','Installed space between adjacent tiles, from 0–20 mm. The artwork spans these gaps; they are not extra strips printed on a tile. Use the intended assembly gap before positioning the image.']
    ]}/>
    <div className="guide-formula">Wall width = columns × tile width + (columns − 1) × gap<br/>Wall height = rows × tile height + (rows − 1) × gap</div>
   </Topic>
   <Topic title="Choose Board style">
    <p>Each sample shows the corner radius for its style. With spacers selected, the rear view shows the height and diameter of each leg. Hover over an example to reveal its playback control. On a touchscreen, tap the image to stop or play it.</p>
    <div className="guide-style-cards">
     {[['full-flat-board','Full flat board','Hook slots and a flat back. Adjust the slot pattern, body thickness and seam alignment.'],['board-with-spacers','Board with spacers','Hook slots and four open mounting holes. Adjust the tile size and rear legs.'],['solid-picture-board','Solid picture board','No hook slots. Use it for tiled artwork; mounting holes and mounting spacers are independently optional.']].map(([id,name,description])=><figure key={id}><h5>{name}</h5><BoardStylePreview config={guideBoardConfig(c,id)}/><figcaption>{description}</figcaption></figure>)}
    </div>
    <Parameters items={[
     ['Corner radius','Set the curve directly below Board style. Full flat board and Board with spacers start at 10 mm. Solid picture board starts at 1 mm, even with mounting spacers. Each style remembers its own setting from 0 to 10 mm. Use 0 mm for square corners. Larger curves leave more space where tiles meet. If a mounting hole is too close to the curve, increase its inset or reduce the radius.']
    ]}/>
   </Topic>
   <Topic title="Print and open knockout covers" visual={<KnockoutPreview example/>}>
    <p>Turn on <strong>Knockout covers</strong> under any Board style. On a pegboard, only the hook slots get covers. Board with spacers uses straight 5 × 15 mm slot openings at the front so the tabs can attach. On Solid picture board, turn on Mounting holes to cover the four corner holes. The rest of the tile stays solid.</p>
    <p>Full flat board uses an inset pattern. A slot needs 0.8 mm of board around it, so positions too close to a tile edge are skipped. Use a multiple of the pitch for the tile dimensions and zero tile gap for a regular pattern.</p>
    <p>Set <strong>Knockout pattern layers</strong> in Section 02 to 1, 2 or 3. The default is 2. At 0.20 mm per layer the covers are 0.40, 0.60 or 0.80 mm thick, including a full layer of your backing filament across the color boundaries. The board keeps its own thickness.</p>
    <p>Print face-down. In the slicer, check the first layer for eight 0.50 mm tabs per cover (four for mounting holes smaller than 3.5 mm) and the next layer for a clear 0.30 mm gap all around. Use Arachne walls, 0.50 mm initial line width and concentric top and bottom surfaces. Print one tile first.</p>
    <p>Let the tile cool. Support the area around the opening. Press with a blunt hex key from the artwork side. For tapered picture-board mounting holes, push from the back through the spacer instead. Clear any remaining tabs before fitting hardware.</p>
   </Topic>
   <Topic title="Configure mounting holes and rear spacers" visual={<MountingDiagram/>}>
    <Parameters items={[
     ['Mounting spacers','Solid picture board only: adds the same four hollow rear legs as Board with spacers. Enabling them sets a 5 mm body, requires face-down printing and leaves space between the legs for a tile ID.'],
     ['Spacer height','Clearance from the back of the board to the end of each leg. Default 10 mm; adjustable from 2–40 mm. It adds to the body thickness, so a 5 mm board with 10 mm legs is about 15 mm deep overall.'],
     ['Spacer diameter','Outer diameter of each individual leg, not the mounting hole. Default 15 mm; adjustable from 10–20 mm. Changing it does not change the reference bore profile. Reset spacers restores 10 mm height and 15 mm diameter.'],
     ['Mounting holes','Solid picture board only: adds four through-holes per tile. Turn off for an unbroken picture surface. With spacers enabled, the holes follow the reference bore and align with the legs; with holes off, the hollow legs remain closed at the picture face.'],
     ['Mounting-hole diameter','Shown for a solid picture board with holes and no spacers. Sets the opening size, from 2–12 mm; default 4.5 mm. These are straight holes without countersinks. Test the intended hardware.'],
     ['Mounting-hole inset','Distance from both tile edges to a hole’s center; default 10 mm. A larger inset moves holes farther inward. The app requires at least 2 mm of material around the edges and between neighboring holes.']
    ]}/>
   </Topic>
   <Topic title="Align the seams on a Full flat board" visual={<SeamComparison/>}>
    <Parameters items={[
     ['Shared edge slots','Uses one wall-wide pattern. Neighboring tiles can contribute half of a slot at their shared edge. For regular spacing, use tile dimensions that are multiples of Pattern pitch. Rounded corners widen the opening where four tiles meet. Use 0 mm for both Corner radius and Tile gap to keep a full slot there.'],
     ['Inset slots','Shifts the pattern inward. This is not a guarantee that every slot stays clear of every seam: tile size, pitch and gap still affect where slots land.'],
     ['Knockout covers','Hole pattern adjusts size and pitch. Seam alignment is fixed to inset so each cover stays on one tile.'],
     ['Other board styles','Spacer boards retain their reference pattern and solid picture boards have no hook slots. Their controls do not include Seam alignment or Hole pattern.']
    ]}/>
   </Topic>
   <Topic title="Open Hole pattern" visual={<SlotDiagram/>}>
    <Parameters items={[
     ['Slot width','Opening width, default 5 mm. A wider opening changes hook fit and removes more material.'],
     ['Slot height','Full capsule height including both rounded ends, default 15 mm. It must be at least the slot width and leave clearance to neighboring slots.'],
     ['Pattern pitch','Center-to-center spacing within a row, default 40 mm. Adjacent rows are offset by half a pitch. Reducing it adds more openings; increasing it spaces them farther apart.']
    ]}/>
    <p className="guide-checkpoint"><strong>Fit check:</strong> export a blank tile before committing to a custom hole pattern or mounting dimensions. Changing slot size can make existing accessories fit differently.</p>
   </Topic>
  </Step>
  <Step number={3} title="Artwork">
   <Topic title="Upload and choose how the image fills the wall" visual={<CropComparison/>}>
    <Parameters items={[
     ['Upload an illustration','Accepts PNG, JPG, WebP or SVG up to 25 MB. Bold outlines, few colors and broad connected shapes translate well to filament regions. Fine texture, gradients and tiny isolated features are harder to preserve. Check the loaded filename and preview before proceeding.'],
     ['Fill canvas','At 100% scale, enlarges the artwork enough to cover the wall. If image and wall proportions differ, excess artwork is cropped. Use this when filling the entire wall matters more than keeping every edge of the image.'],
     ['Fit artwork','At 100% scale, shows the whole image. Different proportions leave uncovered areas that use the backing/background filament. Transparent image areas also use that filament.']
    ]}/>
   </Topic>
   <Topic title="Refine the crop without resizing the board">
    <Parameters items={[
     ['Scale','25–400% of the chosen Fill/Fit placement. Raising it zooms into the artwork; lowering it reveals more of the image and can expose background areas. It does not change tile dimensions. Scroll over Original or Adjust artwork to zoom around the pointer.'],
     ['Adjust artwork','Enables dragging on the main preview. Horizontal position and Vertical position appear while adjusting. At an exact fit there may be no movement along that axis.'],
     ['Horizontal position / Vertical position','Range 0–100%, with 50% centered. Dragging and sliders control the same placement; use the preview to judge the crop. These percentages describe alignment within the available space, not millimeters.'],
     ['Reset crop / Done adjusting','Reset crop restores Fill canvas, 100% scale and centered positioning. Done adjusting returns to tile inspection. Uploading another image also resets scale and position, so review its crop.']
    ]}/>
    <div className="guide-comparison-table"><table><caption>Use the preview modes to check each stage</caption><thead><tr><th>Mode</th><th>What to inspect</th></tr></thead><tbody><tr><th>Original</th><td>Image composition, crop and position.</td></tr><tr><th>Extracted colors</th><td>How reducing the image palette changes its regions.</td></tr><tr><th>Filament preview</th><td>The colors assigned to those regions for printing.</td></tr></tbody></table></div>
    <p className="guide-checkpoint"><strong>Inspect the seams:</strong> toggle the tile grid and check whether important faces, lettering or small details fall across a gap.</p>
   </Topic>
  </Step>
  <Step number={4} title="Color palette">
   <Topic title="Choose the spools for your picture" visual={<ColorDiagram config={c}/>}>
    <Parameters items={[
     ['Filament range','Choose the group you have available. All Bambu PLA and All Bambu PETG include several compatible families. Check that you own each suggested spool.'],
     ['Number of surface colors','With Preserve artwork, this is a limit of 1–32 colors. A simple drawing may need fewer. A different backing takes an extra spool. With Classic matching, the number counts image colors and several may share a spool.'],
     ['Color matching','Preserve artwork looks at the visible crop and picks the main colors before extra shades. For example, it can keep a red accent before adding a second blue. Classic matching picks a spool for each color from the full image separately. Use it to reproduce an older palette. Switching to Classic clears kept colors.'],
     ['Main colors','Open this list under Preserve artwork to see which colors got a match. If a color is missing, increase Number of surface colors. If the closest spool looks dull, try a wider Filament range or choose a swatch yourself.']
    ]}/>
   </Topic>
   <Topic title="Clean up stray dots without losing small details" visual={<CleanupExample/>}>
    <Parameters items={[
     ['Texture cleanup','Start with Balanced for solid fills and scanned drawings. It can strengthen pen strokes. Choose Light for subtle shading, or Off to preserve intentional texture. Compare eyes and lettering in Original and Filament preview.'],
     ['Match image colors','Refresh the palette after cropping or switching geometry. In Pixel Art, also refresh after changing Surface detail. Vector Artwork picks colors from the crop independently of detail.'],
     ['Automatic matching','Changing the range, color count, matching method or cleanup runs matching again. To retain a spool in Preserve artwork, select Keep when rematching first.']
    ]}/>
   </Topic>
   <Topic title="Review every source → filament assignment">
    <Parameters items={[
     ['Filament type','Selects the material family and corresponding slicer preset for that region. Keep compatible materials throughout the surface and backing. A color swatch alone cannot establish material compatibility.'],
     ['Filament color','Select a named manufacturer swatch to set the display color and exported filament name. Compare it with the spool you will actually load.'],
     ['Display color','Manual hexadecimal color for the preview. Editing it creates a custom color within the chosen family. It recolors the assigned region; it does not add a new source region or physically mix materials.'],
     ['Keep when rematching','Reserves this filament color in Preserve artwork. To add an important missing color, change one surface assignment to that named swatch, check Keep when rematching, then click Match image colors. It must belong to the selected range and fit within the surface-color budget. This keeps a spool choice available; it does not lock an image region. Uncheck it before choosing a range that excludes it.'],
     ['Use source colors as custom filaments','Replaces matched swatches with the extracted source colors. Use it when supplying your own matching spools, not to manufacture an unavailable color. Custom / other brand exports start from Generic PLA; choose the real material preset in the slicer.'],
     ['Undo custom filaments','Restores the assignments saved before applying source colors. Use it immediately if that change was accidental; rematching, changing a surface assignment, uploading artwork or loading settings clears this undo.']
    ]}/>
   </Topic>
   <Topic title="Read color mapping and usage estimates">
    <Parameters items={[
     ['Source colors → Matched filament','The list beside the canvas pairs a representative source color with its assigned filament. In Preserve artwork, percentages follow the processed visible crop. They describe sampled image area, not grams of printed plastic. Manufacturer screen swatches are approximate; they do not predict gloss, opacity, lighting or the effect of backing.'],
     ['Calculating / Calculated','Estimates refresh when artwork, geometry, print layers or filament assignments change. Wait for Calculated before reading the totals. Whole-canvas totals and selected-tile totals cover different scopes.'],
     ['Filaments in this tile','Select a tile to see only its used surface and backing materials, with estimated mass and length. A tile may use fewer colors than the whole canvas.'],
     ['Estimate limits','Model estimates assume the exported infill, walls and shell settings. They exclude purge, prime towers, supports and failed prints. Use the sliced project’s totals for the final spool check.']
    ]}/>
    <p className="guide-checkpoint"><strong>Material check:</strong> choosing PLA or PETG for the artwork switches an incompatible backing to that family. Review Section 05 after manual changes; do not combine PLA and PETG in one board.</p>
   </Topic>
  </Step>
  <Step number={5} title="Print layers">
   <Topic title="Set the printing direction and color depth" visual={<OrientationDiagram/>}>
    <Parameters items={[
     ['Print orientation','Face-down prints the picture against the build plate first. Face-up prints the backing first and the artwork last. Spacers and knockouts require face-down printing. Export applies the orientation; do not mirror or flip the project again.'],
     ['Layer height','Vertical thickness of one printed layer, from 0.08–0.4 mm; default 0.2 mm. Both the first layer and later layers must match this value in the slicer. Choose a value supported by your nozzle/material profile. Smaller layers require more layers for the same height.'],
     ['Colored layers','Artwork depth is Colored layers × Layer height, capped at the board thickness. Default 3 × 0.2 mm = 0.6 mm. Increasing it replaces backing depth with artwork colors. Knockout pattern layers in Section 02 control only the covers. Each gets one extra layer of the backing filament.'],
     ['Face-up thickness','When a separate backing remains, Board thickness must be an exact multiple of Layer height so the artwork starts at a layer boundary. For example, 5 mm ÷ 0.2 mm = 25 layers.']
    ]}/>
   </Topic>
   <Topic title="Choose how the edges print" visual={<SurfaceDetailExample config={c}/>}>
    <Parameters items={[
     ['Artwork geometry','Vector Artwork traces the edges between colors before dividing the picture into tiles. Choose it for logos, lettering and curves. A PNG or JPG works too. Pixel Art prints each square with a flat edge. Older saved projects can open in that mode.'],
     ['Surface detail','A smaller value reads finer marks across the face of the tile. Layer height controls thickness. Changing it will not smooth stair steps in the picture.']
    ]}/>
    <div className="guide-comparison-table"><table><caption>Example: a 200 × 200 mm tile</caption><thead><tr><th>Surface detail</th><th>Sample grid</th><th>Typical use</th></tr></thead><tbody>{[[4,'50 × 50','Fast composition check'],[2,'100 × 100','Quick draft'],[1,'200 × 200','Intermediate detail'],[0.8,'250 × 250','Finer artwork'],[0.4,'500 × 500','Small features; highest workload']].map(([mm,grid,use])=><tr key={mm}><th>{mm} mm / pixel</th><td>{grid}</td><td>{use}</td></tr>)}</tbody></table></div>
    <p>Switching to Vector Artwork sets the target to 0.4 mm / pixel. Large walls, large tiles and dense textures may need wider spacing. Check Surface detail for the spacing used by both previews and the export. For textured paintings, try fewer colors to retain finer marks. Pixel Art allows 160,000 squares per tile, so switching back can also increase the value.</p>
    <p className="guide-checkpoint"><strong>Check one curved edge.</strong> Compare Original with Filament preview. Export the tile and zoom in on the colored layers in your slicer. If a stroke still disappears, enlarge the artwork or thicken the stroke in the source.</p>
   </Topic>
   <Topic title="Review the current cross-section" visual={validLayers?<PrintCrossSection config={c} colors={colors}/>:undefined}>
    {validLayers?<div className="guide-formula"><strong>Current body: {c.thickness} mm</strong><br/>Artwork: {layers.depth.toFixed(2)} mm · Backing: {Math.max(0,layers.backing).toFixed(2)} mm<br/>{layers.full?'Artwork colors fill the body thickness.':`${c.colorLayers} artwork layers at ${c.layerHeight} mm per layer.`}</div>:<p>Correct the layer settings to see a valid artwork/backing depth.</p>}
    <p>Each colored row shows one artwork layer across the project palette. Individual tiles may use fewer colors. Turn on <strong>Knockout covers</strong> under Board style in Section 02 to see the cover in the cross-section. The arrow points to its single backing layer. Only the first layer has tabs. Test the actual filament combination; translucent material is especially sensitive to the backing and thickness.</p>
    <Parameters items={[
     ['Single-color backing / Background filament','Choose its material family, named color or custom display color just as for a surface filament. It fills the body behind the artwork and any uncovered image areas; spacer legs use it too. At full color depth the control is called Background filament because no separate backing body remains.'],
     ['Match dominant surface color','Assigns the first, dominant surface filament to the backing/background. This can avoid adding a separate spool. Check the preview because uncovered artwork areas also change.'],
     ['Engrave tile ID on the back','On by default for all board styles. Each tile carries its row and column, such as R01-C01 for the top-left tile. The label sits on the back panel clear of holes and feet. Reduce Colored layers if there is too little backing for the recess.']
    ]}/>
   </Topic>
   <Topic title="Export identification"><p>Every exported tile includes a small rear export code and an enclosed internal pattern, alongside identification metadata in its 3MF. These contain no name or email and are separate from the optional row/column label. Allow at least 1.6 mm body thickness at 0.2 mm layers (2.4 mm at 0.4 mm layers) and clear space between holes. Export will explain if a mark cannot fit. Inspect the sliced rear detail and internal cavities, and test the print’s strength. Identifiers can be removed; they do not prove ownership or prevent copying. See Service terms &amp; export identification below the design controls.</p></Topic>
   <Topic title="Optional imports and saving your setup">
    <Parameters items={[
     ['Import STL dimensions','Below Section 05, available without spacers. An STL up to 50 MB supplies only its width, height and thickness. Review them, then choose Apply dimensions. The mesh, slots and feet are not imported; the selected board style is generated again.'],
     ['Save settings as…','Saves the current configuration as JSON. Keep the original artwork separately. If the file picker is unavailable, check your downloads.'],
     ['Load settings','Upload the matching artwork first, then load the JSON file to restore the crop, geometry and filament choices. Older projects open in Pixel Art mode.']
    ]}/>
   </Topic>
  </Step>
 </section>;
}
