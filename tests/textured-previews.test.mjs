import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../lib/geometry.mjs';
import {mappedArtwork,paintMappedArtwork,sampleTile} from '../lib/image.mjs';
import {vectorSampleScale} from '../lib/vector-artwork.mjs';
import {detailHint} from '../lib/artwork-guidance.mjs';

const config={...defaults,cols:1,rows:1,width:200,height:200,pixel:.4,artworkGeometry:'vector',
 colorMethod:'preserve',textureCleanup:'off',colorCount:2,sourcePalette:['#000000','#ffffff'],palette:['#142637','#edf2fa']};

// Simulate fine paint grain resolving into two areas at a wider spacing.
// Run the real color mapper, contour tracer, preview and tile sampling paths.
function painting(t){
 const reads=[],original=globalThis.document;
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original;});
 globalThis.document={createElement:()=>({getContext:()=>({
  clearRect(){},drawImage(){},putImageData(){},
  createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
  getImageData(x,y,w,h){
   reads.push(w);
   const data=new Uint8ClampedArray(w*h*4);
   for(let i=0;i<w*h;i++){
    const light=w>=500?(i%w+Math.floor(i/w))%2:i%w>=w/2;
    data[i*4]=data[i*4+1]=data[i*4+2]=light?255:0;data[i*4+3]=255;
   }
   return {data};
  }
 })})};
 return {image:{width:400,height:400},reads};
}

test('the contour budget includes shared edges once and the entire perimeter',()=>{
 const nx=500,ny=350;
 const labels=Uint8Array.from({length:nx*ny},(_,i)=>(i+Math.floor(i/nx))%2);
 // A full checkerboard has 350850 edges. Each isolated flipped cell removes four.
 for(let x=1;x<=423;x+=2)labels[nx+x]^=1;
 assert.ok(vectorSampleScale(labels,nx,ny)>1);
 labels[0]^=1;
 assert.equal(vectorSampleScale(labels,nx,ny),1);
});

test('dense artwork shares a bounded grid across both previews and export and recovers finer detail',t=>{
 const {image,reads}=painting(t),c=config;
 const raster=mappedArtwork(image,c);
 assert.ok(raster.textureAdjusted&&raster.step>c.pixel);
 assert.equal(vectorSampleScale(raster.labels,raster.nx,raster.ny),1);
 assert.ok(detailHint(c,raster.step).includes(raster.step.toFixed(2)+' mm'));
 const fills=[],ctx={save(){},restore(){},clearRect(){},beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){fills.push(this.fillStyle);}};
 for(const source of [true,false]){
  fills.length=0;
  assert.equal(paintMappedArtwork(ctx,image,c,200,200,source),'');
  assert.deepEqual(fills,source?c.sourcePalette:c.palette);
 }
 const tile=sampleTile(image,c,0,0);
 assert.equal(tile.nx,raster.nx);
 assert.deepEqual(tile.vectorRegions.map(r=>r.slot),[0,1]);
 assert.deepEqual(reads,[500,raster.nx]);
 const simpler=mappedArtwork(image,{...c,palette:['#000000'],sourcePalette:['#000000'],colorCount:1});
 assert.equal(simpler.textureAdjusted,false);
 assert.equal(simpler.nx,500);
 assert.deepEqual(reads,[500,raster.nx]);
});

test('a trace failure retains mapped colors for the tile while blocking vector export',t=>{
 const {image}=painting(t),c={...config,pixel:2,cols:2};
 const raster=mappedArtwork(image,c);
 raster.vectorError=Error('Unable to trace a contour.');
 const draws=[],ctx={drawImage(canvas,...args){draws.push(args);}};
 const warning=paintMappedArtwork(ctx,image,c,400,400,true,{x:200,y:0,width:200,height:200});
 assert.match(warning,/mapped colors only.*Unable to trace/);
 assert.deepEqual(draws,[[100,0,100,100,0,0,400,400]]);
 assert.throws(()=>sampleTile(image,c,1,0),/Unable to trace/);
});

test('Pixel Art keeps its requested square size regardless of color boundaries',t=>{
 const {image}=painting(t);
 const raster=mappedArtwork(image,{...config,artworkGeometry:'pixel',cols:2,pixel:.5});
 assert.equal(raster.nx,800);
 assert.equal(raster.textureAdjusted,false);
 assert.ok(vectorSampleScale(raster.labels,raster.nx,raster.ny)>1);
});
