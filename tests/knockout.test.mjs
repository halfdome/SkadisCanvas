import test from 'node:test';
import assert from 'node:assert/strict';
import Module from 'manifold-3d';
import {strFromU8,unzipSync} from 'fflate';
import {defaults,slots,validate,makeProject3mf} from '../lib/geometry.mjs';
import {chooseBoardDesign,KNOCKOUT_BOARD,FLAT_BOARD} from '../lib/board-designs.mjs';
import {knockoutMask,knockoutTileParts} from '../lib/knockout-geometry.mjs';
import {solidFromMesh,identifyParts} from '../lib/watermark.mjs';
import {estimateUsage} from '../lib/filament-usage.mjs';

const api=await Module();api.setup();
const base=chooseBoardDesign({...defaults,cols:1,rows:1,width:80,height:80,printer:'x1c',faceDown:false},KNOCKOUT_BOARD);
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
  assert.equal(chooseBoardDesign({...base,colorLayers:25},KNOCKOUT_BOARD).colorLayers,3);
  assert.throws(()=>validate({...base,faceDown:false}),/face-down/);
  assert.throws(()=>validate({...base,colorLayers:4}),/1–3/);
  assert.throws(()=>validate({...base,layerHeight:.3,thickness:1}),/backing layer/);
  assert.throws(()=>validate({...base,slotHeight:6}),/eight knockout tabs/);
  const flat=chooseBoardDesign(wall,FLAT_BOARD);
  assert.deepEqual(slots(flat),slots({...wall,boardDesign:defaults.boardDesign}));
  assert.ok(slots({...flat,width:80,gap:0},1,0).some(([x])=>x===0));
});

for(const colorLayers of [1,2,3])test(`knockouts with ${colorLayers} artwork layers have eight tabs and a continuous liner across both colors`,()=>{
  const c={...base,colorLayers,artworkGeometry:colorLayers===2?'vector':'pixel',backLabel:true};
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
    assert.equal(rings(solids[0],colorLayers*.2+.1),1+8*2);
    assert.equal(rings(board,colorLayers*.2+.3),1+8);
    // A cut through the color boundary lies under one unbroken backing patch.
    const patch=keep(api.Manifold.cube([4,6,.1]));
    const at=z=>keep(patch.translate([68,67,z]));
    for(const color of solids.slice(1))assert.ok(Math.abs(keep(color.intersect(at(.05))).volume()-1.2)<.001);
    assert.ok(Math.abs(keep(solids[0].intersect(at(colorLayers*.2+.05))).volume()-2.4)<.001);
    assert.equal(keep(board.intersect(at(colorLayers*.2+.25))).volume(),0);
    assert.ok(estimateUsage(api,parts,c).grams>0);
  }finally{owned.reverse().forEach(v=>v.delete());}
});

test('identified X1C projects preserve knockout process settings, geometry and print instructions',()=>{
  const c={...base,provenance:{exportId:'0123456789abcdef'}};
  const {parts,mark}=identifyParts(api,knockoutTileParts(api,c,sample),c);
  const zip=unzipSync(makeProject3mf([{name:'R01-C01',row:0,col:0,parts,mark}],c));
  const read=k=>strFromU8(zip['Metadata/'+k]);
  assert.equal(JSON.parse(read('surface-project.json')).config.boardDesign,KNOCKOUT_BOARD);
  assert.match(read('print-guide.txt'),/eight first-layer tabs/);
  const profile=JSON.parse(read('project_settings.config'));
  assert.equal(profile.top_surface_pattern,'concentric');
  assert.equal(profile.bottom_surface_pattern,'concentric');
  assert.equal(profile.wall_generator,'arachne');
  assert.equal(profile.initial_layer_line_width,'0.5');
  assert.match(profile.different_settings_to_system[0],/top_surface_pattern/);
});
