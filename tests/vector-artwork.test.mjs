import test from 'node:test';
import assert from 'node:assert/strict';
import {consolidateVectorLabels,traceVectorRegions,ringArea,vectorSampling,reinforceInk,flatArtwork,indexedArtwork} from '../lib/vector-artwork.mjs';
import {mapPreparedPixels,prepareArtworkPixels} from '../lib/artwork-colors.mjs';
test('flat artwork recovers adjacent fills without spending spools on blended edges',()=>{
 const w=100,h=60,data=new Uint8ClampedArray(w*h*4);
 const a=[40,80,120,255],b=[240,160,40,255],red=[255,0,0,255];
 for(let i=0;i<w*h;i++){
   const x=i%w,y=Math.floor(i/w),edge=50+Math.round(Math.sin(y/6)*8);
   data.set(x===10&&y>20&&y<30?red:x<edge?a:x===edge?[90,100,100,255]:b,4*i);
 }
 data.set([10,20,30,0],0);
 const result=flatArtwork(data,w,h);
 assert.equal(result.count,3);
 assert.deepEqual([...result.data.slice(0,4)],[10,20,30,0]);
 assert.deepEqual([...result.data.slice(200,204)],a);
 assert.deepEqual([...result.data.slice(4*(25*w+10),4*(25*w+11))],red);
 assert.equal(data[200],90);
 for(let i=0;i<w*h;i++)data[i*4]=i%251;
 assert.equal(flatArtwork(data,w,h),null);
});
test('balanced vector sampling retains a faint curved ink stroke without promoting paint grain',()=>{
 const w=40,h=24,green=[108,182,104,255],data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)data.set(green,i*4);
 const line=[];
 for(let x=6;x<=33;x++){
   const i=w*Math.round(16-(x-20)**2/36)+x;
   line.push(i);data.set([70,110+x%4*7,78,255],4*i);
 }
 data.set([70,110,78,255],4*(w*3+4));
 const original=data.slice(),enhanced=reinforceInk(data,w,h);
 assert.deepEqual(data,original);
 assert.equal(enhanced[4*(w*3+4)],70);
 const c={textureCleanup:'balanced',colorMethod:'preserve',pixel:.5,palette:['#6cb668','#15243b']};
 const prepared=prepareArtworkPixels(enhanced,w,h,c);
 const mapped=mapPreparedPixels(prepared,w,h,c);
 const labels=consolidateVectorLabels(mapped.labels,w,h,c.palette,{pixelSizeMm:c.pixel,guideData:enhanced});
 assert.ok(line.every(i=>labels[i]===1));
 const regions=traceVectorRegions(labels,w,h,3);
 assert.equal(regions.find(r=>r.slot===1).polygons.length,1);
});
test('flat lines, sharp color boundaries and transparent samples retain their colors',()=>{
 const w=20,h=20,data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)data.set(i%w<5?[105,105,105,255]:i%w===10?[90,90,90,255]:i%w===14?[0,0,0,0]:[235,210,160,255],4*i);
 assert.deepEqual(reinforceInk(data,w,h),data);
});
const area=regions=>regions.reduce((s,r)=>s+r.polygons.reduce((n,p)=>n+p.reduce((m,r)=>m+ringArea(r),0),0),0);
const labels=(w,h,f)=>Uint8Array.from({length:w*h},(_,i)=>f(i%w,Math.floor(i/w)));
test('a flat color boundary votes for paint on either side, without introducing a third color',()=>{
 const a=[0,0,0,255],b=[255,255,255,255],c=[100,120,140,255];
 const rgba=Uint8ClampedArray.from([
   a,b,b, a,a,a,
   a,b,b, b,c,b,
   a,a,a, c,c,b
 ].flat());
 assert.deepEqual([...indexedArtwork(rgba,2,1,3)],[...a,...c]);
 const textured=Uint8ClampedArray.from(Array.from({length:33},(_,i)=>[i,10,20,255]).flat());
 assert.equal(indexedArtwork(textured,33,1),null);
});
test('a convex arc stays smooth at both fine and draft spacing, including the closed contour seam',()=>{
 const w=280,r=117,c=w/2;
 const mask=labels(w,w,(x,y)=>Math.hypot(x+.5-c,y+.5-c)<r?1:0);
 for(const pixelSizeMm of [.4,.8,2]){
   const circle=traceVectorRegions(mask,w,w,2,{pixelSizeMm})[1].polygons[0][0].slice(0,-1);
   let totalTurn=0;
   for(let i=0;i<circle.length;i++){
     const [a,b]=circle[(i+circle.length-1)%circle.length],[x,y]=circle[i],[u,v]=circle[(i+1)%circle.length];
     assert.ok(Math.abs(Math.hypot(x-c,y-c)-r)<.75);
     totalTurn+=Math.abs(Math.atan2((x-a)*(v-y)-(y-b)*(u-x),(x-a)*(u-x)+(y-b)*(v-y)));
   }
   assert.ok(totalTurn<2*Math.PI+.1,`excess direction reversals at ${pixelSizeMm} mm`);
 }
});
test('one filled color covers the entire canvas exactly',()=>{
 const r=traceVectorRegions(new Uint8Array(12),4,3,2);assert.equal(r.length,1);assert.equal(area(r),12);assert.deepEqual(r[0].polygons[0][0],[[0,0],[4,0],[4,3],[0,3],[0,0]]);
});
test('diagonal has one continuous non-grid interface and no missing area',()=>{
 const r=traceVectorRegions(labels(40,40,(x,y)=>x<y?0:1),40,40,2);assert.ok(Math.abs(area(r)-1600)<1e-7);assert.ok(r[0].polygons[0][0].some((p,i,a)=>i&&p[0]!==a[i-1][0]&&p[1]!==a[i-1][1]));assert.ok(r[0].polygons[0][0].length<35);
});
test('circle contours have non-integer coordinates and exact complementary fills',()=>{
 const r=traceVectorRegions(labels(100,100,(x,y)=>(x+.5-50)**2+(y+.5-50)**2<38**2?1:0),100,100,2,{pixelSizeMm:.6});assert.ok(Math.abs(area(r)-10000)<1e-6);assert.equal(r[0].polygons[0].length,2);assert.equal(r[1].polygons.length,1);assert.ok(r[1].polygons[0][0].some(p=>p.some(v=>!Number.isInteger(v))));
 const a=r[0].polygons[0][1],b=r[1].polygons[0][0];assert.ok(Math.abs(ringArea(a)+ringArea(b))<1e-7);
});
test('nested holes and diagonal contacts preserve every label and total area',()=>{
 const w=36,h=36,a=labels(w,h,(x,y)=>x>2&&x<33&&y>2&&y<33?(x>8&&x<27&&y>8&&y<27?(x>13&&x<22&&y>13&&y<22?2:0):1):0);const r=traceVectorRegions(a,w,h,3);assert.equal(r.length,3);assert.ok(Math.abs(area(r)-w*h)<1e-6);
 const q=traceVectorRegions(Uint8Array.from([0,1,1,0]),2,2,2);assert.equal(q[0].polygons.length,2);assert.equal(q[1].polygons.length,2);assert.equal(area(q),4);
});
test('small fill artifacts merge while a high contrast line and transparent background remain',()=>{
 const w=30,h=30,palette=['#49a95e','#68b46b','#141414','#56c6f0'],a=labels(w,h,(x,y)=>x===0?4:x===15?2:x>20?3:0);a[10*w+6]=1;a[9*w+7]=1;
 const b=consolidateVectorLabels(a,w,h,palette,{pixelSizeMm:.5,cleanup:'balanced'});assert.equal(b[10*w+6],0);assert.equal(b[9*w+7],0);for(let y=0;y<h;y++){assert.equal(b[y*w+15],2);assert.equal(b[y*w],4);assert.equal(b[y*w+25],3);}assert.equal(a[10*w+6],1);
});
test('random multi-color junctions maintain total area and deterministic geometry',()=>{
 let s=1234567;const rand=()=>{s=(1664525*s+1013904223)>>>0;return s;};for(let n=0;n<25;n++){const w=18,h=20,a=labels(w,h,()=>rand()%5);const r=traceVectorRegions(a,w,h,5);assert.ok(Math.abs(area(r)-w*h)<1e-6);assert.deepEqual(r,traceVectorRegions(a,w,h,5));}
});
test('vector sample resolution follows user detail and bounded wall memory',()=>{
 const wall=vectorSampling({pixel:.4,width:200,height:200},400,400);
 assert.deepEqual(wall,{nx:1000,ny:1000,step:.4});
 const small=vectorSampling({pixel:.4,width:120,height:120},120,120);assert.equal(small.step,.4);assert.equal(small.nx,300);
 const large=vectorSampling({pixel:.4,width:200,height:200},1600,1000);assert.ok(large.nx*large.ny<1500000);assert.ok(large.step>.4);
 const draft=vectorSampling({pixel:2,width:200,height:200},200,200);assert.equal(draft.nx,100);
});
