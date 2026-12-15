import {matchingCandidates,matchOriginalColors,alignBackingMaterial,defaultMatchFamily} from './filaments.mjs';
import {optimizeFilamentPalette,hexToOklab,rgbToOklab,colorDistanceSq} from './filament-optimizer.mjs';
import {simplifyArtwork,regularizeLabels,cleanupLabels} from './print-simplification.mjs';

export const preservesArtwork=c=>c.colorMethod==='preserve';
export const displaySourcePalette=c=>c.sourcePalette?.length===c.palette.length?c.sourcePalette:c.palette;
export const assignmentPalette=c=>c.assignmentPalette?.length===c.palette.length?c.assignmentPalette:displaySourcePalette(c);

const validHex=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value);
const validRange=range=>Array.isArray(range)&&range.length===2&&range.every(Number.isFinite)&&range[0]<=range[1];
const distanceSq=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;

function compilePriorityAnchors(anchors,palette){
 if(!Array.isArray(anchors)||anchors.length>32)throw Error('Main-color anchors must contain at most 32 colors.');
 return anchors.map((anchor,index)=>{
  if(!anchor||!Number.isInteger(anchor.slot)||anchor.slot<0||anchor.slot>=palette.length||
    !validHex(anchor.sourceColor)||!validHex(anchor.matchedColor)||
    anchor.matchedColor.toLowerCase()!==palette[anchor.slot].toLowerCase()||
    !Array.isArray(anchor.sourceLab)||anchor.sourceLab.length!==3||!anchor.sourceLab.every(Number.isFinite)||
    !Number.isFinite(anchor.tolerance)||anchor.tolerance<=0||anchor.tolerance>1||
    !Number.isFinite(anchor.hueTolerance)||anchor.hueTolerance<0||anchor.hueTolerance>180||
    !validRange(anchor.lightnessRange)||!validRange(anchor.chromaRange))throw Error('Main-color anchors must match their frozen filament slots and valid source ranges.');
  const support=anchor.supportColors??[];
  if(!Array.isArray(support)||support.length>3||support.some(color=>!validHex(color)))throw Error('Main-color support samples must be valid source colors.');
  return {...anchor,index,family:anchor.familyId??anchor.id??index,
   chroma:Math.hypot(anchor.sourceLab[1],anchor.sourceLab[2]),
   radiusSq:anchor.tolerance**2,hueCos:Math.cos(anchor.hueTolerance*Math.PI/180),
   samples:[anchor.sourceLab,...support.map(hexToOklab)]};
 });
}

// Region analysis decides which source colors matter at matching time. At
// labeling time, only confident source-color membership may override nearest
// catalog matching. This is color-family guidance, not recognition of objects.
function priorityForColor(target,anchors,distances){
 const lightness=target[0],chroma=Math.hypot(target[1],target[2]);
 let best=-1,bestDistance=Infinity;
 for(let j=0;j<anchors.length;j++){
  const anchor=anchors[j];distances[j]=Infinity;
  if(lightness<anchor.lightnessRange[0]-1e-7||lightness>anchor.lightnessRange[1]+1e-7||
    chroma<anchor.chromaRange[0]-1e-7||chroma>anchor.chromaRange[1]+1e-7)continue;
  // Neutral ink/highlights must not inherit the identity of a nearby colored
  // fill. Hue is only defined usefully when both colors have enough chroma.
  if((anchor.chroma>=.035&&chroma<.02)||(anchor.chroma<.025&&chroma>.045))continue;
  if(anchor.chroma>.025&&chroma>.025&&target[1]*anchor.sourceLab[1]+target[2]*anchor.sourceLab[2]<anchor.hueCos*chroma*anchor.chroma)continue;
  let distance=Infinity;
  for(const sample of anchor.samples)distance=Math.min(distance,distanceSq(target,sample));
  if(distance>anchor.radiusSq)continue;
  distances[j]=distance;
  if(distance<bestDistance-1e-12||(Math.abs(distance-bestDistance)<=1e-12&&best>=0&&anchor.family===anchors[best].family&&anchor.tier==='main'&&anchors[best].tier==='shade')){
   best=j;bestDistance=distance;
  }
 }
 if(best<0)return -1;
 // Different principal families that overlap at a mixed edge are ambiguous.
 // Leave those pixels to the ordinary perceptual metric and edge-aware pass.
 for(let j=0;j<anchors.length;j++)if(anchors[j].family!==anchors[best].family&&distances[j]<=bestDistance*1.21+.008**2)return -1;
 return best;
}

function assignPreserved(data,palette,background,priorityAnchors){
 const colors=palette.map(hexToOklab),anchors=compilePriorityAnchors(priorityAnchors,palette);
 const labels=new Uint8Array(data.length/4),cache=new Map(),priorityMask=anchors.length?new Uint8Array(labels.length):null;
 const hasShades=anchors.some(anchor=>anchor.tier==='shade'),protectedMask=hasShades?new Uint8Array(labels.length):priorityMask;
 // Only principal cores are fixed. Minor shades may simplify within the same
 // source family, so paint grain cannot become permanent just by being named.
 const allowed=hasShades?Uint32Array.from([2**palette.length-1,...anchors.map(anchor=>anchors.reduce((mask,other)=>anchor.family===other.family?(mask|(1<<other.slot))>>>0:mask,0))]):null;
 const counts=new Uint32Array(anchors.length),distances=new Float64Array(anchors.length);
 let visiblePixels=0;
 for(let i=0;i<labels.length;i++){
  const p=i*4;
  if(data[p+3]<128){labels[i]=background;continue;}
  visiblePixels++;
  const key=(data[p]<<16)|(data[p+1]<<8)|data[p+2];
  let decision=cache.get(key);
  if(decision===undefined){
   const target=rgbToOklab(data[p],data[p+1],data[p+2]),anchor=priorityForColor(target,anchors,distances);
   let index=anchor<0?0:anchors[anchor].slot;
   if(anchor<0){
    let best=Infinity;
    for(let j=0;j<colors.length;j++){const distance=colorDistanceSq(target,colors[j]);if(distance<best){best=distance;index=j;}}
   }
   // Both decisions depend on the frozen source model, never display swatches.
   // A future spatial classifier must include its region ID in this cache key.
   decision=index|((anchor+1)<<8);
   // Bound memory for large photographs without approximating color decisions.
   if(cache.size<131072)cache.set(key,decision);
  }
  labels[i]=decision&255;
  const priority=decision>>>8;
  if(priority){
   priorityMask[i]=priority;counts[priority-1]++;
   if(anchors[priority-1].tier!=='shade')protectedMask[i]=priority;
  }
 }
 return {labels,priorityMask,protectedMask,labelConstraints:allowed?{groups:priorityMask,allowed}:null,anchors,counts,visiblePixels};
}

// Initial source families and filament slots remain frozen when a user edits
// a display swatch. Existing projects without priorities retain their metric.
export function quantizePreserved(data,palette,background=palette.length,priorityAnchors=[]){
 return assignPreserved(data,palette,background,priorityAnchors).labels;
}

function priorityDiagnostics(assigned,labels){
 if(!assigned.anchors.length)return null;
 const retained=new Uint32Array(assigned.anchors.length);
 let anchoredPixels=0;
 for(let i=0;i<labels.length;i++){
  const priority=assigned.priorityMask[i];if(!priority)continue;
  anchoredPixels++;
  if(labels[i]===assigned.anchors[priority-1].slot)retained[priority-1]++;
 }
 return {anchoredPixels,unclassifiedVisiblePixels:assigned.visiblePixels-anchoredPixels,
  anchors:assigned.anchors.map((anchor,i)=>({id:anchor.id??i,familyId:anchor.familyId??anchor.id??i,
   tier:anchor.tier??'main',slot:anchor.slot,assignedPixels:assigned.counts[i],retainedPixels:retained[i]}))};
}

export function prepareArtworkPixels(data,width,height,c){
 if(!preservesArtwork(c)||(c.textureCleanup??'off')==='off')return data;
 return simplifyArtwork(data,width,height,{strength:c.textureCleanup,pixelSizeMm:c.pixel});
}

export function mapPreparedPixels(data,width,height,c){
 const palette=assignmentPalette(c),assigned=assignPreserved(data,palette,c.palette.length,c.priorityAnchors??[]),labels=assigned.labels;
 if((c.textureCleanup??'off')==='off'){
  const priorityAssignments=priorityDiagnostics(assigned,labels);
  return {labels,diagnostics:priorityAssignments?{priorityAssignments}:null};
 }
 // Pins reserve spool choices; they do not freeze every pixel of that color.
 // Use the source image to distinguish paint grain from actual drawn edges.
 const options={guideData:data,strength:c.textureCleanup,pixelSizeMm:c.pixel,protectedMask:assigned.protectedMask,labelConstraints:assigned.labelConstraints};
 const coherent=regularizeLabels(labels,width,height,palette,options);
 const cleaned=cleanupLabels(coherent.labels,width,height,palette,options);
 return {labels:cleaned.labels,diagnostics:{regularization:coherent.diagnostics,cleanup:cleaned.diagnostics,priorityAssignments:priorityDiagnostics(assigned,cleaned.labels)}};
}

export function optimizeArtworkPixels(data,width,height,c){
 const family=c.matchFamily??defaultMatchFamily,candidates=matchingCandidates(family,c.printer);
 if(!candidates.length)throw Error('This filament range has no supported colors. Choose another range.');
 const result=optimizeFilamentPalette(data,width,height,candidates,c.colorCount??c.palette.length,{lockedColors:c.lockedColors??[],vector:c.artworkGeometry==='vector'});
 const first=result.filaments[0];
 const base={...c,...result,colorCount:c.colorCount??c.palette.length,backing:c.backingLocked?c.backing:result.palette[0],backingFilament:c.backingLocked?c.backingFilament:first};
 const aligned=alignBackingMaterial(base,first.family);
 return {sourcePalette:result.sourcePalette,assignmentPalette:result.assignmentPalette,priorityAnchors:result.priorityAnchors??[],palette:result.palette,filaments:result.filaments,colorCount:base.colorCount,backing:aligned.backing,backingFilament:aligned.backingFilament,colorDiagnostics:result.diagnostics};
}

export function matchLegacyPalette(source,c){
 return {...matchOriginalColors(source,c.matchFamily??defaultMatchFamily,c),colorCount:c.colorCount??source.length,assignmentPalette:undefined,priorityAnchors:undefined,colorDiagnostics:undefined};
}
