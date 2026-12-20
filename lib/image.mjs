import {lab} from './filaments.mjs';
import {vectorEnabled,vectorSampling,vectorSampleScale,consolidateVectorLabels,traceVectorRegions,reinforceInk,flatArtwork,indexedArtwork} from './vector-artwork.mjs';
import {tileVectorRegions,paintVectorRegions} from './vector-tiles.mjs';
import {MAX_COLORS} from './palette.mjs';
import {dimensions} from './geometry.mjs';
import {assignmentPalette,displaySourcePalette,preservesArtwork,prepareArtworkPixels,mapPreparedPixels,optimizeArtworkPixels,matchLegacyPalette} from './artwork-colors.mjs';
export function imagePlacement(image,c){
  const d=dimensions(c),scale=(c.fit==='cover'?Math.max(d.width/image.width,d.height/image.height):Math.min(d.width/image.width,d.height/image.height))*c.zoom;
  const width=image.width*scale,height=image.height*scale;
  return {scale,width,height,x:(d.width-width)*c.panX/100,y:(d.height-height)*c.panY/100,wallWidth:d.width,wallHeight:d.height};
}
export function panArtwork(image,c,dx,dy){
  const p=imagePlacement(image,c),clamp=v=>Math.max(0,Math.min(100,v));
  return {panX:Math.abs(p.wallWidth-p.width)<1e-6?c.panX:clamp(c.panX+dx/(p.wallWidth-p.width)*100),panY:Math.abs(p.wallHeight-p.height)<1e-6?c.panY:clamp(c.panY+dy/(p.wallHeight-p.height)*100)};
}
// Keep the image point under the pointer fixed where crop bounds allow it.
export function zoomArtwork(image,c,delta,x=.5,y=.5){
  const zoom=Math.max(.25,Math.min(4,c.zoom*Math.exp(-Math.max(-200,Math.min(200,delta))*.002)));
  const before=imagePlacement(image,c),after=imagePlacement(image,{...c,zoom}),ratio=zoom/c.zoom;
  const pan=(point,oldStart,wall,size,fallback)=>Math.abs(wall-size)<1e-6?fallback:Math.max(0,Math.min(100,(point-(point-oldStart)*ratio)/(wall-size)*100));
  return {zoom,panX:pan(x*before.wallWidth,before.x,after.wallWidth,after.width,c.panX),panY:pan(y*before.wallHeight,before.y,after.wallHeight,after.height,c.panY)};
}
export function paintImage(ctx,image,c,w,h,transparent=false){
  if(transparent)ctx.clearRect(0,0,w,h);else{ctx.fillStyle=c.backing;ctx.fillRect(0,0,w,h);}
  const p=imagePlacement(image,c);
  ctx.drawImage(image,p.x*w/p.wallWidth,p.y*h/p.wallHeight,p.width*w/p.wallWidth,p.height*h/p.wallHeight);
  return p.scale;
}
const distance=(a,b)=>a.reduce((sum,v,k)=>sum+(v-b[k])**2,0);
export function quantize(data,palette,background){
  const colors=palette.map(lab),labels=new Uint8Array(data.length/4),cache=new Map();
  for(let i=0;i<labels.length;i++){
    if(background!==undefined&&data[i*4+3]<128){labels[i]=background;continue;}
    const key=(data[i*4]<<16)|(data[i*4+1]<<8)|data[i*4+2];
    let idx=cache.get(key);
    if(idx===undefined){const target=lab('#'+key.toString(16).padStart(6,'0'));let best=Infinity;idx=0;for(let j=0;j<colors.length;j++){const d=distance(colors[j],target);if(d<best){best=d;idx=j;}}cache.set(key,idx);}
    labels[i]=idx;
  }
  return labels;
}
// Labels follow frozen assignment anchors (source colors in classic mode).
// A manual filament edit recolors its region without reclassifying the image.
export const mappingPalette=assignmentPalette;
export function autoPalette(data,count){
  if(!Number.isInteger(count)||count<1||count>MAX_COLORS)throw Error(`Choose 1–${MAX_COLORS} surface colors.`);
  const hist=new Map();
  for(let i=0;i<data.length;i+=4){
    if(data[i+3]<128)continue;
    const key=(data[i]<<16)|(data[i+1]<<8)|data[i+2];hist.set(key,(hist.get(key)||0)+1);
  }
  const points=[...hist].map(([key,n])=>({hex:'#'+key.toString(16).padStart(6,'0'),n})).sort((a,b)=>b.n-a.n||a.hex.localeCompare(b.hex));
  if(!points.length)throw Error('Image has no visible pixels.');
  if(points.length<=count)return points.map(p=>p.hex);
  // Keep exact RGB values. Dominant, well-separated source colors seed Lab
  // clusters; tiny antialias shades close to a seed do not create extra colors.
  for(const p of points)p.lab=lab(p.hex);
  const total=points.reduce((sum,p)=>sum+p.n,0),solid=points.filter(p=>p.n>=Math.max(2,total*.0005));
  const candidates=solid.reduce((sum,p)=>sum+p.n,0)>=total*.9?solid:points;
  const centers=[points[0].lab];
  while(centers.length<count){let best=0,pick=null;for(const p of candidates){const d=Math.min(...centers.map(c=>distance(c,p.lab)));if(d<36)continue;const score=d*Math.sqrt(p.n);if(score>best){best=score;pick=p;}}if(!pick)break;centers.push(pick.lab);}
  let groups;
  for(let iter=0;iter<10;iter++){
    groups=centers.map(()=>[]);
    for(const p of points){let best=Infinity,j=0;centers.forEach((c,k)=>{const d=distance(c,p.lab);if(d<best){best=d;j=k;}});groups[j].push(p);}
    groups.forEach((group,j)=>{const n=group.reduce((s,p)=>s+p.n,0);if(n)centers[j]=[0,1,2].map(k=>group.reduce((s,p)=>s+p.lab[k]*p.n,0)/n);});
  }
  // Use a dominant actual source pixel, never an averaged/invented RGB value.
  return groups.map((group,j)=>({n:group.reduce((s,p)=>s+p.n,0),p:group.reduce((best,p)=>!best||p.n/(1+distance(p.lab,centers[j])/25)>best.n/(1+distance(best.lab,centers[j])/25)?p:best,null)})).filter(g=>g.p).sort((a,b)=>b.n-a.n||a.p.hex.localeCompare(b.p.hex)).map(g=>g.p.hex);
}
export function originalPalette(image,count){
  const can=document.createElement('canvas'),scale=Math.min(1,768/Math.max(image.width,image.height));
  can.width=Math.max(1,Math.round(image.width*scale));can.height=Math.max(1,Math.round(image.height*scale));
  const ctx=can.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;
  ctx.drawImage(image,0,0,can.width,can.height);
  return autoPalette(ctx.getImageData(0,0,can.width,can.height).data,count);
}
// One installed-wall raster drives preserved-color preview, estimation and export.
// All tiles share sampling, filtering and region cleanup across their boundaries.
const artworkCache=new WeakMap(),mappingCache=new WeakMap();
export const artworkRasterKey=c=>JSON.stringify([c.width,c.height,c.cols,c.rows,c.gap,c.pixel,c.fit,c.zoom,c.panX,c.panY,c.colorMethod,c.textureCleanup,...(vectorEnabled(c)?['vector']:[])]);
// Vector palette extraction uses the visible crop independently of geometry detail.
export const artworkMatchKey=c=>vectorEnabled(c)?JSON.stringify([c.width,c.height,c.cols,c.rows,c.gap,c.fit,c.zoom,c.panX,c.panY,c.colorMethod,'vector-palette-v1']):artworkRasterKey(c);
export function sampleVisibleArtwork(image,c){
 const key=artworkRasterKey(c),cached=artworkCache.get(image);
 if(cached?.key===key)return cached;
 const raster=sampleAtDetail(image,c,key);
 artworkCache.set(image,raster);
 return raster;
}
function sampleAtDetail(image,c,key){
 const d=dimensions(c),detail=vectorEnabled(c)?vectorSampling(c,d.width,d.height):null,step=detail?.step??c.pixel,tileNx=Math.ceil(c.width/step),tileNy=Math.ceil(c.height/step);
 const nx=detail?.nx??Math.max(1,Math.ceil(d.width*tileNx/c.width)),ny=detail?.ny??Math.max(1,Math.ceil(d.height*tileNy/c.height));
 if(!Number.isFinite(nx*ny)||nx*ny>3000000)throw Error('This detail level is too large for color processing. Increase mm/pixel or reduce the canvas size.');
 const can=document.createElement('canvas');can.width=nx;can.height=ny;
 const ctx=can.getContext('2d',{willReadFrequently:true});
 let indexed=null;
 if(detail){
   ctx.imageSmoothingEnabled=false;
   const placement=paintImage(ctx,image,c,nx,ny,true);
   indexed=indexedArtwork(ctx.getImageData(0,0,nx,ny).data,nx,ny);
   if(indexed&&placement*nx/d.width<.75&&Math.max(nx,ny)*3<=4096){
     const high=document.createElement('canvas');
     high.width=nx*3;high.height=ny*3;
     const area=high.getContext('2d',{willReadFrequently:true});
     area.imageSmoothingEnabled=false;
     paintImage(area,image,c,high.width,high.height,true);
     indexed=indexedArtwork(area.getImageData(0,0,high.width,high.height).data,nx,ny,3);
     high.width=high.height=0;
   }
 }
 if(!indexed){
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
   paintImage(ctx,image,c,nx,ny,true);
 }
 const raw=indexed??ctx.getImageData(0,0,nx,ny).data;
 const pixelSizeMm=Math.max(d.width/nx,d.height/ny);
 const balanced=detail&&preservesArtwork(c)&&c.textureCleanup==='balanced';
 const guide=balanced&&!indexed?(flatArtwork(raw,nx,ny)?.data??reinforceInk(raw,nx,ny)):raw;
 const data=prepareArtworkPixels(guide,nx,ny,{...c,pixel:detail?pixelSizeMm:c.pixel});
 return {key,data,raw,guide,nx,ny,tileNx,tileNy,pixelSizeMm,step,wallWidth:d.width,wallHeight:d.height};
}
export function mappedArtwork(image,c){
 const base=sampleVisibleArtwork(image,c),key=JSON.stringify([mappingPalette(c),c.palette.length,c.priorityAnchors]);
 const cached=mappingCache.get(base);
 if(cached?.key===key)return cached.raster;
 // Keep the requested sample intact. Changing the palette can bring the
 // original grid back within budget without resampling or losing detail.
 let sampled=base;
 for(;;){
  const effective=vectorEnabled(c)?{...c,pixel:sampled.pixelSizeMm}:c;
  const mapped=preservesArtwork(c)?mapPreparedPixels(sampled.data,sampled.nx,sampled.ny,effective):{labels:quantize(sampled.data,mappingPalette(c),c.palette.length),diagnostics:null};
  const labels=vectorEnabled(c)?consolidateVectorLabels(mapped.labels,sampled.nx,sampled.ny,mappingPalette(c),{pixelSizeMm:sampled.pixelSizeMm,cleanup:c.textureCleanup??'off',guideData:sampled.guide}):mapped.labels;
  const scale=vectorEnabled(c)?vectorSampleScale(labels,sampled.nx,sampled.ny):1;
  if(scale>1){
   sampled=sampleAtDetail(image,{...c,pixel:sampled.step*scale},base.key);
   continue;
  }
  const raster={...sampled,labels,cleanupDiagnostics:mapped.diagnostics,textureAdjusted:sampled!==base};
  mappingCache.set(base,{key,raster});
  return raster;
 }
}
export function matchArtwork(image,c){
 if(!preservesArtwork(c))return matchLegacyPalette(originalPalette(image,c.colorCount??c.palette.length),c);
 if(vectorEnabled(c)){
  const d=dimensions(c),scale=768/Math.max(d.width,d.height),can=document.createElement('canvas');
  can.width=Math.max(1,Math.round(d.width*scale));can.height=Math.max(1,Math.round(d.height*scale));
  const ctx=can.getContext('2d',{willReadFrequently:true});ctx.imageSmoothingEnabled=false;paintImage(ctx,image,c,can.width,can.height,true);
  const raw=ctx.getImageData(0,0,can.width,can.height).data;
  const flat=flatArtwork(raw,can.width,can.height);
  const budget=c.colorCount??c.palette.length;
  const colorCount=flat?Math.min(budget,flat.count+(c.lockedColors?.length??0)):budget;
  return {...optimizeArtworkPixels(flat?.data??raw,can.width,can.height,{...c,colorCount}),colorCount:budget,matchedArtworkKey:artworkMatchKey(c)};
 }
 const sample=sampleVisibleArtwork(image,c);
 return {...optimizeArtworkPixels(sample.data,sample.nx,sample.ny,c),matchedArtworkKey:sample.key};
}
export function ensureVectorGeometry(raster,c){
 if(raster.vectorError)throw raster.vectorError;
 if(!raster.vectorRegions){
  try{raster.vectorRegions=traceVectorRegions(raster.labels,raster.nx,raster.ny,c.palette.length+1,{pixelSizeMm:raster.pixelSizeMm});}
  catch(error){raster.vectorError=error;throw error;}
 }
 return raster.vectorRegions;
}
export function paintMappedArtwork(ctx,image,c,w,h,source=false,viewport){
 const raster=mappedArtwork(image,c);
 let warning='';
 if(vectorEnabled(c)){
  let regions;
  try{regions=ensureVectorGeometry(raster,c);}
  catch(error){warning='Showing mapped colors only. '+error.message;}
  if(regions){paintVectorRegions(ctx,regions,raster,[...(source?displaySourcePalette(c):c.palette),c.backing],w,h,viewport);return '';}
 }
 const can=document.createElement('canvas');can.width=raster.nx;can.height=raster.ny;
 const out=can.getContext('2d'),raw=out.createImageData(raster.nx,raster.ny);
 const colors=[...(source?displaySourcePalette(c):c.palette),c.backing].map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)));
 for(let i=0;i<raster.labels.length;i++)raw.data.set([...colors[raster.labels[i]],255],i*4);
 out.putImageData(raw,0,0);ctx.imageSmoothingEnabled=false;
 if(viewport){
  const sx=raster.nx/raster.wallWidth,sy=raster.ny/raster.wallHeight;
  ctx.drawImage(can,viewport.x*sx,viewport.y*sy,viewport.width*sx,viewport.height*sy,0,0,w,h);
 }else ctx.drawImage(can,0,0,w,h);
 return warning;
}
export function tileFromArtworkRaster(raster,c,col,row){
 const nx=raster.tileNx,ny=raster.tileNy,labels=new Uint8Array(nx*ny);
 const ox=col*(c.width+c.gap),oy=row*(c.height+c.gap);
 for(let y=0;y<ny;y++){
  const sy=Math.min(raster.ny-1,Math.floor((oy+(y+.5)*c.height/ny)*raster.ny/raster.wallHeight));
  for(let x=0;x<nx;x++){
   const sx=Math.min(raster.nx-1,Math.floor((ox+(x+.5)*c.width/nx)*raster.nx/raster.wallWidth));
   labels[y*nx+x]=raster.labels[sy*raster.nx+sx];
  }
 }
 return {labels,nx,ny,...(vectorEnabled(c)?{vectorRegions:tileVectorRegions(ensureVectorGeometry(raster,c),raster,c,col,row)}:{})};
}
export function sampleTile(image,c,col,row){
 if(preservesArtwork(c)||vectorEnabled(c))return tileFromArtworkRaster(mappedArtwork(image,c),c,col,row);
 const nx=Math.ceil(c.width/c.pixel),ny=Math.ceil(c.height/c.pixel),can=document.createElement('canvas');can.width=nx;can.height=ny;const ctx=can.getContext('2d',{willReadFrequently:true});const d=dimensions(c);ctx.save();ctx.translate(-col*(c.width+c.gap)*nx/c.width,-row*(c.height+c.gap)*ny/c.height);paintImage(ctx,image,c,d.width*nx/c.width,d.height*ny/c.height,true);ctx.restore();const data=ctx.getImageData(0,0,nx,ny);return {labels:quantize(data.data,mappingPalette(c),c.palette.length),nx,ny};
}
