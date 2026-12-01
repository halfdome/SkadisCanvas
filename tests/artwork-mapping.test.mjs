import test from 'node:test';
import assert from 'node:assert/strict';
import {quantizePreserved,assignmentPalette,prepareArtworkPixels,mapPreparedPixels,optimizeArtworkPixels} from '../lib/artwork-colors.mjs';
import {tileFromArtworkRaster,artworkRasterKey} from '../lib/image.mjs';
import {usageConfigKey} from '../lib/usage-calculation.mjs';
import {defaults,validatePreview} from '../lib/geometry.mjs';
const rgba=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).concat(255);

test('manual filament changes preserve the optimized region assignments',()=>{
 const data=Uint8ClampedArray.from(['#00ae42','#0086d6'].flatMap(rgba));
 const before={...defaults,colorMethod:'preserve',textureCleanup:'off',sourcePalette:['#00af43','#0187d7'],assignmentPalette:['#00ae42','#0086d6'],palette:['#00ae42','#0086d6']};
 const after={...before,palette:['#0086d6','#00ae42']};
 assert.deepEqual([...mapPreparedPixels(data,2,1,before).labels],[0,1]);
 assert.deepEqual([...mapPreparedPixels(data,2,1,after).labels],[0,1]);
 assert.deepEqual(assignmentPalette(after),before.assignmentPalette);
});

test('transparent pixels retain the separate backing label',()=>{
 const data=Uint8ClampedArray.from([255,0,0,255,0,255,0,0]);
 assert.deepEqual([...quantizePreserved(data,['#ff0000'],1)],[0,1]);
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
});

test('new mapping keeps a selected backing and requested budget',()=>{
 const c={...defaults,colorMethod:'preserve',colorCount:8,lockedColors:[]};
 const data=Uint8ClampedArray.from(Array.from({length:30},()=>rgba('#00ae42')).flat());
 const result=optimizeArtworkPixels(data,30,1,c);
 assert.equal(result.backing,c.backing);assert.deepEqual(result.backingFilament,c.backingFilament);
 assert.equal(result.colorCount,8);assert.equal(new Set(result.palette).size,result.palette.length);
});

test('corrupt assignment palettes and unsupported processing options are rejected on load',()=>{
 assert.throws(()=>validatePreview({...defaults,assignmentPalette:['#000000']}),/assignment colors/);
 assert.throws(()=>validatePreview({...defaults,colorMethod:'mystery'}),/Preserve artwork/);
 assert.throws(()=>validatePreview({...defaults,textureCleanup:'extreme'}),/texture cleanup/);
});
