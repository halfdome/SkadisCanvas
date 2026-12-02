import test from 'node:test';
import assert from 'node:assert/strict';
import {quantizePreserved,assignmentPalette,prepareArtworkPixels,mapPreparedPixels,optimizeArtworkPixels,matchLegacyPalette} from '../lib/artwork-colors.mjs';
import {hexToOklab} from '../lib/filament-optimizer.mjs';
import {tileFromArtworkRaster,artworkRasterKey} from '../lib/image.mjs';
import {usageConfigKey} from '../lib/usage-calculation.mjs';
import {defaults,validatePreview} from '../lib/geometry.mjs';
const rgba=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).concat(255);
const mainAnchor=(id,sourceColor,matchedColor,slot,extra={})=>{
 const sourceLab=hexToOklab(sourceColor),chroma=Math.hypot(sourceLab[1],sourceLab[2]);
 return {id,familyId:id,tier:'main',sourceColor,sourceLab,matchedColor,slot,tolerance:.09,hueTolerance:22,
  lightnessRange:[Math.max(0,sourceLab[0]-.08),Math.min(1,sourceLab[0]+.08)],
  chromaRange:[Math.max(0,chroma-.04),Math.min(1,chroma+.04)],
  priority:1,fraction:.4,coherentFraction:.35,largestRegionFraction:.3,regionCount:1,...extra};
};
const prioritizedConfig=()=>({
 ...defaults,colorMethod:'preserve',textureCleanup:'off',pixel:1,
 palette:['#206c45','#4da5a0','#000000','#ffffff'],
 assignmentPalette:['#206c45','#4da5a0','#000000','#ffffff'],
 sourcePalette:['#72b865','#56b7a3','#000000','#ffffff'],
 priorityAnchors:[mainAnchor('green','#72b865','#206c45',0),mainAnchor('teal','#56b7a3','#4da5a0',1)],
});

test('manual filament changes preserve the optimized region assignments',()=>{
 const data=Uint8ClampedArray.from(['#00ae42','#0086d6'].flatMap(rgba));
 const before={...defaults,colorMethod:'preserve',textureCleanup:'off',sourcePalette:['#00af43','#0187d7'],assignmentPalette:['#00ae42','#0086d6'],palette:['#00ae42','#0086d6']};
 const after={...before,palette:['#0086d6','#00ae42']};
 assert.deepEqual([...mapPreparedPixels(data,2,1,before).labels],[0,1]);
 assert.deepEqual([...mapPreparedPixels(data,2,1,after).labels],[0,1]);
 assert.deepEqual(assignmentPalette(after),before.assignmentPalette);
});

test('principal source colors determine final labels even when the catalog metric would merge them',()=>{
 const width=12,height=8,source=[],expected=[];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const detail=x===5||(x===2&&y===3),highlight=x===2&&y===2;
  source.push(...rgba(detail?'#000000':highlight?'#ffffff':x<5?(y%2?'#75b965':'#72b865'):'#56b7a3'));
  expected.push(detail?2:highlight?3:x<5?0:1);
 }
 const data=Uint8ClampedArray.from(source),config=prioritizedConfig();
 // The green and teal source patches both choose the teal swatch under the
 // unconstrained catalog metric. Merely retaining green in the palette fails.
 assert.equal(quantizePreserved(Uint8ClampedArray.from(rgba('#72b865')),config.assignmentPalette)[0],1);
 for(const strength of ['off','light','balanced']){
  const c={...config,textureCleanup:strength},prepared=prepareArtworkPixels(data,width,height,c);
  const mapped=mapPreparedPixels(prepared,width,height,c);
  assert.deepEqual([...mapped.labels],expected);
  assert.ok(mapped.diagnostics.priorityAssignments.anchors.every(a=>a.assignedPixels>0&&a.retainedPixels===a.assignedPixels));
 }
});

test('main-color identity survives both cleanup passes on a weak source boundary',()=>{
 const width=9,height=9,center=40,c=prioritizedConfig();
 const data=Uint8ClampedArray.from(Array.from({length:width*height},(_,i)=>rgba(i===center?'#72b865':'#75b965')).flat());
 const lightness=c.priorityAnchors[0].sourceLab[0];
 c.priorityAnchors=[{...c.priorityAnchors[0],lightnessRange:[lightness-.001,lightness+.001]}];
 c.textureCleanup='balanced';
 const mapped=mapPreparedPixels(data,width,height,c);
 assert.equal(mapped.labels[center],0);
 assert.equal(mapped.labels[center-1],1);
 assert.deepEqual(mapped.diagnostics.priorityAssignments.anchors.map(a=>[a.assignedPixels,a.retainedPixels]),[[1,1]]);
 assert.equal(mapped.diagnostics.cleanup.protectedComponents,1);
});

test('a supported light source shade remains distinct within its main color family',()=>{
 const c=prioritizedConfig();
 c.palette[2]=c.assignmentPalette[2]='#b8d9a8';
 c.priorityAnchors.push(mainAnchor('green-light','#b3d5a9','#b8d9a8',2,{familyId:'green',tier:'shade'}));
 const data=Uint8ClampedArray.from(['#72b865','#b3d5a9','#56b7a3'].flatMap(rgba));
 assert.deepEqual([...mapPreparedPixels(data,3,1,c).labels],[0,2,1]);
});

test('shade guidance does not freeze weak paint grain while principal cores remain fixed',()=>{
 const palette=['#72b865','#649c69','#4da5a0'];
 const c={...prioritizedConfig(),palette,assignmentPalette:[...palette],textureCleanup:'balanced',
  priorityAnchors:[mainAnchor('green',palette[0],palette[0],0),mainAnchor('green-shade',palette[1],palette[1],1,{familyId:'green',tier:'shade'}),mainAnchor('teal',palette[2],palette[2],2)]};
 const data=Uint8ClampedArray.from(Array.from({length:121},(_,i)=>rgba(((i%11)+Math.floor(i/11))%2?'#6ba967':'#6bab67')).flat());
 const unsimplified=mapPreparedPixels(data,11,11,{...c,textureCleanup:'off'}),simplified=mapPreparedPixels(data,11,11,c);
 assert.equal([...unsimplified.labels].filter(label=>label===1).length,60);
 assert.ok([...simplified.labels].every(label=>label===0));
 assert.equal(simplified.diagnostics.cleanup.components,1);
 const [main,shade]=simplified.diagnostics.priorityAssignments.anchors;
 assert.equal(main.assignedPixels,61);assert.equal(main.retainedPixels,61);
 assert.equal(shade.assignedPixels,60);assert.equal(shade.retainedPixels,0);
 // A coherent darker region remains: only the low-contrast alternating grain
 // above is simplified, not every pixel classified as a shade.
 const blocks=Uint8ClampedArray.from(Array.from({length:144},(_,i)=>rgba(i%12<6?palette[0]:palette[1])).flat());
 const preserved=mapPreparedPixels(blocks,12,12,c);
 for(let i=0;i<144;i++)assert.equal(preserved.labels[i],i%12<6?0:1);
});

test('a reserved pale teal stays Ice Blue beside stronger green and cream anchors',()=>{
 const palette=['#a3d8e1','#61c680','#e8dbb7','#000000'];
 const c={...prioritizedConfig(),palette,assignmentPalette:[...palette],priorityAnchors:[
  mainAnchor('pale-teal','#8cc6c1',palette[0],0),mainAnchor('green',palette[1],palette[1],1),mainAnchor('cream',palette[2],palette[2],2)]};
 const width=18,height=12,data=Uint8ClampedArray.from(Array.from({length:width*height},(_,i)=>{
  const x=i%width,y=Math.floor(i/width);
  return rgba(y===6?'#000000':x<6?(y%2?'#90c9c4':'#8cc6c1'):x<12?palette[1]:palette[2]);
 }).flat());
 for(const textureCleanup of ['off','light','balanced']){
  const mapped=mapPreparedPixels(data,width,height,{...c,textureCleanup});
  for(let i=0;i<mapped.labels.length;i++)assert.equal(mapped.labels[i],Math.floor(i/width)===6?3:i%width<6?0:i%width<12?1:2);
  const pale=mapped.diagnostics.priorityAssignments.anchors[0];
  assert.equal(pale.assignedPixels,66);assert.equal(pale.retainedPixels,66);
 }
});

test('ambiguous overlapping source families fall back to ordinary matching',()=>{
 const c=prioritizedConfig();
 c.priorityAnchors=[mainAnchor('first','#72b865',c.assignmentPalette[0],0),mainAnchor('second','#75b965',c.assignmentPalette[1],1)];
 const data=Uint8ClampedArray.from(rgba('#73b866')),mapped=mapPreparedPixels(data,1,1,c);
 assert.deepEqual(mapped.labels,quantizePreserved(data,c.assignmentPalette));
 assert.equal(mapped.diagnostics.priorityAssignments.anchoredPixels,0);
});

test('manual recoloring never reclassifies principal source families or their cleanup mask',()=>{
 const before={...prioritizedConfig(),textureCleanup:'balanced'},after={...before,palette:['#ff0000','#0000ff','#dddddd','#443322']};
 const data=Uint8ClampedArray.from(Array.from({length:100},(_,i)=>rgba(i%10<5?'#72b865':'#56b7a3')).flat());
 const first=mapPreparedPixels(data,10,10,before),second=mapPreparedPixels(data,10,10,after);
 assert.deepEqual(second.labels,first.labels);
 assert.deepEqual(second.diagnostics.priorityAssignments,first.diagnostics.priorityAssignments);
 assert.ok([...first.labels].includes(0)&&[...first.labels].includes(1));
});

test('transparent pixels retain the separate backing label',()=>{
 const data=Uint8ClampedArray.from([255,0,0,255,0,255,0,0]);
 assert.deepEqual([...quantizePreserved(data,['#ff0000'],1)],[0,1]);
});

test('principal color masks never fill transparency or consume its color share',()=>{
 const c={...prioritizedConfig(),textureCleanup:'balanced'},data=Uint8ClampedArray.from([rgba('#72b865'),[114,184,101,0],rgba('#000000'),rgba('#ffffff')].flat());
 const mapped=mapPreparedPixels(data,2,2,c);
 assert.deepEqual([...mapped.labels],[0,4,2,3]);
 assert.equal(mapped.diagnostics.priorityAssignments.anchoredPixels,1);
 assert.equal(mapped.diagnostics.priorityAssignments.unclassifiedVisiblePixels,2);
});

test('adjacent tile labels exactly partition the same whole-artwork raster',()=>{
 const c={...defaults,cols:2,rows:2,width:40,height:40,gap:0,pixel:10};
 const labels=Uint8Array.from({length:64},(_,i)=>i%17),raster={labels,nx:8,ny:8,tileNx:4,tileNy:4,wallWidth:80,wallHeight:80};
 for(let row=0;row<2;row++)for(let col=0;col<2;col++){
  const tile=tileFromArtworkRaster(raster,c,col,row);
  for(let y=0;y<4;y++)for(let x=0;x<4;x++)assert.equal(tile.labels[y*4+x],labels[(row*4+y)*8+col*4+x]);
 }
});

test('tile gaps consume artwork space without duplicating the neighboring edge',()=>{
 const c={...defaults,cols:2,rows:1,width:40,height:40,gap:10,pixel:10};
 const labels=Uint8Array.from({length:36},(_,i)=>i%9),raster={labels,nx:9,ny:4,tileNx:4,tileNy:4,wallWidth:90,wallHeight:40};
 assert.deepEqual([...tileFromArtworkRaster(raster,c,0,0).labels.slice(0,4)],[0,1,2,3]);
 assert.deepEqual([...tileFromArtworkRaster(raster,c,1,0).labels.slice(0,4)],[5,6,7,8]);
});

test('old project settings retain classic sampling and palette behavior',()=>{
 const data=Uint8ClampedArray.from([rgba('#123456'),rgba('#abcdef')].flat());
 assert.equal(prepareArtworkPixels(data,2,1,defaults),data);
 assert.deepEqual(assignmentPalette({...defaults,sourcePalette:defaults.palette}),defaults.palette);
 validatePreview(defaults);
});

test('crop, processing and frozen assignments invalidate relevant caches',()=>{
 const before={...defaults,colorMethod:'preserve',textureCleanup:'light',assignmentPalette:defaults.palette};
 for(const changes of [{zoom:2},{panX:25},{cols:4},{pixel:1},{textureCleanup:'balanced'}])assert.notEqual(artworkRasterKey({...before,...changes}),artworkRasterKey(before));
 for(const changes of [{colorMethod:'classic'},{textureCleanup:'off'},{assignmentPalette:['#000000',...defaults.palette.slice(1)]}])assert.notEqual(usageConfigKey({...before,...changes}),usageConfigKey(before));
 assert.equal(artworkRasterKey({...before,palette:['#000000',...before.palette.slice(1)]}),artworkRasterKey(before));
 const prioritized=prioritizedConfig();
 assert.notEqual(usageConfigKey({...prioritized,priorityAnchors:[]}),usageConfigKey(prioritized));
 assert.equal(artworkRasterKey({...prioritized,priorityAnchors:[]}),artworkRasterKey(prioritized));
});

test('new mapping keeps a selected backing and requested budget',()=>{
 const c={...defaults,colorMethod:'preserve',colorCount:8,lockedColors:[]};
 const data=Uint8ClampedArray.from(Array.from({length:30},()=>rgba('#00ae42')).flat());
 const result=optimizeArtworkPixels(data,30,1,c);
 assert.equal(result.backing,c.backing);assert.deepEqual(result.backingFilament,c.backingFilament);
 assert.equal(result.colorCount,8);assert.equal(new Set(result.palette).size,result.palette.length);
 assert.ok(Array.isArray(result.priorityAnchors));
 assert.ok(result.priorityAnchors.length>0);
 assert.ok(result.priorityAnchors.every(anchor=>anchor.matchedColor===result.assignmentPalette[anchor.slot]));
});

test('coherent-region matching feeds final identity labels at an actual small print raster',()=>{
 const width=160,height=114,data=new Uint8ClampedArray(width*height*4),green='#72b865',teal='#56b7a3';
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const color=y===55||y===56?'#000000':x>=5&&x<13&&y>=5&&y<13?'#ffffff':x<80?green:teal;
  data.set(rgba(color),(y*width+x)*4);
 }
 const c={...defaults,colorMethod:'preserve',textureCleanup:'balanced',colorCount:4,pixel:1,lockedColors:[]};
 const prepared=prepareArtworkPixels(data,width,height,c),matched=optimizeArtworkPixels(prepared,width,height,c),config={...c,...matched};
 validatePreview(JSON.parse(JSON.stringify(config)));
 const greenAnchor=matched.priorityAnchors.find(a=>a.sourceColor===green),tealAnchor=matched.priorityAnchors.find(a=>a.sourceColor===teal);
 assert.ok(greenAnchor&&tealAnchor);
 assert.equal(greenAnchor.tier,'main');assert.equal(tealAnchor.tier,'main');
 assert.notEqual(greenAnchor.slot,tealAnchor.slot);
 const mapped=mapPreparedPixels(prepared,width,height,config);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  if(y===55||y===56||(x>=5&&x<13&&y>=5&&y<13))continue;
  assert.equal(mapped.labels[y*width+x],x<80?greenAnchor.slot:tealAnchor.slot);
 }
 assert.ok(mapped.diagnostics.priorityAssignments.anchors.every(a=>a.assignedPixels===a.retainedPixels));
});

test('saved priority anchors roundtrip and continue matching against frozen slots',()=>{
 const config={...prioritizedConfig(),palette:['#ff0000','#0000ff','#000000','#ffffff']};
 const restored=JSON.parse(JSON.stringify(config));
 validatePreview(restored);
 const data=Uint8ClampedArray.from(['#72b865','#56b7a3'].flatMap(rgba));
 assert.deepEqual([...mapPreparedPixels(data,2,1,restored).labels],[0,1]);
 assert.deepEqual(restored.priorityAnchors,config.priorityAnchors);
 assert.equal(matchLegacyPalette(config.sourcePalette,config).priorityAnchors,undefined);
});

test('saved priority anchors reject corrupt slots, ranges and mismatched frozen colors',()=>{
 const c=prioritizedConfig(),first=c.priorityAnchors[0];
 for(const change of [{slot:4},{sourceLab:[NaN,0,0]},{lightnessRange:[.8,.2]},{chromaRange:[0,Infinity]},{tolerance:0},{matchedColor:'#ffffff'}]){
  assert.throws(()=>validatePreview({...c,priorityAnchors:[{...first,...change}]}),/main.color|anchor/i);
 }
 assert.throws(()=>validatePreview({...c,assignmentPalette:undefined}),/main.color|anchor/i);
 assert.throws(()=>mapPreparedPixels(Uint8ClampedArray.from(rgba('#72b865')),1,1,{...c,priorityAnchors:[{...first,slot:2}]}),/frozen filament/);
});

test('corrupt assignment palettes and unsupported processing options are rejected on load',()=>{
 assert.throws(()=>validatePreview({...defaults,assignmentPalette:['#000000']}),/assignment colors/);
 assert.throws(()=>validatePreview({...defaults,colorMethod:'mystery'}),/Preserve artwork/);
 assert.throws(()=>validatePreview({...defaults,textureCleanup:'extreme'}),/texture cleanup/);
});
