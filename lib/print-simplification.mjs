import {rgbToOklab,hexToOklab,colorDistanceSq} from './filament-optimizer.mjs';

const strengths={off:0,light:1,balanced:2,moderate:2};
const strengthValue=value=>{
  const strength=typeof value==='string'?strengths[value]:value;
  if(!Number.isFinite(strength)||strength<0||strength>2)throw Error('Choose off, light, or balanced simplification.');
  return strength;
};
const checkDimensions=(data,width,height,channels)=>{
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||data?.length!==width*height*channels)throw Error('Image dimensions do not match its pixel data.');
};
const checkMask=(mask,length)=>{
  if(mask!==undefined&&mask!==null&&mask.length!==length)throw Error('The protected-region mask must match the image dimensions.');
};
const checkPalette=palette=>{
  if(!Array.isArray(palette)||!palette.length||palette.length>255||palette.some(hex=>!/^#[0-9a-f]{6}$/i.test(hex)))throw Error('Cleanup needs a valid frozen color palette.');
};
const protectedLabelSet=(values,count)=>{
  const result=new Set(values??[]);
  if([...result].some(v=>!Number.isInteger(v)||v<0||v>=count))throw Error('Protected labels must identify colors in the frozen palette.');
  return result;
};
const checkLabelConstraints=(constraints,length,count)=>{
 if(!constraints)return null;
 const {groups,allowed}=constraints;
 if(count>32||groups?.length!==length||!allowed?.length||allowed.length>256)throw Error('Label constraints must match the image and use at most 32 palette slots.');
 const validBits=2**count-1;
 for(const mask of allowed)if(!Number.isInteger(mask)||mask<0||mask>0xffffffff||(mask&~validBits)!==0)throw Error('Label constraints contain invalid palette slots.');
 for(const group of groups)if(!Number.isInteger(group)||group<0||group>=allowed.length)throw Error('Label constraint groups must identify an allowed-label mask.');
 return {groups,allowed};
};
const guideLabPixels=(data,n)=>{
  const labs=new Float32Array(n*3);
  for(let i=0;i<n;i++)if(data[i*4+3]>=128)labs.set(rgbToOklab(data[i*4],data[i*4+1],data[i*4+2]),i*3);
  return labs;
};
const labDistanceSq=(a,b)=>{
  const dl=a[0]-b[0],da=a[1]-b[1],db=a[2]-b[2];
  return dl*dl+da*da+db*db;
};

/**
 * Smooth nearby, similar paint shades before assigning filament labels.
 *
 * This is a bounded bilateral filter, not object recognition. Strong color
 * edges, transparency, and explicit protected pixels are retained. It cannot
 * identify every meaningful low-contrast mark; use off or a protection mask
 * when those marks must remain exact. Run once on the complete artwork rather
 * than independently on adjacent tiles. No input array is mutated.
 *
 * strength: off | light | balanced (or 0..2; moderate aliases balanced).
 * The radius is in sampled pixels;
 * min-feature dimensions in millimeters belong to cleanupLabels below.
 */
export function simplifyArtwork(data,width,height,{strength='light',protectedMask}={}){
  checkDimensions(data,width,height,4);
  checkMask(protectedMask,width*height);
  const amount=strengthValue(strength),out=new Uint8ClampedArray(data);
  if(!amount)return out;
  const n=width*height,L=new Float32Array(n),A=new Float32Array(n),B=new Float32Array(n),chroma=new Float32Array(n);
  for(let i=0;i<n;i++){
    if(data[i*4+3]<128)continue;
    const lab=rgbToOklab(data[i*4],data[i*4+1],data[i*4+2]);
    L[i]=lab[0];A[i]=lab[1];B[i]=lab[2];chroma[i]=Math.hypot(lab[1],lab[2]);
  }
  const radius=amount>1?2:1,sigma=.019+.011*amount,cutoff=2.25*sigma,cutoffSq=cutoff*cutoff;
  const weights=new Float32Array(512);
  for(let i=0;i<weights.length;i++)weights[i]=Math.exp(-.5*i/511*cutoffSq/(sigma*sigma));
  const offsets=[];
  for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
    if(!dx&&!dy)continue;
    offsets.push({dx,dy,weight:Math.exp(-(dx*dx+dy*dy)/(2*(radius*.8)**2))});
  }
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x,p=i*4;
    if(data[p+3]<128||protectedMask?.[i])continue;
    let total=2,r=data[p]*2,g=data[p+1]*2,b=data[p+2]*2;
    for(const offset of offsets){
      const xx=x+offset.dx,yy=y+offset.dy;
      if(xx<0||xx>=width||yy<0||yy>=height)continue;
      const j=yy*width+xx,q=j*4;
      if(data[q+3]<128)continue;
      const dl=L[i]-L[j],da=A[i]-A[j],db=B[i]-B[j],d2=dl*dl+da*da+db*db;
      if(d2>cutoffSq)continue;
      // Do not blend distinct chromatic hues merely because both are pale.
      if(chroma[i]>.03&&chroma[j]>.03&&A[i]*A[j]+B[i]*B[j]<.70710678*chroma[i]*chroma[j])continue;
      const weight=offset.weight*weights[Math.min(511,Math.round(d2/cutoffSq*511))]*data[q+3]/255;
      total+=weight;r+=data[q]*weight;g+=data[q+1]*weight;b+=data[q+2]*weight;
    }
    out[p]=r/total;out[p+1]=g/total;out[p+2]=b/total;
    // Keep alpha byte-for-byte: smoothing never fills a transparent cutout.
  }
  return out;
}

/**
 * Encourage coherent labels only where the source image has weak color edges.
 *
 * A tiny RGB fluctuation can cross a quantization threshold between two very
 * different filament swatches. Source-guided pair costs remove that speckle
 * without treating the large filament difference as a real drawn edge.
 *
 * Each pixel may choose only its original label or an ORIGINAL four-neighbor
 * label. Thus additional passes cannot spread a boundary beyond one sample
 * cell. Red/black updates monotonically reduce a fixed unary + pairwise cost;
 * no random choices, per-tile operations, or new colors are introduced.
 * Optional labelConstraints map each pixel to a group with a 32-bit allowed
 * palette-slot mask. They permit shade cleanup within a frozen source family.
 */
export function regularizeLabels(labels,width,height,palette,{
  guideData,strength='light',pixelSizeMm=1,protectedMask,protectedLabels,labelConstraints,
}={}){
  checkDimensions(labels,width,height,1);checkDimensions(guideData,width,height,4);
  checkMask(protectedMask,labels.length);checkPalette(palette);
  if(!Number.isFinite(pixelSizeMm)||pixelSizeMm<=0)throw Error('Print feature dimensions must be finite and positive.');
  const protectedSet=protectedLabelSet(protectedLabels,palette.length),constraints=checkLabelConstraints(labelConstraints,labels.length,palette.length),amount=strengthValue(strength),out=new Uint8Array(labels);
  const diagnostics={iterations:0,changedPixels:0,reassignments:0,energyReduction:0,maxBoundaryShiftMm:pixelSizeMm};
  if(!amount)return {labels:out,diagnostics};
  const n=labels.length,labs=guideLabPixels(guideData,n),colors=palette.map(hexToOklab),right=new Float32Array(n),down=new Float32Array(n);
  const sigma=.03+.02*amount,lambda=.001+.0025*amount;
  const edgeWeight=(i,j)=>{
    if(guideData[i*4+3]<128||guideData[j*4+3]<128||labels[i]>=palette.length||labels[j]>=palette.length)return 0;
    const p=i*3,q=j*3,dl=labs[p]-labs[q],da=labs[p+1]-labs[q+1],db=labs[p+2]-labs[q+2],d2=dl*dl+da*da+db*db;
    if(d2>(2.5*sigma)**2)return 0;
    const c1=labs[p+1]**2+labs[p+2]**2,c2=labs[q+1]**2+labs[q+2]**2;
    if(c1>.03**2&&c2>.03**2&&labs[p+1]*labs[q+1]+labs[p+2]*labs[q+2]<.70710678*Math.sqrt(c1*c2))return 0;
    return Math.exp(-d2/(2*sigma*sigma));
  };
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const i=y*width+x;
    if(x+1<width)right[i]=edgeWeight(i,i+1);
    if(y+1<height)down[i]=edgeWeight(i,i+width);
  }
  const neighbors=new Int32Array(4),weights=new Float32Array(4),candidates=new Uint8Array(5),target=[0,0,0];
  const passes=amount>1?2:1;
  for(let pass=0;pass<passes;pass++){
    let passChanges=0;
    for(let parity=0;parity<2;parity++)for(let y=0;y<height;y++)for(let x=(parity+y)%2;x<width;x+=2){
      const i=y*width+x,original=labels[i];
      if(original>=palette.length||guideData[i*4+3]<128||protectedMask?.[i]||protectedSet.has(original))continue;
      let neighborCount=0;
      if(x>0){neighbors[neighborCount]=i-1;weights[neighborCount++]=right[i-1];}
      if(x+1<width){neighbors[neighborCount]=i+1;weights[neighborCount++]=right[i];}
      if(y>0){neighbors[neighborCount]=i-width;weights[neighborCount++]=down[i-width];}
      if(y+1<height){neighbors[neighborCount]=i+width;weights[neighborCount++]=down[i];}
      let candidateCount=1;candidates[0]=original;
      for(let j=0;j<neighborCount;j++){
        const label=labels[neighbors[j]];
        if(label>=palette.length||weights[j]===0)continue;
        if(constraints&&!(constraints.allowed[constraints.groups[i]]&(1<<label)))continue;
        let duplicate=false;for(let k=0;k<candidateCount;k++)if(candidates[k]===label){duplicate=true;break;}
        if(!duplicate)candidates[candidateCount++]=label;
      }
      if(candidateCount<2)continue;
      const p=i*3;target[0]=labs[p];target[1]=labs[p+1];target[2]=labs[p+2];
      const current=out[i];let best=current,bestCost=colorDistanceSq(target,colors[current]);
      for(let j=0;j<neighborCount;j++)if(out[neighbors[j]]!==current)bestCost+=lambda*weights[j];
      const currentCost=bestCost;
      for(let k=0;k<candidateCount;k++){
        const label=candidates[k];if(label===current)continue;
        let cost=colorDistanceSq(target,colors[label]);
        for(let j=0;j<neighborCount;j++)if(out[neighbors[j]]!==label)cost+=lambda*weights[j];
        if(cost<bestCost-1e-12){best=label;bestCost=cost;}
      }
      if(best!==current){out[i]=best;passChanges++;diagnostics.reassignments++;diagnostics.energyReduction+=currentCost-bestCost;}
    }
    diagnostics.iterations++;
    if(!passChanges)break;
  }
  for(let i=0;i<n;i++)if(out[i]!==labels[i])diagnostics.changedPixels++;
  return {labels:out,diagnostics};
}

/**
 * Remove only compact, low-contrast label islands below a physical area limit.
 *
 * palette is the frozen assignment/source palette, not an editable filament
 * display palette. This keeps manual recoloring from reshaping the artwork.
 * Labels outside palette.length are background and are never filled/merged.
 * minFeatureMm is a conservative cleanup footprint, not a guarantee that a
 * nozzle can print all remaining shapes. A square smaller than this side is
 * eligible; contrast, shape and protectedMask can still retain it.
 * A constrained component may merge only into a label allowed at every pixel.
 */
export function cleanupLabels(labels,width,height,palette,{
  strength='light',pixelSizeMm=1,minFeatureMm=1.2,protectedMask,protectedLabels,maxColorDistance,guideData,labelConstraints,
}={}){
  checkDimensions(labels,width,height,1);
  checkMask(protectedMask,labels.length);
  const amount=strengthValue(strength);
  if(!Number.isFinite(pixelSizeMm)||pixelSizeMm<=0||!Number.isFinite(minFeatureMm)||minFeatureMm<0)throw Error('Print feature dimensions must be finite and positive.');
  checkPalette(palette);
  const protectedSet=protectedLabelSet(protectedLabels,palette.length),constraints=checkLabelConstraints(labelConstraints,labels.length,palette.length);
  if(guideData)checkDimensions(guideData,width,height,4);
  const distanceLimit=maxColorDistance??(.035+.01*amount);
  if(!Number.isFinite(distanceLimit)||distanceLimit<0)throw Error('The cleanup color-distance limit must be finite and nonnegative.');
  const out=new Uint8Array(labels),diagnostics={analysisPerformed:false,components:0,eligibleComponents:0,mergedComponents:0,changedPixels:0,protectedComponents:0,preservedContrast:0,preservedShape:0};
  // Strictly smaller than the footprint; a pixel already wider than the
  // threshold is not made "unprintable" by a coarse analysis raster.
  const maxArea=Math.max(0,Math.min(64,Math.ceil((minFeatureMm/pixelSizeMm)**2)-1));
  diagnostics.maxIslandPixels=maxArea;
  if(!amount||maxArea<1){diagnostics.skippedReason=!amount?'off':'sampling-coarser-than-cleanup-footprint';return {labels:out,diagnostics};}
  diagnostics.analysisPerformed=true;
  const labs=palette.map(hexToOklab),n=labels.length,seen=new Uint8Array(n),queue=new Int32Array(n),counts=new Uint32Array(palette.length);
  const guide=guideData?guideLabPixels(guideData,n):null;
  const distanceLimitSq=distanceLimit*distanceLimit;
  for(let start=0;start<n;start++){
    if(seen[start])continue;
    const label=labels[start];seen[start]=1;
    if(label>=palette.length)continue;
    let head=0,tail=1,minX=width,maxX=-1,minY=height,maxY=-1,touchesBoundary=false,protectedRegion=protectedSet.has(label),perimeter=0;
    queue[0]=start;counts.fill(0);
    while(head<tail){
      const i=queue[head++],x=i%width,y=Math.floor(i/width);
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      if(protectedMask?.[i])protectedRegion=true;
      if(x===0||x===width-1||y===0||y===height-1)touchesBoundary=true;
      const visit=j=>{
        const neighbor=labels[j];
        if(neighbor===label){if(!seen[j]){seen[j]=1;queue[tail++]=j;}}
        else{perimeter++;if(neighbor<palette.length)counts[neighbor]++;else touchesBoundary=true;}
      };
      if(x>0)visit(i-1);if(x<width-1)visit(i+1);if(y>0)visit(i-width);if(y<height-1)visit(i+width);
    }
    diagnostics.components++;
    if(tail>maxArea)continue;
    diagnostics.eligibleComponents++;
    if(protectedRegion){diagnostics.protectedComponents++;continue;}
    const boxW=maxX-minX+1,boxH=maxY-minY+1;
    if(touchesBoundary||(tail>=3&&Math.max(boxW,boxH)>2*Math.min(boxW,boxH))||tail/(boxW*boxH)<.5){diagnostics.preservedShape++;continue;}
    const sourceMean=[0,0,0],neighborMeans=guide?palette.map(()=>[0,0,0]):null;
    if(guide){
      for(let k=0;k<tail;k++){
        const i=queue[k],x=i%width,y=Math.floor(i/width);
        for(let c=0;c<3;c++)sourceMean[c]+=guide[i*3+c]/tail;
        const add=j=>{const other=labels[j];if(other!==label&&other<palette.length)for(let c=0;c<3;c++)neighborMeans[other][c]+=guide[j*3+c]/counts[other];};
        if(x>0)add(i-1);if(x+1<width)add(i+1);if(y>0)add(i-width);if(y+1<height)add(i+width);
      }
    }
    let target=-1,bestContacts=0,bestDistance=Infinity;
    for(let j=0;j<counts.length;j++){
      if(!counts[j])continue;
      if(constraints){
        let permitted=true;
        for(let k=0;k<tail;k++)if(!(constraints.allowed[constraints.groups[queue[k]]]&(1<<j))){permitted=false;break;}
        if(!permitted)continue;
      }
      const distance=guide?labDistanceSq(sourceMean,neighborMeans[j]):labDistanceSq(labs[label],labs[j]);
      if(distance>distanceLimitSq)continue;
      if(counts[j]>bestContacts||(counts[j]===bestContacts&&distance<bestDistance)){
        target=j;bestContacts=counts[j];bestDistance=distance;
      }
    }
    // Require a clear surrounding region; avoid bridging a boundary or junction.
    if(target<0||bestContacts/perimeter<.75){diagnostics.preservedContrast++;continue;}
    for(let j=0;j<tail;j++)out[queue[j]]=target;
    diagnostics.mergedComponents++;diagnostics.changedPixels+=tail;
  }
  return {labels:out,diagnostics};
}
