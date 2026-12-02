import test from 'node:test';
import assert from 'node:assert/strict';
import {simplifyArtwork,regularizeLabels,cleanupLabels} from '../lib/print-simplification.mjs';

const rgba=(w,h,fn)=>Uint8ClampedArray.from(Array.from({length:w*h},(_,i)=>fn(i%w,Math.floor(i/w))).flat());
const pixel=(data,w,x,y)=>[...data.slice((y*w+x)*4,(y*w+x)*4+4)];
const variance=values=>{const mean=values.reduce((s,v)=>s+v,0)/values.length;return values.reduce((s,v)=>s+(v-mean)**2,0)/values.length;};

test('off is an exact copy and never changes the original pixel buffer',()=>{
  const data=rgba(3,3,(x,y)=>[x*70,y*70,40,(x+y)%2?0:255]),before=data.slice();
  const result=simplifyArtwork(data,3,3,{strength:'off'});
  assert.deepEqual(result,data);assert.notEqual(result,data);assert.deepEqual(data,before);
});

test('low-contrast paint grain is reduced while constant colors stay exact',()=>{
  const data=rgba(31,31,(x,y)=>{const v=128+((x+y)%2?6:-6);return [v,v,v,255];});
  const result=simplifyArtwork(data,31,31,{strength:'moderate'});
  const gray=d=>Array.from({length:29*29},(_,i)=>d[((Math.floor(i/29)+1)*31+i%29+1)*4]);
  assert.ok(variance(gray(result))<variance(gray(data))*.35);
  const flat=rgba(8,8,()=>[24,151,86,255]);
  assert.deepEqual(simplifyArtwork(flat,8,8,{strength:'moderate'}),flat);
});

test('dark thin strokes, bright eye highlights and a strong green/blue boundary survive',()=>{
  const data=rgba(15,15,(x,y)=>x===7?[0,0,0,255]:x===3&&y===3?[255,255,255,255]:x<7?[0,174,66,255]:[0,134,214,255]);
  const result=simplifyArtwork(data,15,15,{strength:'moderate'});
  assert.deepEqual(result,data);
});

test('transparent RGB does not contaminate visible colors and protected pixels stay exact',()=>{
  const data=rgba(9,9,(x,y)=>x===0?[255,0,255,0]:[128+(x+y)%3*3,128,128,255]);
  const mask=new Uint8Array(81);mask[4*9+4]=1;
  const result=simplifyArtwork(data,9,9,{strength:'moderate',protectedMask:mask});
  assert.deepEqual(pixel(result,9,4,4),pixel(data,9,4,4));
  for(let y=0;y<9;y++){assert.deepEqual(pixel(result,9,0,y),[255,0,255,0]);assert.equal(result[(y*9+1)*4+2],128);}
  assert.deepEqual(Array.from(result).filter((_,i)=>i%4===3),Array.from(data).filter((_,i)=>i%4===3));
});

test('cleanup merges a compact faint island, without changing input or using output display colors',()=>{
  const labels=new Uint8Array(49);labels[24]=1;
  const result=cleanupLabels(labels,7,7,['#808080','#7c7c7c'],{pixelSizeMm:.4,minFeatureMm:1.2});
  assert.equal(labels[24],1);assert.equal(result.labels[24],0);
  assert.equal(result.diagnostics.changedPixels,1);assert.equal(result.diagnostics.mergedComponents,1);
});

test('cleanup preserves high-contrast pupils, colored accents, and narrow line marks',()=>{
  for(const colors of [['#f7e6de','#000000'],['#00ae42','#c12e1f']]){
    const labels=new Uint8Array(81);labels[40]=1;
    assert.deepEqual(cleanupLabels(labels,9,9,colors,{pixelSizeMm:.4,minFeatureMm:2}).labels,labels);
  }
  const labels=new Uint8Array(81);for(let y=2;y<=6;y++)labels[y*9+4]=1;
  assert.deepEqual(cleanupLabels(labels,9,9,['#808080','#7c7c7c'],{pixelSizeMm:.4,minFeatureMm:2}).labels,labels);
});

test('cleanup respects physical scale, protected regions, image edges, and background holes',()=>{
  const labels=new Uint8Array(49);labels[24]=1;
  assert.deepEqual(cleanupLabels(labels,7,7,['#808080','#7c7c7c'],{pixelSizeMm:2,minFeatureMm:1.2}).labels,labels);
  const mask=new Uint8Array(49);mask[24]=1;
  assert.deepEqual(cleanupLabels(labels,7,7,['#808080','#7c7c7c'],{pixelSizeMm:.4,minFeatureMm:1.2,protectedMask:mask}).labels,labels);
  const edge=new Uint8Array(49);edge[0]=1;
  assert.deepEqual(cleanupLabels(edge,7,7,['#808080','#7c7c7c'],{pixelSizeMm:.4,minFeatureMm:1.2}).labels,edge);
  const hole=new Uint8Array(49);hole[24]=2;hole[25]=1;
  assert.deepEqual(cleanupLabels(hole,7,7,['#808080','#7c7c7c'],{pixelSizeMm:.4,minFeatureMm:1.2}).labels,hole);
});

test('cleanup does not bridge an ambiguous junction between two surrounding regions',()=>{
  const labels=new Uint8Array(25);
  for(let y=0;y<5;y++)for(let x=3;x<5;x++)labels[y*5+x]=2;
  labels[12]=1;labels[7]=2;
  assert.deepEqual(cleanupLabels(labels,5,5,['#808080','#7c7c7c','#848484'],{pixelSizeMm:.4,minFeatureMm:1.2}).labels,labels);
});

test('guided cleanup removes threshold speckle despite distant filament colors',()=>{
  const labels=new Uint8Array(49);labels[24]=1;
  const guide=rgba(7,7,(x,y)=>x===3&&y===3?[42,151,62,255]:[40,148,62,255]);
  const colors=['#00ae42','#becf00'];
  assert.equal(cleanupLabels(labels,7,7,colors,{pixelSizeMm:.4}).labels[24],1);
  assert.equal(cleanupLabels(labels,7,7,colors,{pixelSizeMm:.4,guideData:guide}).labels[24],0);
});

test('guided cleanup preserves a real source edge even if output swatches are close',()=>{
  const labels=new Uint8Array(49);labels[24]=1;
  const guide=rgba(7,7,(x,y)=>x===3&&y===3?[0,0,0,255]:[255,255,255,255]);
  assert.equal(cleanupLabels(labels,7,7,['#808080','#7c7c7c'],{pixelSizeMm:.4,guideData:guide}).labels[24],1);
});

test('spatial regularization reduces weak-edge threshold noise without inventing colors',()=>{
  const labels=new Uint8Array(81);labels[40]=1;
  const guide=rgba(9,9,()=>[128,128,128,255]);
  const result=regularizeLabels(labels,9,9,['#7f7f7f','#818181'],{guideData:guide,strength:'balanced'});
  assert.equal(result.labels[40],0);assert.equal(result.diagnostics.changedPixels,1);
  assert.equal(labels[40],1);assert.ok(result.diagnostics.energyReduction>0);
  assert.deepEqual(result,regularizeLabels(labels,9,9,['#7f7f7f','#818181'],{guideData:guide,strength:'balanced'}));
});

test('spatial regularization retains strong tiny details, background and protected labels',()=>{
  const labels=new Uint8Array(81);labels[40]=1;labels[0]=2;
  const guide=rgba(9,9,(x,y)=>x===0&&y===0?[0,0,0,0]:x===4&&y===4?[0,0,0,255]:[255,255,255,255]);
  assert.deepEqual(regularizeLabels(labels,9,9,['#ffffff','#000000'],{guideData:guide,strength:'balanced'}).labels,labels);
  const weakGuide=rgba(9,9,()=>[128,128,128,255]);
  assert.deepEqual(regularizeLabels(labels,9,9,['#7f7f7f','#818181'],{guideData:weakGuide,protectedLabels:[1]}).labels,labels);
  const mask=new Uint8Array(81);mask[40]=1;
  assert.deepEqual(regularizeLabels(labels,9,9,['#7f7f7f','#818181'],{guideData:weakGuide,protectedMask:mask}).labels,labels);
});

test('shade cleanup can use its own family but cannot cross a frozen family constraint',()=>{
  const palette=['#808080','#818181','#828282'],labels=new Uint8Array(49);labels[24]=1;
  const guideData=rgba(7,7,()=>[128,128,128,255]),groups=new Uint8Array(49);groups[24]=1;
  const options={guideData,strength:'balanced',pixelSizeMm:.4,labelConstraints:{groups,allowed:Uint32Array.of(7,6)}};
  assert.equal(regularizeLabels(labels,7,7,palette,{guideData,strength:'balanced'}).labels[24],0);
  assert.equal(cleanupLabels(labels,7,7,palette,{guideData,pixelSizeMm:.4}).labels[24],0);
  assert.equal(regularizeLabels(labels,7,7,palette,options).labels[24],1);
  assert.equal(cleanupLabels(labels,7,7,palette,options).labels[24],1);
  const sameFamily=new Uint8Array(49).fill(2);sameFamily[24]=1;
  assert.equal(regularizeLabels(sameFamily,7,7,palette,options).labels[24],2);
  assert.equal(cleanupLabels(sameFamily,7,7,palette,options).labels[24],2);
});

test('family constraints retain the highest palette bit and reject corrupt group maps',()=>{
  const palette=Array(32).fill('#808080');palette[31]='#818181';
  const labels=new Uint8Array(49);labels[24]=31;
  const groups=new Uint8Array(49);groups[24]=1;
  const guideData=rgba(7,7,()=>[128,128,128,255]),labelConstraints={groups,allowed:Uint32Array.of(0xffffffff,2**31)};
  assert.equal(regularizeLabels(labels,7,7,palette,{guideData,labelConstraints}).labels[24],31);
  assert.equal(cleanupLabels(labels,7,7,palette,{guideData,labelConstraints,pixelSizeMm:.4}).labels[24],31);
  assert.throws(()=>regularizeLabels(labels,7,7,palette,{guideData,labelConstraints:{groups:new Uint8Array(1),allowed:[1]}}),/constraints/);
  assert.throws(()=>cleanupLabels(new Uint8Array(49),7,7,['#808080'],{labelConstraints:{groups:new Uint8Array(49).fill(1),allowed:[1]}}),/groups/);
  assert.throws(()=>cleanupLabels(new Uint8Array(49),7,7,['#808080'],{labelConstraints:{groups:new Uint8Array(49),allowed:[2]}}),/invalid palette/);
});

test('additional regularization passes cannot move a boundary beyond one original sample cell',()=>{
  const labels=Uint8Array.from({length:63},(_,i)=>i%9<4?0:1),guide=rgba(9,7,()=>[128,128,128,255]);
  const result=regularizeLabels(labels,9,7,['#808080','#828282'],{guideData:guide,strength:'balanced',pixelSizeMm:.6});
  for(let y=0;y<7;y++)for(let x=5;x<9;x++)assert.equal(result.labels[y*9+x],1);
  assert.equal(result.diagnostics.maxBoundaryShiftMm,.6);
});

test('simplification is deterministic and rejects inconsistent buffers and settings',()=>{
  const data=rgba(9,9,(x,y)=>[100+x*2,110+y*2,120,255]);
  assert.deepEqual(simplifyArtwork(data,9,9),simplifyArtwork(data,9,9));
  assert.throws(()=>simplifyArtwork(data,8,9),/dimensions/);
  assert.throws(()=>simplifyArtwork(data,9,9,{strength:'strong'}),/simplification/);
  assert.throws(()=>simplifyArtwork(data,9,9,{protectedMask:new Uint8Array(1)}),/mask/);
  assert.throws(()=>cleanupLabels(new Uint8Array(9),3,3,['#000000'],{pixelSizeMm:0}),/dimensions/);
});
