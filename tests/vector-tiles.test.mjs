import test from 'node:test';
import assert from 'node:assert/strict';
import pc from 'polygon-clipping';
import {traceVectorRegions,ringArea} from '../lib/vector-artwork.mjs';
import {tileVectorRegions} from '../lib/vector-tiles.mjs';
import {defaults,tileParts,extrude,boardShape} from '../lib/geometry.mjs';
const area=ps=>ps.reduce((s,p)=>s+Math.abs(ringArea(p[0]))-p.slice(1).reduce((n,r)=>n+Math.abs(ringArea(r)),0),0);
const volume=m=>m.triangles.reduce((s,[i,j,k])=>{const a=m.vertices[i],b=m.vertices[j],c=m.vertices[k];return s+(a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6;},0);
test('vector tiles clip one wall partition across a seam and retain full coverage',()=>{
 const nx=100,ny=50,c={width:40,height:40,gap:0},labels=Uint8Array.from({length:nx*ny},(_,i)=>Math.floor(i/nx)<20+8*Math.sin(i%nx/12)?0:1),r=traceVectorRegions(labels,nx,ny,2,{pixelSizeMm:.8}),raster={nx,ny,wallWidth:80,wallHeight:40};
 const a=tileVectorRegions(r,raster,c,0,0),b=tileVectorRegions(r,raster,c,1,0);
 for(const set of [a,b]){assert.ok(Math.abs(set.reduce((s,g)=>s+area(g.polygons),0)-1600)<1e-6);assert.ok(Math.abs(area(pc.union(...set.map(g=>g.polygons)))-1600)<1e-6);}
 const edges=(set,x)=>set.map(g=>[g.slot,[...new Set(g.polygons.flat(1).flatMap(ring=>ring.filter(p=>p[0]===x).map(p=>p[1].toFixed(7))))].sort()]);assert.deepEqual(edges(a,40),edges(b,0));
});
test('vector geometry supplies the colored extrusion with no extra backing volume',()=>{
 const c={...defaults,artworkGeometry:'vector',printer:'custom',cols:1,rows:1,width:80,height:80,pixel:1,palette:['#000000','#ffffff'],colorLayers:3,faceDown:false,backLabel:false},nx=80,ny=80;
 const labels=Uint8Array.from({length:nx*ny},(_,i)=>(i%nx-40)**2+(Math.floor(i/nx)-40)**2<25**2?0:1),r=traceVectorRegions(labels,nx,ny,3),regions=tileVectorRegions(r,{nx,ny,wallWidth:80,wallHeight:80},c,0,0);
 const parts=tileParts(c,labels,nx,ny,0,0,extrude,regions),whole=extrude(boardShape(c),0,c.thickness,c);
 assert.ok(Math.abs(parts.reduce((s,p)=>s+volume(p),0)-volume(whole))<.01);
 assert.throws(()=>tileParts(c,labels,nx,ny),/complete wall/);
});
