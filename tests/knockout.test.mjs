import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import {strFromU8,unzipSync} from 'fflate';
import {defaults,slots,validate,makeProject3mf} from '../lib/geometry.mjs';
import {readFileSync} from 'node:fs';
import {referenceSolid,spacerSolid,spacerTileParts,spacerBackingMesh} from '../lib/spacer-geometry.mjs';
import {usageConfigKey} from '../lib/usage-calculation.mjs';
import {chooseMountHoles,isKnockout,knockoutGuide,chooseBoardDesign,chooseKnockout,restoreBoardOptions,FLAT_BOARD,SPACER_BOARD,PICTURE_BOARD} from '../lib/board-designs.mjs';
import {knockoutMask,knockoutTileParts} from '../lib/knockout-geometry.mjs';
import {solidFromMesh,identifyParts} from '../lib/watermark.mjs';
import {estimateUsage} from '../lib/filament-usage.mjs';

const api=await Module();api.setup();
const base=chooseKnockout({...defaults,cols:1,rows:1,width:80,height:80,printer:'x1c',faceDown:false},true);
const sample={labels:[0,1,1,1,1,1,1,1],nx:8,ny:1};
const region=(slot,a,b)=>({slot,polygons:[[[[a,0],[b,0],[b,80],[a,80],[a,0]]]]});
test('inset knockout lattice never leaves partial covers at seams and switches back cleanly',()=>{
  assert.equal(base.faceDown,true);
  assert.equal(slots(base).length,8);
  assert.equal(knockoutMask(base).length,8);
  const wall={...base,width:93,height:91,cols:3,rows:2,gap:1};
  for(let col=0;col<3;col++)for(let row=0;row<2;row++){
    for(const [x,y] of slots(wall,col,row))assert.ok(x>=3.3&&x<=89.7&&y>=8.3&&y<=82.7);
  }
  assert.equal(base.knockoutLayers,2);
  assert.equal(chooseKnockout({...base,colorLayers:25},true).colorLayers,25);
  assert.throws(()=>validate({...base,faceDown:false}),/face-down/);
  for(const knockoutLayers of [0,1.5,4,'2'])assert.throws(()=>validate({...base,knockoutLayers}),/1–3/);
  assert.notEqual(usageConfigKey(base),usageConfigKey({...base,knockoutLayers:3}));
  assert.throws(()=>validate({...base,layerHeight:.3,thickness:1,knockoutLayers:3}),/backing layer/);
  assert.throws(()=>validate({...base,slotHeight:6}),/eight knockout tabs/);
  const flat=chooseKnockout(wall,false);
  assert.deepEqual(slots(flat),slots({...wall,knockout:false}));
  assert.ok(slots({...flat,width:80,gap:0},1,0).some(([x])=>x===0));
});

for(const colorLayers of [1,3,5,25])for(const knockoutLayers of [1,2,3])test(`knockouts with ${knockoutLayers} pattern and ${colorLayers} board artwork layers have eight tabs and a continuous liner across both colors`,()=>{
  const c={...base,colorLayers,knockoutLayers,artworkGeometry:knockoutLayers===2?'vector':'pixel',backLabel:colorLayers<25};
  const s={...sample,vectorRegions:[region(0,0,10),region(1,10,80)]};
  const parts=knockoutTileParts(api,c,s),blank=knockoutTileParts(api,c,s,true)[0];
  const owned=[],keep=v=>(owned.push(v),v);
  try{
    const solids=parts.map(p=>keep(solidFromMesh(api,p)));
    const board=keep(api.Manifold.union(solids)),plain=keep(solidFromMesh(api,blank));
    assert.equal(board.status(),'NoError');
    assert.equal(board.genus(),8*8);
    assert.ok(Math.abs(keep(plain.subtract(board)).volume())<.0001);
    assert.ok(Math.abs(solids.reduce((sum,v)=>sum+v.volume(),0)-plain.volume())<.01);
    // After the first layer, each cover is isolated from the frame.
    const rings=(v,z)=>keep(v.slice(z)).toPolygons().length;
    assert.equal(rings(board,.1),1+8*8);
    assert.equal(rings(solids[0],knockoutLayers*.2+.1),colorLayers<=knockoutLayers?1+8*2:8);
    assert.equal(rings(board,knockoutLayers*.2+.3),1+8);
    // A cut through the color boundary lies under one unbroken backing patch.
    const patch=keep(api.Manifold.cube([4,6,.1]));
    const at=z=>keep(patch.translate([68,67,z]));
    assert.ok(Math.abs(keep(solids[0].intersect(at(knockoutLayers*.2+.05))).volume()-2.4)<.001);
    assert.equal(keep(board.intersect(at(knockoutLayers*.2+.25))).volume(),0);
    for(let i=0;i<knockoutLayers;i++)for(const color of solids.slice(1))
      assert.ok(Math.abs(keep(color.intersect(at(i*.2+.05))).volume()-1.2)<.001);
    const bodyPatch=z=>keep(patch.translate([36,36,z]));
    assert.ok(Math.abs(keep(solids[0].intersect(bodyPatch(colorLayers*.2-.15))).volume())<.001);
    if(colorLayers<25)assert.ok(Math.abs(keep(solids[0].intersect(bodyPatch(colorLayers*.2+.05))).volume()-2.4)<.001);
    if(colorLayers===3)assert.ok(estimateUsage(api,parts,c).grams>0);
  }finally{owned.reverse().forEach(v=>v.delete());}
});

test('identified X1C projects preserve knockout process settings, geometry and print instructions',()=>{
  const c={...base,provenance:{exportId:'0123456789abcdef'}};
  const {parts,mark}=identifyParts(api,knockoutTileParts(api,c,sample),c);
  const zip=unzipSync(makeProject3mf([{name:'R01-C01',row:0,col:0,parts,mark}],c));
  const read=k=>strFromU8(zip['Metadata/'+k]);
  const {config}=JSON.parse(read('surface-project.json'));
  assert.equal(config.boardDesign,FLAT_BOARD);
  assert.equal(config.knockout,true);
  assert.equal(config.knockoutLayers,2);
  assert.match(read('print-guide.txt'),/on layer 3/);
  assert.match(read('print-guide.txt'),/eight first-layer tabs/);
  const profile=JSON.parse(read('project_settings.config'));
  assert.equal(profile.top_surface_pattern,'concentric');
  assert.equal(profile.bottom_surface_pattern,'concentric');
  assert.equal(profile.wall_generator,'arachne');
  assert.equal(profile.initial_layer_line_width,'0.5');
  assert.match(profile.different_settings_to_system[0],/top_surface_pattern/);
});

test('covers survive style switches and legacy settings without adding picture holes',()=>{
  const legacy={...base,boardDesign:'knockout-board'};
  delete legacy.knockout;
  assert.deepEqual(restoreBoardOptions(legacy),base);
  delete legacy.knockoutLayers;
  assert.equal(restoreBoardOptions(legacy).knockoutLayers,3);
  assert.equal(restoreBoardOptions({...legacy,boardDesign:FLAT_BOARD,knockout:true,colorLayers:1}).knockoutLayers,1);
  assert.equal(restoreBoardOptions({}).knockoutLayers,2);
  assert.equal(restoreBoardOptions({}).knockout,false);
  assert.notEqual(usageConfigKey(base),usageConfigKey(chooseKnockout(base,false)));
  const picture=chooseBoardDesign(base,PICTURE_BOARD);
  assert.equal(isKnockout(picture),false);
  assert.deepEqual(slots(picture),[]);
  const mounted=chooseMountHoles({...picture,colorLayers:9,faceDown:false},true);
  assert.equal(isKnockout(mounted),true);
  assert.equal(mounted.colorLayers,9);
  assert.equal(mounted.faceDown,true);
  assert.equal(isKnockout(chooseMountHoles(mounted,false)),false);
  const spacer=chooseBoardDesign(picture,SPACER_BOARD);
  assert.equal(isKnockout(spacer),true);
  assert.equal(isKnockout(chooseBoardDesign(spacer,FLAT_BOARD)),true);
  assert.equal(chooseKnockout(spacer,false).boardDesign,SPACER_BOARD);
});

const bytes=readFileSync(new URL('../public/designs/spacer-reference.bin',import.meta.url));
const reference=referenceSolid(api,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
for(const [name,config,count,open,tabs] of [
  ['plain picture', {boardDesign:PICTURE_BOARD,mountHoles:true},4,0,8],
  ['small picture mount',{boardDesign:PICTURE_BOARD,mountHoles:true,mountHoleDiameter:2},4,0,4],
  ['spacer pegboard',{boardDesign:SPACER_BOARD,slotWidth:2,slotHeight:6},4,4,8],
  ['spacer picture',{boardDesign:PICTURE_BOARD,mountHoles:true,mountSpacers:true},4,0,8]
])for(const colorLayers of [1,3])test(name+' with '+colorLayers+' board layers: covers respect the opening profile in blank and colored exports',()=>{
  const c={...base,spacerHeight:10,spacerDiameter:15,...config,colorLayers};
  const owned=[],keep=v=>(owned.push(v),v);
  try{
    validate(c);
    assert.equal(knockoutMask(c).length,tabs);
    const spaced=c.mountSpacers||c.boardDesign===SPACER_BOARD;
    const solid=spaced?keep(spacerSolid(api,reference,c)):null;
    const blank=solid?spacerBackingMesh(api,solid,c,0,0):knockoutTileParts(api,c,sample,true)[0];
    const parts=solid?spacerTileParts(api,solid,c,sample.labels,sample.nx,sample.ny):knockoutTileParts(api,c,sample);
    const mesh=keep(solidFromMesh(api,blank));
    const pieces=parts.map(p=>keep(solidFromMesh(api,p)));
    const merged=keep(api.Manifold.union(pieces));
    assert.ok(Math.abs(mesh.volume()-merged.volume())<.02);
    const rings=(v,z)=>keep(v.slice(z)).toPolygons().length;
    for(const v of [mesh,merged]){
      assert.equal(v.status(),'NoError');
      assert.equal(rings(v,.1),1+open+count*tabs);
      assert.equal(rings(v,.3),1+open+count*2);
      assert.equal(rings(v,.7),1+open+count);
      if(spaced)assert.equal(rings(v,8),8);
    }
    assert.equal(rings(pieces[0],.5),colorLayers===1?1+open+count*2:count);
    if(c.boardDesign===PICTURE_BOARD){
      assert.deepEqual(slots(c),[]);
      assert.match(knockoutGuide(c),spaced?/from the back/:/from the front/);
    }
  }finally{owned.reverse().forEach(v=>v.delete());}
});
