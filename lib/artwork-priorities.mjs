// Oklab conversion follows Björn Ottosson's reference implementation:
// https://bottosson.github.io/posts/oklab/ (public domain / MIT).
const linear=Float64Array.from({length:256},(_,v)=>{
  const x=v/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;
});
const clampByte=v=>Math.max(0,Math.min(255,Math.round(v)));
const hexOf=key=>'#'+key.toString(16).padStart(6,'0');
const squared=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const chroma=c=>Math.hypot(c[1],c[2]);
const hue=c=>(Math.atan2(c[2],c[1])*180/Math.PI+360)%360;
const hueDifference=(a,b)=>Math.abs((a-b+540)%360-180);

/** Convert byte sRGB channels to Oklab [lightness, a, b]. */
export function rgbToOklab(r,g,b){
  r=linear[clampByte(r)];g=linear[clampByte(g)];b=linear[clampByte(b)];
  const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b);
  const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b);
  const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
  return [.2104542553*l+.793617785*m-.0040720468*s,
    1.9779984951*l-2.428592205*m+.4505937099*s,
    .0259040371*l+.7827717662*m-.808675766*s];
}

export function hexToOklab(hex){
  if(typeof hex!=='string'||!/^#[\da-f]{6}$/i.test(hex))throw Error('Colors must use six-digit #rrggbb values.');
  return rgbToOklab(parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16));
}

/**
 * Discover spatially supported colors, without recognizing objects. A bounded
 * analysis grid separates coherent areas from equally frequent isolated paint
 * flecks. It never changes the image or dictates the final print resolution.
 */
export function analyzeArtworkPriorities(rgba,width,height,options={}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||rgba?.length!==width*height*4)throw Error('Image dimensions must match the RGBA pixel data.');
  const maxDimension=Math.max(16,Math.min(256,Math.floor(options.maxDimension??192)));
  const scale=Math.min(1,maxDimension/Math.max(width,height));
  const gw=Math.max(1,Math.round(width*scale)),gh=Math.max(1,Math.round(height*scale)),length=gw*gh;
  const cells=new Array(length);let sampleCount=0,totalWeight=0;
  for(let y=0;y<height;y++){
    const gy=Math.min(gh-1,Math.floor(y*gh/height));
    for(let x=0;x<width;x++){
      const p=(y*width+x)*4;if(rgba[p+3]<128)continue;
      const index=gy*gw+Math.min(gw-1,Math.floor(x*gw/width)),weight=rgba[p+3]/255;
      const cell=cells[index]??(cells[index]={index,n:0,weight:0,r:0,g:0,b:0,key:0,best:Infinity});
      cell.n++;cell.weight+=weight;cell.r+=rgba[p]*weight;cell.g+=rgba[p+1]*weight;cell.b+=rgba[p+2]*weight;
      sampleCount++;totalWeight+=weight;
    }
  }
  if(!sampleCount)return {priorities:[],sampleCount:0,grid:{width:gw,height:gh,labels:new Int16Array(length).fill(-1)}};
  for(const cell of cells)if(cell){cell.r/=cell.weight;cell.g/=cell.weight;cell.b/=cell.weight;cell.lab=rgbToOklab(cell.r,cell.g,cell.b);}
  // Keep real source samples for every displayed / persisted source swatch.
  for(let y=0;y<height;y++){
    const gy=Math.min(gh-1,Math.floor(y*gh/height));
    for(let x=0;x<width;x++){
      const p=(y*width+x)*4;if(rgba[p+3]<128)continue;
      const cell=cells[gy*gw+Math.min(gw-1,Math.floor(x*gw/width))];
      const key=(rgba[p]<<16)|(rgba[p+1]<<8)|rgba[p+2];
      const d=(rgba[p]-cell.r)**2+(rgba[p+1]-cell.g)**2+(rgba[p+2]-cell.b)**2;
      if(d<cell.best||(d===cell.best&&key<cell.key)){cell.best=d;cell.key=key;}
    }
  }
  // In an indexed illustration the mean at an edge is not a paint color.
  // Cluster by the measured swatch there, just as in the printed regions.
  if(options.indexed)for(const cell of cells)if(cell)cell.lab=hexToOklab(hexOf(cell.key));
  const parent=Int32Array.from({length},(_,i)=>i),stats=cells.map(cell=>{
    if(!cell)return null;
    const c=chroma(cell.lab),hueWeight=c>=.035?cell.weight:0;
    return {size:1,weight:cell.weight,mean:[...cell.lab],square:cell.lab.reduce((s,v)=>s+v*v,0)*cell.weight,
      min:[...cell.lab],max:[...cell.lab],hueWeight,hueX:hueWeight?cell.lab[1]/c*hueWeight:0,
      hueY:hueWeight?cell.lab[2]/c*hueWeight:0,hueRadius:0};
  });
  const find=i=>{let root=i;while(parent[root]!==root)root=parent[root];while(parent[i]!==i){const next=parent[i];parent[i]=root;i=next;}return root;};
  const edges=[];
  for(let i=0;i<length;i++)if(cells[i]){
    if(i%gw+1<gw&&cells[i+1])edges.push({a:i,b:i+1,d:squared(cells[i].lab,cells[i+1].lab)});
    if(i+gw<length&&cells[i+gw])edges.push({a:i,b:i+gw,d:squared(cells[i].lab,cells[i+gw].lab)});
  }
  edges.sort((a,b)=>a.d-b.d||a.a-b.a||a.b-b.b);
  for(const edge of edges){
    if(edge.d>.10**2)break;
    let a=find(edge.a),b=find(edge.b);if(a===b)continue;
    const left=stats[a],right=stats[b];
    if(squared(left.mean,right.mean)>.10**2)continue;
    const lc=chroma(left.mean),rc=chroma(right.mean);
    if(Math.min(lc,rc)<.025&&Math.max(lc,rc)>.04)continue;
    if(lc>=.035&&rc>=.035&&hueDifference(hue(left.mean),hue(right.mean))>18)continue;
    const hueWeight=left.hueWeight+right.hueWeight,hueX=left.hueX+right.hueX,hueY=left.hueY+right.hueY;
    const center=hue([0,hueX,hueY]);
    const hueRadius=Math.max(left.hueWeight?left.hueRadius+hueDifference(hue([0,left.hueX,left.hueY]),center):0,
      right.hueWeight?right.hueRadius+hueDifference(hue([0,right.hueX,right.hueY]),center):0);
    if(hueRadius>18)continue;
    const weight=left.weight+right.weight,mean=left.mean.map((v,k)=>(v*left.weight+right.mean[k]*right.weight)/weight);
    const square=left.square+right.square,variance=Math.max(0,square/weight-mean.reduce((s,v)=>s+v*v,0));
    const min=left.min.map((v,k)=>Math.min(v,right.min[k])),max=left.max.map((v,k)=>Math.max(v,right.max[k]));
    // Variance and total range bounds prevent a smooth chain from joining two
    // unrelated hues merely because each neighboring step is small.
    if(variance>.05**2||max[0]-min[0]>.22||max[1]-min[1]>.15||max[2]-min[2]>.15)continue;
    if(a>b)[a,b]=[b,a];
    parent[b]=a;stats[a]={size:left.size+right.size,weight,mean,square,min,max,hueWeight,hueX,hueY,hueRadius};
  }
  const regions=new Map();
  for(let i=0;i<length;i++)if(cells[i]){
    const root=find(i),region=regions.get(root)??{root,...stats[root],members:[],inside:0,boundary:0,contrast:0};
    region.members.push(i);regions.set(root,region);
  }
  for(const edge of edges){
    const a=find(edge.a),b=find(edge.b);
    if(a===b)regions.get(a).inside+=2;
    else for(const root of [a,b]){const region=regions.get(root);region.boundary++;region.contrast+=Math.sqrt(edge.d);}
  }
  const visibleCells=cells.filter(Boolean).length;
  const minimumCells=Math.max(3,Math.ceil(visibleCells*.00012));
  const eligible=[];
  for(const region of regions.values()){
    if(region.size<minimumCells)continue;
    region.coherence=region.inside/Math.max(1,region.inside+region.boundary);
    if(region.coherence<.4)continue;
    region.contrast/=Math.max(1,region.boundary);
    region.chroma=chroma(region.mean);region.hue=hue(region.mean);
    region.representative=region.members.reduce((best,i)=>!best||squared(cells[i].lab,region.mean)<squared(best.lab,region.mean)?cells[i]:best,null);
    eligible.push(region);
  }
  eligible.sort((a,b)=>b.weight-a.weight||a.root-b.root);
  const colors=[];
  for(const region of eligible){
    let nearest=null,best=.065**2;
    for(const color of colors){
      if((region.chroma>=.035)!==(color.chroma>=.035)&&Math.max(region.chroma,color.chroma)>.06)continue;
      if(region.chroma>=.035&&color.chroma>=.035&&hueDifference(region.hue,color.hue)>18)continue;
      const d=squared(region.mean,color.mean);if(d<best){nearest=color;best=d;}
    }
    if(!nearest){
      colors.push({mean:[...region.mean],chroma:region.chroma,hue:region.hue,weight:region.weight,
        regions:[region],largest:region.weight,coherence:region.coherence*region.weight,contrast:region.contrast*region.weight,
        min:[...region.min],max:[...region.max]});
    }else{
      const weight=nearest.weight+region.weight;
      nearest.mean=nearest.mean.map((v,k)=>(v*nearest.weight+region.mean[k]*region.weight)/weight);
      nearest.weight=weight;nearest.chroma=chroma(nearest.mean);nearest.hue=hue(nearest.mean);
      nearest.regions.push(region);nearest.largest=Math.max(nearest.largest,region.weight);
      nearest.coherence+=region.coherence*region.weight;nearest.contrast+=region.contrast*region.weight;
      nearest.min=nearest.min.map((v,k)=>Math.min(v,region.min[k]));nearest.max=nearest.max.map((v,k)=>Math.max(v,region.max[k]));
    }
  }
  for(const color of colors){
    color.coherence/=color.weight;color.contrast/=color.weight;
    color.fraction=color.weight/totalWeight;
    color.priority=Math.sqrt(color.fraction)*(.55+.45*color.coherence)*(.9+Math.min(.6,color.contrast/.2))*(.9+Math.min(.35,color.chroma/.25));
    color.representative=color.regions.reduce((best,region)=>!best||squared(region.representative.lab,color.mean)<squared(best.lab,color.mean)?region.representative:best,null);
  }
  colors.sort((a,b)=>b.priority-a.priority||a.representative.key-b.representative.key);
  const families=[],ordered=[];
  for(const color of colors){
    let family=null,best=Infinity;
    for(const f of families){
      if((color.chroma>=.035)!==(f.chroma>=.035))continue;
      const difference=color.chroma>=.035?hueDifference(color.hue,f.hue):Math.abs(color.mean[0]-f.mean[0])*150;
      if(difference<=26&&difference<best){family=f;best=difference;}
    }
    if(!family){family={id:`family-${families.length}`,mean:[...color.mean],chroma:color.chroma,hue:color.hue};families.push(family);color.tier='main';}
    else{
      // A large pale cyan area and a saturated green area are both principal
      // paint colors, even when their hues share a broad family. Only small or
      // closely related variations are deferred as shade refinements.
      const distinctChroma=Math.abs(color.chroma-family.chroma)>=.05;
      const distinctTone=Math.abs(color.mean[0]-family.mean[0])>=.22;
      color.tier=(color.fraction>=.012&&squared(color.mean,family.mean)>=.055**2)||
        (color.fraction>=.002&&distinctChroma)||(color.fraction>=.005&&distinctTone)?'main':'shade';
    }
    color.familyId=family.id;ordered.push(color);
  }
  ordered.sort((a,b)=>Number(b.tier==='main')-Number(a.tier==='main')||b.priority-a.priority||a.representative.key-b.representative.key);
  const selected=ordered.slice(0,32),labels=new Int16Array(length).fill(-1);
  const priorities=selected.map((color,index)=>{
    for(const region of color.regions)for(const cell of region.members)labels[cell]=index;
    const representative=color.representative,sourceColor=hexOf(representative.key),sourceLab=hexToOklab(sourceColor);
    const supportColors=[...new Set([sourceColor,...color.regions.slice(0,3).map(region=>hexOf(region.representative.key))])].slice(0,3);
    const supportLabs=supportColors.map(hexToOklab),supportChroma=supportLabs.map(chroma);
    const chromas=color.regions.flatMap(region=>region.members.map(i=>chroma(cells[i].lab)));
    const spread=color.regions.reduce((sum,region)=>sum+Math.max(0,region.square/region.weight-region.mean.reduce((s,v)=>s+v*v,0))*region.weight,0)/color.weight;
    return {id:`priority-${index}`,familyId:color.familyId,tier:color.tier,sourceColor,sourceLab,
      meanLab:color.mean,hue:color.hue,chroma:color.chroma,weight:color.weight,fraction:color.fraction,
      coherentFraction:color.fraction*color.coherence,largestRegionFraction:color.largest/totalWeight,regionCount:color.regions.length,
      priority:color.priority,tolerance:Math.max(.07,Math.min(.14,2*Math.sqrt(spread)+.035)),hueTolerance:22,
      lightnessRange:[Math.max(0,Math.min(...supportLabs.map(c=>c[0]),color.min[0])-.025),Math.min(1,Math.max(...supportLabs.map(c=>c[0]),color.max[0])+.025)],
      chromaRange:[Math.max(0,Math.min(...supportChroma,...chromas)-.02),Math.min(.5,Math.max(...supportChroma,...chromas)+.02)],supportColors};
  });
  return {priorities,sampleCount,grid:{width:gw,height:gh,labels}};
}
