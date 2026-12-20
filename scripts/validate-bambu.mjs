import Module from 'manifold-3d';
import {identifyParts} from '../lib/watermark.mjs';
import {createProvenance} from '../lib/provenance.mjs';
const api=await Module();api.setup();
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {defaults,tileParts,makeProject3mf} from '../lib/geometry.mjs';
import {traceVectorRegions} from '../lib/vector-artwork.mjs';
import {tileVectorRegions} from '../lib/vector-tiles.mjs';
import {solidExtruder} from '../lib/solid-extrusion.mjs';
import profiles from '../lib/bambu-profiles.mjs';
import {unzipSync,strFromU8} from 'fflate';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {validateSliced} from './validate-sliced.mjs';
import {printerLimits} from '../lib/printers.mjs';
import {validateTowerClearance} from './validate-tower-clearance.mjs';
import {slicedPlates} from './sliced-plates.mjs';
// Requires a local Bambu Studio installation. Exits nonzero on import, slicing,
// normative G-code validation, or incorrect colored/backing layers.
const studio=process.env.BAMBU_STUDIO||'/Applications/BambuStudio.app/Contents/MacOS/BambuStudio';
const root=path.resolve(process.env.BAMBU_VALIDATION_ROOT||'outputs/validation');mkdirSync(root,{recursive:true});
for(const printer of Object.keys(profiles).filter(key=>!process.argv[2]||process.argv.slice(2).includes(key))){
 const c={...defaults,printer,cols:2,rows:1,width:80,height:80,filaments:defaults.palette.map(()=>({family:'Bambu PLA Basic',colorName:'Custom color'})),backingFilament:{family:'Bambu PLA Basic',colorName:'Custom color'}};
 if(!c.backLabel)throw Error('Expected tile IDs to be enabled by default.');
 c.provenance=createProvenance(new Date().toISOString());
 if(process.env.SURFACE_COLORS){c.palette=['#111111','#cc3333','#33aa55','#3366cc','#ddaa22','#aa44aa','#44aaaa','#bbaa88'].slice(0,Number(process.env.SURFACE_COLORS));c.filaments=c.palette.map(()=>({family:'Bambu PLA Basic',colorName:'Custom color'}));}
 if(process.env.TEST_LAYER_HEIGHT)c.layerHeight=Number(process.env.TEST_LAYER_HEIGHT);
 if(process.env.PRIME_TOWER_STYLE)c.primeTowerStyle=process.env.PRIME_TOWER_STYLE;
 if(process.env.MAX_TILE){const p=printerLimits(c);c.width=Math.floor(p.usableWidth/c.pitch)*c.pitch;c.height=Math.floor(p.usableDepth/c.pitch)*c.pitch;}
 const vector=process.env.BAMBU_VECTOR==='1';
 let tiles;
 if(vector){
  c.artworkGeometry='vector';c.pixel=1;
  const nx=Math.ceil(c.width*2),ny=Math.ceil(c.height),raster={nx,ny,wallWidth:c.width*2,wallHeight:c.height};
  // Broad sinusoidal bands cross the seam; every band reaches each tile.
  // The fixture exercises the production solid extruder, board holes and curved
  // shared material interfaces without relying on any private artwork.
  const labels=Uint8Array.from({length:nx*ny},(_,i)=>{
   const x=i%nx,y=Math.floor(i/nx),shift=2.5*Math.sin(x/11);
   return Math.max(0,Math.min(c.palette.length-1,Math.floor((y+shift)*c.palette.length/ny)));
  });
  const regions=traceVectorRegions(labels,nx,ny,c.palette.length+1,{pixelSizeMm:1});
  tiles=Array.from({length:2},(_,col)=>({name:`R01-C0${col+1}`,row:0,col,parts:tileParts(c,labels,nx,ny,col,0,solidExtruder(api),tileVectorRegions(regions,raster,c,col,0))}));
 }else tiles=Array.from({length:2},(_,col)=>({name:`R01-C0${col+1}`,row:0,col,parts:tileParts(c,Uint8Array.from({length:c.palette.length},(_,i)=>i),c.palette.length===4?2:4,2,col,0)}));
 for(const tile of tiles){const identified=identifyParts(api,tile.parts,c);tile.parts=identified.parts;tile.mark=identified.mark;}
 const dir=path.join(root,(process.env.PRIME_TOWER_STYLE?`${printer}-tower-${process.env.PRIME_TOWER_STYLE}`:printer)+(process.env.MAX_TILE?'-max':'')+(process.env.SURFACE_COLORS?`-${c.palette.length}colors-${c.layerHeight}mm`:'')+(vector?'-vector':''));mkdirSync(dir,{recursive:true});
 const input=path.join(dir,'fixture.3mf'),output=path.join(dir,'sliced.3mf');writeFileSync(input,makeProject3mf(tiles,c));
 const gcodeOnly=process.env.BAMBU_GCODE_ONLY==='1';
 const run=spawnSync(studio,['--debug','2','--slice','0',...(gcodeOnly?['--outputdir',dir]:['--export-3mf',output]),input],{cwd:dir,encoding:'utf8',timeout:180000,maxBuffer:8e6});
 writeFileSync(path.join(dir,'bambu.log'),(run.stdout||'')+(run.stderr||''));
 if(run.error||run.status!==0)throw Error(`${printer}: slicer failed (${run.status??run.signal}). See ${dir}/bambu.log. ${run.error||''}`);
 if(gcodeOnly){for(const [,code] of slicedPlates(dir))assert.ok(code.includes(`; printer_settings_id = ${profiles[printer].machineId}`));}else{
 const sliced=unzipSync(readFileSync(output));
 const exported=JSON.parse(strFromU8(sliced['Metadata/project_settings.config']));
 assert.equal(exported.printer_settings_id,profiles[printer].machineId);}
 const report=validateSliced(gcodeOnly?dir:output,{colors:c.palette.length,layerHeight:c.layerHeight});
 assert.equal(report.plates,2);
 const clearance=validateTowerClearance(gcodeOnly?dir:output,c);
 console.log('Minimum measured tower gap (mm):',Math.min(...clearance.map(p=>p.gap)).toFixed(3));
 console.log(printer,report);

}
