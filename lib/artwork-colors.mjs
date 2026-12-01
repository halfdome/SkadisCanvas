import {matchingCandidates,matchOriginalColors,alignBackingMaterial,defaultMatchFamily} from './filaments.mjs';
import {optimizeFilamentPalette,hexToOklab,rgbToOklab,colorDistanceSq} from './filament-optimizer.mjs';
import {simplifyArtwork,regularizeLabels,cleanupLabels} from './print-simplification.mjs';

export const preservesArtwork=c=>c.colorMethod==='preserve';
export const displaySourcePalette=c=>c.sourcePalette?.length===c.palette.length?c.sourcePalette:c.palette;
export const assignmentPalette=c=>c.assignmentPalette?.length===c.palette.length?c.assignmentPalette:displaySourcePalette(c);

// Initial assignment anchors remain frozen when a user edits a filament swatch.
export function quantizePreserved(data,palette,background=palette.length){
 const colors=palette.map(hexToOklab),labels=new Uint8Array(data.length/4),cache=new Map();
 for(let i=0;i<labels.length;i++){
  const p=i*4;
  if(data[p+3]<128){labels[i]=background;continue;}
  const key=(data[p]<<16)|(data[p+1]<<8)|data[p+2];
  let index=cache.get(key);
  if(index===undefined){
   const target=rgbToOklab(data[p],data[p+1],data[p+2]);let best=Infinity;index=0;
   for(let j=0;j<colors.length;j++){const distance=colorDistanceSq(target,colors[j]);if(distance<best){best=distance;index=j;}}
   // Bound memory for large photographs without approximating color decisions.
   if(cache.size<131072)cache.set(key,index);
  }
  labels[i]=index;
 }
 return labels;
}

export function prepareArtworkPixels(data,width,height,c){
 if(!preservesArtwork(c)||(c.textureCleanup??'off')==='off')return data;
 return simplifyArtwork(data,width,height,{strength:c.textureCleanup,pixelSizeMm:c.pixel});
}

export function mapPreparedPixels(data,width,height,c){
 const palette=assignmentPalette(c),labels=quantizePreserved(data,palette,c.palette.length);
 if((c.textureCleanup??'off')==='off')return {labels,diagnostics:null};
 // Pins reserve spool choices; they do not freeze every pixel of that color.
 // Use the source image to distinguish paint grain from actual drawn edges.
 const options={guideData:data,strength:c.textureCleanup,pixelSizeMm:c.pixel};
 const coherent=regularizeLabels(labels,width,height,palette,options);
 const cleaned=cleanupLabels(coherent.labels,width,height,palette,options);
 return {labels:cleaned.labels,diagnostics:{regularization:coherent.diagnostics,cleanup:cleaned.diagnostics}};
}

export function optimizeArtworkPixels(data,width,height,c){
 const family=c.matchFamily??defaultMatchFamily,candidates=matchingCandidates(family,c.printer);
 if(!candidates.length)throw Error('This filament range has no supported colors. Choose another range.');
 const result=optimizeFilamentPalette(data,width,height,candidates,c.colorCount??c.palette.length,{lockedColors:c.lockedColors??[]});
 const first=result.filaments[0];
 const base={...c,...result,colorCount:c.colorCount??c.palette.length,backing:c.backingLocked?c.backing:result.palette[0],backingFilament:c.backingLocked?c.backingFilament:first};
 const aligned=alignBackingMaterial(base,first.family);
 return {sourcePalette:result.sourcePalette,assignmentPalette:result.assignmentPalette,palette:result.palette,filaments:result.filaments,colorCount:base.colorCount,backing:aligned.backing,backingFilament:aligned.backingFilament,colorDiagnostics:result.diagnostics};
}

export function matchLegacyPalette(source,c){
 return {...matchOriginalColors(source,c.matchFamily??defaultMatchFamily,c),colorCount:c.colorCount??source.length,assignmentPalette:undefined,colorDiagnostics:undefined};
}
