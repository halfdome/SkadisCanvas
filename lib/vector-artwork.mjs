import {fitSharedChains} from './contour-fit.mjs';
// Dependency-free shared contour engine. Coordinates are raster grid units, x
// right and y down. Each directed edge has its material on its geometric left.
// Every internal corner is reconstructed once, then reversed for its neighbor.
const MAX_EDGES = 350000;

// Count the same undirected edges as traceVectorRegions, before allocating
// its graph. Include the perimeter once and each shared interface once.
export function vectorSampleScale(labels,nx,ny){
  if(2*nx*ny+nx+ny<=MAX_EDGES)return 1;
  let edges=2*(nx+ny);
  for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
    if(x&&labels[i]!==labels[i-1])edges++;
    if(y&&labels[i]!==labels[i-nx])edges++;
  }
  // Leave room for new interfaces that can appear when resampling texture.
  return edges<=MAX_EDGES?1:Math.sqrt(edges/(MAX_EDGES*.65));
}
const dx=[1,0,-1,0],dy=[0,1,0,-1];
const sq=(x)=>x*x;
export const vectorEnabled=c=>c.artworkGeometry==='vector';

// A flat PNG already contains the artist's swatches. Averaging across a
// black/white edge can assign a third filament to a thin stripe. Vote on
// actual samples instead. The center breaks ties at multicolor junctions.
export function indexedArtwork(data,width,height,factor=1){
  if(![1,3].includes(factor)||data.length!==width*height*factor*factor*4)throw Error('Invalid indexed artwork dimensions.');
  const colors=new Set();
  const pixels=new Uint32Array(data.buffer,data.byteOffset,data.byteLength/4);
  for(const color of pixels){
    colors.add(color);
    if(colors.size>32)return null;
  }
  if(factor===1)return data;
  const result=new Uint8ClampedArray(width*height*4),output=new Uint32Array(result.buffer);
  const stride=width*3;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const start=y*3*stride+x*3,center=pixels[start+stride+1];
    let best=center,votes=0;
    for(let k=0;k<9;k++){
      const sample=pixels[start+Math.floor(k/3)*stride+k%3];
      if(k&&sample===pixels[start])continue;
      let count=0;
      for(let j=0;j<9;j++)if(pixels[start+Math.floor(j/3)*stride+j%3]===sample)count++;
      if(count>votes||(count===votes&&sample===center)){best=sample;votes=count;}
      if(votes>=5)break;
    }
    output[y*width+x]=best;
  }
  return result;
}

// A rasterized SVG can contain hundreds of interpolated colors along a
// two-color boundary. Identify solid interiors first, then undo only local
// mixtures of those fills. Preserve unrelated accents, even single pixels.
export function flatArtwork(data,width,height){
  const n=width*height,keys=new Int32Array(n),fills=new Set();
  let opaque=0,interior=0;
  for(let i=0;i<n;i++){
    const p=i*4;
    if(data[p+3]<128){keys[i]=-1;continue;}
    opaque++;
    const key=keys[i]=data[p]<<16|data[p+1]<<8|data[p+2];
    if(i>width&&i%width&&keys[i-1]===key&&keys[i-width]===key&&keys[i-width-1]===key){
      fills.add(key);interior++;
      if(fills.size>32)return null;
    }
  }
  if(!opaque||interior<opaque*.85)return null;
  const out=data.slice(),residual=new Map(),near=new Set();
  for(let i=0;i<n;i++){
    if(keys[i]<0||fills.has(keys[i]))continue;
    const x=i%width,y=Math.floor(i/width),p=i*4;
    near.clear();
    for(let row=Math.max(0,y-2);row<=Math.min(height-1,y+2);row++)
      for(let col=Math.max(0,x-2);col<=Math.min(width-1,x+2);col++){
        const key=keys[row*width+col];if(fills.has(key))near.add(key);
      }
    let best=36,match=-1;
    for(const a of near)for(const b of near){
      if(a>=b)continue;
      const r=data[p]-(a>>16),g=data[p+1]-((a>>8)&255),blue=data[p+2]-(a&255);
      const dr=(b>>16)-(a>>16),dg=((b>>8)&255)-((a>>8)&255),db=(b&255)-(a&255);
      const t=(r*dr+g*dg+blue*db)/(dr*dr+dg*dg+db*db);
      const error=sq(r-t*dr)+sq(g-t*dg)+sq(blue-t*db);
      if(t>=-.05&&t<=1.05&&error<best){best=error;match=t<.5?a:b;}
    }
    if(match!==-1){
      out[p]=match>>16;out[p+1]=(match>>8)&255;out[p+2]=match&255;
    }else residual.set(keys[i],(residual.get(keys[i])??0)+1);
  }
  // Reserve spools for thin lines too, but don't allocate an entire spool
  // for a handful of unique antialias values at tips and intersections.
  const accents=[...residual.values()].filter(count=>count>=Math.max(4,opaque*.00005));
  return {data:out,count:fills.size+accents.length};
}

export function vectorSampling(c,wallWidth,wallHeight){
  // Independent from the output geometry's curve tessellation. Limit memory
  // explicitly; never increase physical resolution beyond the global budget.
  if(![c.pixel,wallWidth,wallHeight,c.width,c.height].every(v=>Number.isFinite(v)&&v>0))throw Error('Invalid artwork sampling dimensions.');
  // Vector extrusions consume contours, not a solid for each pixel. Allow a
  // 200 mm tile at 0.4 mm while retaining the overall wall memory bound.
  const step=Math.max(c.pixel,Math.sqrt(wallWidth*wallHeight/1450000),Math.sqrt(c.width*c.height/255000));
  return {nx:Math.max(1,Math.ceil(wallWidth/step)),ny:Math.max(1,Math.ceil(wallHeight/step)),step};
}

// Downsampling can blend a pen stroke into its surrounding paint. Look for
// a valley in luminance across the stroke, with support along it. An ordinary
// color boundary has only one bright side and isolated grain has no support.
export function reinforceInk(data,width,height){
  const n=width*height,light=new Float32Array(n),depth=new Float32Array(n);
  const out=data.slice();
  for(let i=0;i<n;i++){
    const p=i*4;
    light[i]=data[p+3]<240 ? -1 : .2126*data[p]+.7152*data[p+1]+.0722*data[p+2];
  }
  const directions=[1,width,width-1,width+1];
  for(let y=2;y<height-2;y++)for(let x=2;x<width-2;x++){
    const i=y*width+x,l=light[i];
    if(l<0||l>155)continue;
    for(const d of directions){
      if(light[i-d]<0||light[i+d]<0)continue;
      const contrast=Math.min(light[i-2*d],light[i+2*d])-l;
      if(contrast>=23&&l<=Math.min(light[i-d],light[i+d])+6)
        depth[i]=Math.max(depth[i],contrast);
    }
  }
  const neighbors=directions.concat(directions.map(d=>-d));
  const seen=new Uint8Array(n),queue=new Int32Array(n);
  for(let start=0;start<n;start++){
    if(!depth[start]||seen[start])continue;
    let size=1,peak=0,low=255,high=0;
    seen[start]=1;queue[0]=start;
    for(let j=0;j<size;j++){
      const i=queue[j];
      peak=Math.max(peak,depth[i]);low=Math.min(low,light[i]);high=Math.max(high,light[i]);
      for(const d of neighbors)if(depth[i+d]&&!seen[i+d]){
        seen[i+d]=1;queue[size++]=i+d;
      }
    }
    // Require a connected stroke with tonal variation. Leave solid-color
    // lines in flat illustrations and short flecks of pigment alone.
    if(size<10||peak<42||high-low<10)continue;
    const darken=i=>{
      const gain=Math.min(1,Math.max(.4,49/Math.max(1,light[i])));
      for(let k=i*4;k<i*4+3;k++)out[k]=data[k]*gain;
    };
    for(let j=0;j<size;j++){
      const i=queue[j];darken(i);
      // Keep diagonals physically connected using the darker intermediate
      // sample. Leave white space and transparency intact.
      for(const dx of [-1,1]){
        if(!depth[i+width+dx]||depth[i+width]||depth[i+dx])continue;
        const mid=light[i+width]<light[i+dx]?i+width:i+dx;
        if(light[mid]>=0&&light[mid]<210&&light[mid]<Math.max(light[i],light[i+width+dx])+72)darken(mid);
      }
    }
  }
  return out;
}

// Fill small weakly supported color fragments. Work on label IDs, not RGB
// averages; transparent/backing cells and coherent high-contrast lines stay put.
export function consolidateVectorLabels(labels,nx,ny,palette,{pixelSizeMm=.65,cleanup='balanced',guideData}={}){
  if(labels.length!==nx*ny||!Number.isFinite(pixelSizeMm)||pixelSizeMm<=0)throw Error('Invalid artwork dimensions.');
  if(guideData&&guideData.length!==labels.length*4)throw Error('Artwork guide dimensions do not match.');
  if(cleanup==='off')return labels;
  const a=Uint8Array.from(labels),n=a.length,k=palette.length;
  const rgb=palette.map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)));
  const distance=(p,q)=>Math.hypot(...rgb[p].map((v,i)=>v-rgb[q][i]));
  // Use the sampled source as evidence when a quantization threshold turns
  // similar paint into very different filament labels. Never smooth a strong
  // source hue or luminance boundary just because the labels are close.
  const similar=(a,b,limit)=>{
    const d=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);if(d>limit)return false;
    const ma=(a[0]+a[1]+a[2])/3,mb=(b[0]+b[1]+b[2])/3;
    const x=a.map(v=>v-ma),y=b.map(v=>v-mb),cx=Math.hypot(...x),cy=Math.hypot(...y);
    return cx<25||cy<25||x.reduce((s,v,i)=>s+v*y[i],0)>.70*cx*cy;
  };
  const sourceAt=i=>[guideData[i*4],guideData[i*4+1],guideData[i*4+2]];
  // Isolated weakly supported labels in a coherent 5x5 neighborhood are paint
  // grain, not shapes. Require overwhelming votes AND a nearby color. Long
  // thin strokes have enough local support to avoid this pass.
  const strength=cleanup==='balanced'?3:1;
  const next=a.slice(),votes=new Uint8Array(k+1);
  for(let pass=0;pass<strength;pass++){
    next.set(a);
    for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
      const i=y*nx+x,own=a[i];if(own>=k)continue;
      votes.fill(0);let count=0;
      for(let yy=Math.max(0,y-2);yy<=Math.min(ny-1,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(nx-1,x+2);xx++){votes[a[yy*nx+xx]]++;count++;}
      if(votes[own]>(cleanup==='balanced'?4:3))continue;
      let best=own;for(let j=0;j<k;j++)if(votes[j]>votes[best])best=j;
      if(best===own||votes[best]<Math.ceil(count*.58))continue;
      let close=distance(own,best)<=(cleanup==='balanced'?145:85);
      if(guideData){const mean=[0,0,0];let total=0;for(let yy=Math.max(0,y-2);yy<=Math.min(ny-1,y+2);yy++)for(let xx=Math.max(0,x-2);xx<=Math.min(nx-1,x+2);xx++){const j=yy*nx+xx;if(a[j]!==best)continue;for(let k=0;k<3;k++)mean[k]+=guideData[j*4+k];total++;}close=total>0&&similar(sourceAt(i),mean.map(v=>v/total),cleanup==='balanced'?67:40);}
      if(close)next[i]=best;
    }
    a.set(next);
  }
  // Remove physically tiny compact islands only. A single long line or eye
  // highlight must not be discarded just because its area is small.
  const maxArea=Math.min(80,Math.max(1,Math.floor((cleanup==='balanced'?3.0:.7)/sq(pixelSizeMm))));
  const visited=new Uint8Array(n),queue=new Int32Array(n),touch=new Uint32Array(k+1),neighborRGB=new Float64Array((k+1)*3);
  for(let start=0;start<n;start++){
    if(visited[start]||a[start]>=k)continue;
    const own=a[start];let head=0,tail=1,x0=nx,x1=-1,y0=ny,y1=-1;queue[0]=start;visited[start]=1;touch.fill(0);neighborRGB.fill(0);const sourceMean=[0,0,0];
    while(head<tail){
      const p=queue[head++],x=p%nx,y=Math.floor(p/nx);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);if(guideData)for(let k=0;k<3;k++)sourceMean[k]+=guideData[p*4+k];
      for(let d=0;d<4;d++){
        const xx=x+dx[d],yy=y+dy[d];if(xx<0||xx>=nx||yy<0||yy>=ny)continue;
        const q=yy*nx+xx,j=a[q];if(j!==own){touch[j]++;if(guideData)for(let k=0;k<3;k++)neighborRGB[j*3+k]+=guideData[q*4+k];continue;}if(!visited[q]){visited[q]=1;queue[tail++]=q;}
      }
    }
    if(tail>maxArea||Math.max(x1-x0+1,y1-y0+1)>Math.max(2,Math.ceil(2.1/pixelSizeMm)))continue;
    let best=-1,score=0,total=0;for(let j=0;j<=k;j++)total+=touch[j];
    for(let j=0;j<k;j++)if(j!==own&&touch[j]){
      const d=distance(own,j),s=touch[j]/(1+d/75);
      // Do not invent a fill across a strong hue/contrast boundary.
      const close=guideData?similar(sourceMean.map(v=>v/tail),[0,1,2].map(k=>neighborRGB[j*3+k]/touch[j]),cleanup==='balanced'?80:48):d<=(cleanup==='balanced'?150:90);
      if(close&&s>score){score=s;best=j;}
    }
    if(best<0||touch[best]<Math.ceil(total*.65))continue;
    for(let q=0;q<tail;q++)a[queue[q]]=best;
  }
  return a;
}

export function ringArea(ring){let s=0;for(let i=1;i<ring.length;i++)s+=ring[i-1][0]*ring[i][1]-ring[i][0]*ring[i-1][1];return s/2;}
function contains(r,[x,y]){let inside=false;for(let i=0,j=r.length-2;i<r.length-1;j=i++){const a=r[i],b=r[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
function bounds(r){let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const [x,y] of r){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}return [x0,y0,x1,y1];}
function innerPoint(r,area){let a,b,best=-1;for(let i=1;i<r.length;i++){const p=r[i-1],q=r[i],d=sq(p[0]-q[0])+sq(p[1]-q[1]);if(d>best){best=d;a=p;b=q;}}const len=Math.sqrt(best),s=(area>0?1:-1)*Math.min(.0001,len*.01);return [(a[0]+b[0])/2-(b[1]-a[1])*s/len,(a[1]+b[1])/2+(b[0]-a[0])*s/len];}
function same(a,b){return Math.abs(a[0]-b[0])<1e-10&&Math.abs(a[1]-b[1])<1e-10;}
function compactRing(points){
  const p=[];for(const v of points)if(!p.length||!same(v,p.at(-1)))p.push(v);
  if(same(p[0],p.at(-1)))p.pop();
  if(p.length<3)throw Error('Degenerate artwork contour.');
  const q=[];for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length];const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1];if(Math.abs(ux*vy-uy*vx)<1e-10&&ux*vx+uy*vy>0)continue;q.push(b);}
  if(q.length<3)throw Error('Degenerate artwork contour.');return [...q,q[0]];
}

export function traceVectorRegions(labels,nx,ny,colorCount,{pixelSizeMm=.65}={}){
  if(!Number.isInteger(nx)||!Number.isInteger(ny)||nx<1||ny<1||labels.length!==nx*ny||colorCount<1||colorCount>256)throw Error('Invalid artwork dimensions.');
  const stride=nx+1,nodes=new Map(),edges=[];
  const id=(x,y)=>y*stride+x,point=v=>[v%stride,Math.floor(v/stride)];
  const node=v=>{let n=nodes.get(v);if(!n){n=new Int32Array(4).fill(-1);nodes.set(v,n);}return n;};
  const add=(u,v,d,left,right)=>{if(left===right)return;if(edges.length>=MAX_EDGES)throw Error('Artwork has too many color boundaries for vector export. Increase Surface detail or use stronger texture cleanup.');const i=edges.length;edges.push({u,v,d,left,right});node(u)[d]=2*i;node(v)[(d+2)%4]=2*i+1;};
  const value=(x,y)=>x<0||x>=nx||y<0||y>=ny?-1:labels[y*nx+x];
  for(const v of labels)if(v>=colorCount)throw Error('Artwork label exceeds its palette.');
  for(let y=0;y<=ny;y++)for(let x=0;x<nx;x++)add(id(x,y),id(x+1,y),0,value(x,y),value(x,y-1));
  for(let y=0;y<ny;y++)for(let x=0;x<=nx;x++)add(id(x,y),id(x,y+1),1,value(x-1,y),value(x,y));
  const from=h=>h%2?edges[h>>1].v:edges[h>>1].u,to=h=>h%2?edges[h>>1].u:edges[h>>1].v;
  const dir=h=>(edges[h>>1].d+(h%2?2:0))%4,color=h=>h%2?edges[h>>1].right:edges[h>>1].left;
  const degree=v=>nodes.get(v).reduce((n,h)=>n+(h>=0),0);
  const along=(v,d)=>{const h=nodes.get(v)?.[d];return h>=0?to(h):-1;};
  // Number of uninterrupted cells in each direction, capped at 3. At junctions
  // do not move the endpoint, and never move a vertex on the installed perimeter.
  function straight(v,d){let n=0;while(n<3){const w=along(v,d);if(w<0)break;n++;if(degree(w)!==2)break;v=w;}return n;}
  const corners=new Map();
  function corner(v){
    if(corners.has(v))return corners.get(v);
    const p=point(v),[x,y]=p,ns=nodes.get(v),ds=[];for(let d=0;d<4;d++)if(ns[d]>=0)ds.push(d);
    let out={points:[p],first:-1};
    if(ds.length===2&&x>0&&y>0&&x<nx&&y<ny&&(ds[1]-ds[0])%2===1){
      const [a,b]=ds,ra=straight(v,a),rb=straight(v,b);
      // Long straight legs are intentional sharp corners. All other rounding
      // is strictly inside the diamond |dx|+|dy| <= 1/2 around this vertex.
      // Diamonds have disjoint interiors, so smoothing cannot cross another
      // interface or open a gap. Alternating stairs share their midpoints.
      if(ra<3||rb<3){
        const alternating=(d,other)=>{const w=along(v,d);if(w<0||degree(w)!==2)return false;return along(w,(other+2)%4)>=0;};
        const diagonal=alternating(a,b)||alternating(b,a),t=diagonal?.5:.48;
        const u=[x+dx[a]*t,y+dy[a]*t],w=[x+dx[b]*t,y+dy[b]*t];
        let points=[u,w];
        if(!diagonal){
          // Quadratic fillet, tessellated to a conservative physical error.
          const segments=Math.max(3,Math.min(12,Math.ceil(Math.sqrt(pixelSizeMm*t/.035))));points=[];
          for(let i=0;i<=segments;i++){const s=i/segments,z=1-s;points.push([z*z*u[0]+2*z*s*x+s*s*w[0],z*z*u[1]+2*z*s*y+s*s*w[1]]);}
        }
        out={points,first:a};
      }
    }
    corners.set(v,out);return out;
  }
  // Trace maximal interfaces between fixed junctions, not each color independently.
  const chainByEdge=new Int32Array(edges.length).fill(-1),chains=[];
  const isJoint=v=>{const [x,y]=point(v);return degree(v)!==2||x===0||x===nx||y===0||y===ny;};
  function buildChain(h){
    const first=h,start=from(h),raw=[start],edgeIds=[];let current=h;
    do{
      const v=to(current);raw.push(v);edgeIds.push(current>>1);chainByEdge[current>>1]=chains.length;
      if(v===start||isJoint(v))break;
      current=nodes.get(v).find(e=>e>=0&&e!==(current^1));
      if(current===undefined)throw Error('Unclosed shared contour.');
    }while(chainByEdge[current>>1]<0);
    const points=[point(raw[0])],fixed=new Set([0]);
    for(let i=1;i<raw.length-1;i++){
      const v=raw[i],q=corner(v),p=q.first<0?q.points:along(v,q.first)===raw[i-1]?q.points:q.points.slice().reverse();
      if(q.first<0){const ds=[];for(let d=0;d<4;d++)if(nodes.get(v)[d]>=0)ds.push(d);if(ds.length===2&&(ds[1]-ds[0])%2===1)fixed.add(points.length);}
      for(const item of p)if(!same(item,points.at(-1)))points.push(item);
    }
    const last=point(raw.at(-1));if(!same(last,points.at(-1)))points.push(last);
    fixed.add(points.length-1);if(points.length>2){fixed.add(1);fixed.add(points.length-2);}chains.push({first,last:current,points,fixed,fixedAll:edgeIds.length===1,smallLoop:raw[0]===raw.at(-1)&&edgeIds.length<16});
  }
  for(const [v,ns] of nodes)if(isJoint(v))for(const h of ns)if(h>=0&&chainByEdge[h>>1]<0)buildChain(h);
  for(let i=0;i<edges.length;i++)if(chainByEdge[i]<0){
    // A closed loop has no junction. Start inside a straight run so fixing
    // both endpoints doesn't leave a little right-angle notch on a curve.
    let h=i*2,run=1;
    while(run<32&&nodes.get(to(h))[dir(h)]>=0){
      h=nodes.get(to(h))[dir(h)];run++;
    }
    h=i*2;
    for(let j=0;j<Math.floor(run/2);j++)h=nodes.get(to(h))[dir(h)];
    buildChain(h);
  }
  fitSharedChains(chains,pixelSizeMm);
  function convert(vertices){
    const p=[];
    for(let i=0;i<vertices.length;i++){
      const v=vertices[i],w=vertices[(i+1)%vertices.length],h=nodes.get(v).find(e=>e>=0&&to(e)===w);
      const chain=chains[chainByEdge[h>>1]];
      if(h===chain.first)p.push(...chain.points.slice(0,-1));
      else if(h===(chain.last^1))p.push(...chain.points.slice().reverse().slice(0,-1));
    }
    return compactRing([...p,p[0]]);
  }
  const seen=new Uint8Array(edges.length*2),rings=Array.from({length:colorCount},()=>[]);
  for(let h=0;h<seen.length;h++){
    const label=color(h);if(seen[h]||label<0)continue;
    let current=h;const raw=[];
    do{
      if(seen[current])throw Error('Artwork boundary could not be closed.');seen[current]=1;raw.push(from(current));
      const v=to(current),ns=nodes.get(v),reverse=(dir(current)+2)%4;let successor=-1;
      for(let d=1;d<=4;d++){const candidate=ns[(reverse+4-d)%4];if(candidate>=0){successor=candidate;break;}}
      if(successor<0||color(successor)!==label)throw Error('Inconsistent artwork boundary labels.');current=successor;
    }while(current!==h);
    // At a point-touch junction a ring may visit the same vertex twice. Split
    // it into simple cycles before assigning the holes to their outer ring.
    const stack=[],positions=new Map();
    for(const v of [...raw,raw[0]]){
      if(positions.has(v)){
        const start=positions.get(v),cycle=stack.slice(start);
        if(cycle.length>=3){const ring=convert(cycle),area=ringArea(ring);if(Math.abs(area)<1e-8)throw Error('Zero-area artwork contour.');rings[label].push({ring,area,box:bounds(ring)});}
        for(let j=stack.length-1;j>start;j--)positions.delete(stack[j]);stack.length=start+1;
      }else{positions.set(v,stack.length);stack.push(v);}
    }
  }
  const result=[];
  for(let color=0;color<rings.length;color++){
    const outer=rings[color].filter(r=>r.area>0).sort((a,b)=>a.area-b.area),holes=rings[color].filter(r=>r.area<0);
    for(const o of outer)o.poly=[o.ring];
    for(const h of holes){
      const p=innerPoint(h.ring,h.area),owner=outer.find(o=>o.box[0]<=p[0]&&o.box[2]>=p[0]&&o.box[1]<=p[1]&&o.box[3]>=p[1]&&contains(o.ring,p));
      if(!owner)throw Error('Artwork contour hole is missing its enclosing region.');owner.poly.push(h.ring);
    }
    if(outer.length)result.push({slot:color,polygons:outer.map(o=>o.poly)});
  }
  const area=result.reduce((s,r)=>s+r.polygons.reduce((n,p)=>n+p.reduce((a,r)=>a+ringArea(r),0),0),0);
  if(Math.abs(area-nx*ny)>Math.max(.0001,nx*ny*1e-8))throw Error('Artwork contours do not completely fill the canvas.');
  return result;
}
