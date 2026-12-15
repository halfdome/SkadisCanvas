import {MAX_COLORS} from './palette.mjs';
import {rgbToOklab,hexToOklab,analyzeArtworkPriorities} from './artwork-priorities.mjs';
export {rgbToOklab,hexToOklab,analyzeArtworkPriorities} from './artwork-priorities.mjs';
const hexOf=key=>'#'+key.toString(16).padStart(6,'0');
const validHex=value=>typeof value==='string'&&/^#[\da-f]{6}$/i.test(value);
const squared=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;
const chroma=c=>Math.hypot(c[1],c[2]);
const hue=c=>(Math.atan2(c[2],c[1])*180/Math.PI+360)%360;
const hueDifference=(a,b)=>Math.abs((a-b+540)%360-180);
const EPSILON=1e-12;

/** The same directed matching cost is used for palette selection and labeling. */
export function colorDistanceSq(target,candidate){
  const dl=target[0]-candidate[0],da=target[1]-candidate[1],db=target[2]-candidate[2];
  const tc=target[1]**2+target[2]**2,cc=candidate[1]**2+candidate[2]**2;
  let result=1.15*dl*dl+da*da+db*db;
  // Keep source color strength, rather than automatically preferring a pale
  // filament whose lightness happens to be closer. This is symmetric: pastel
  // artwork is also protected from unnecessarily vivid filament substitutions.
  result+=1.5*(Math.sqrt(tc)-Math.sqrt(cc))**2;
  // A strong source hue should not cheaply disappear into a distant hue or a
  // neutral. These penalties are deliberately inactive for near-neutral input.
  if(tc>.035**2&&cc>.025**2){
    const dot=target[1]*candidate[1]+target[2]*candidate[2];
    // Preserve hue even when a different hue offers a closer lightness. The
    // old wide-angle penalty allowed yellow and yellow-green to trade places.
    result+=3*Math.max(0,Math.sqrt(tc*cc)-dot);
  }
  if(tc>.06**2&&cc<.035**2)result+=.35*tc*(1-cc/.035**2);
  // The inverse matters too: neutral ink/paper must not acquire an unrelated
  // brown or blue cast just because that filament has a closer lightness.
  if(tc<.03**2&&cc>.035**2)result+=.06*(1-tc/.03**2)*Math.min(1,(Math.sqrt(cc)-.035)/.015);
  return result;
}

// Four bits per RGB channel bound optimization memory independently of image
// size. A second pass keeps an actual source pixel as each bin's representative.
function histogram(rgba){
  const bins=new Array(4096);
  let sampleCount=0,totalWeight=0;
  for(let i=0;i<rgba.length;i+=4){
    if(rgba[i+3]<128)continue;
    const r=rgba[i],g=rgba[i+1],b=rgba[i+2],weight=rgba[i+3]/255;
    const index=((r>>4)<<8)|((g>>4)<<4)|(b>>4);
    const bin=bins[index]??(bins[index]={index,n:0,weight:0,r:0,g:0,b:0,best:Infinity,key:0});
    bin.n++;bin.weight+=weight;bin.r+=r*weight;bin.g+=g*weight;bin.b+=b*weight;
    sampleCount++;totalWeight+=weight;
  }
  if(!sampleCount)throw Error('Image has no visible pixels.');
  const points=bins.filter(Boolean);
  for(const p of points){p.r/=p.weight;p.g/=p.weight;p.b/=p.weight;}
  for(let i=0;i<rgba.length;i+=4){
    if(rgba[i+3]<128)continue;
    const r=rgba[i],g=rgba[i+1],b=rgba[i+2],key=(r<<16)|(g<<8)|b;
    const p=bins[((r>>4)<<8)|((g>>4)<<4)|(b>>4)];
    const d=(r-p.r)**2+(g-p.g)**2+(b-p.b)**2;
    if(d<p.best-EPSILON||(Math.abs(d-p.best)<=EPSILON&&key<p.key)){p.best=d;p.key=key;}
  }
  for(const p of points){
    p.lab=rgbToOklab(p.r,p.g,p.b);p.hex=hexOf(p.key);p.chroma=chroma(p.lab);p.hue=hue(p.lab);
  }
  return {points,sampleCount,totalWeight};
}

function supportedGroups(points,totalWeight,minimumFraction){
  const hueBins=new Float64Array(72);
  const colorful=[];
  for(let i=0;i<points.length;i++){
    const p=points[i];
    if(p.chroma<.035||p.lab[0]<.12||p.lab[0]>.96)continue;
    colorful.push(i);
    hueBins[Math.floor(p.hue/5)%72]+=p.weight*Math.min(2,p.chroma/.08);
  }
  const smoothed=Float64Array.from(hueBins,(_,i)=>{
    let sum=0;for(let d=-2;d<=2;d++)sum+=hueBins[(i+d+72)%72]*(3-Math.abs(d));return sum;
  });
  const peaks=[];
  for(let i=0;i<72;i++)if(smoothed[i]>0&&smoothed[i]>=smoothed[(i+71)%72]&&smoothed[i]>smoothed[(i+1)%72])peaks.push(i);
  peaks.sort((a,b)=>smoothed[b]-smoothed[a]||a-b);
  const centers=[];
  for(const peak of peaks)if(centers.every(h=>hueDifference(h,peak*5+2.5)>=35)&&centers.length<8)centers.push(peak*5+2.5);
  if(!centers.length&&colorful.length)centers.push(points[colorful[0]].hue);
  const groups=centers.map(h=>({kind:'hue',hue:h,members:[]}));
  for(const i of colorful){
    const p=points[i];let best=Infinity,index=-1;
    centers.forEach((h,j)=>{const d=hueDifference(p.hue,h);if(d<best){best=d;index=j;}});
    if(best<=50)groups[index].members.push(i);
  }
  groups.push({kind:'dark',members:[]},{kind:'light',members:[]});
  for(let i=0;i<points.length;i++){
    const p=points[i];
    // Scanned/photographed ink often appears dark gray rather than absolute
    // black. Its neutral character still deserves protection from brown/blue.
    if(p.chroma<=.03&&p.lab[0]<=.42)groups[groups.length-2].members.push(i);
    if(p.chroma<=.035&&p.lab[0]>=.86)groups[groups.length-1].members.push(i);
  }
  return groups.map(group=>{
    group.weight=0;group.n=0;group.mean=[0,0,0];let representative=null;
    for(const i of group.members){
      const p=points[i];group.weight+=p.weight;group.n+=p.n;
      for(let k=0;k<3;k++)group.mean[k]+=p.lab[k]*p.weight;
      if(!representative||p.weight>representative.weight)representative=p;
    }
    if(group.weight)for(let k=0;k<3;k++)group.mean[k]/=group.weight;
    if(group.kind==='hue')group.hue=hue(group.mean);
    group.sourceColor=representative?.hex;
    group.priority=Math.sqrt(group.weight/totalWeight)*(group.kind==='hue'?.5+Math.min(1,chroma(group.mean)/.12):1);
    return group;
  }).filter(group=>group.n>=4&&group.weight/totalWeight>=minimumFraction)
    .sort((a,b)=>b.priority-a.priority||a.kind.localeCompare(b.kind)||(a.hue??0)-(b.hue??0));
}

function candidateCoverage(candidate,groups){
  let mask=0,closest=-1,best=Infinity;
  groups.forEach((group,i)=>{
    if(group.kind==='hue'){
      const d=hueDifference(candidate.hue,group.hue);
      if(candidate.chroma>=Math.min(.035,chroma(group.mean)*.5)&&
        Math.abs(candidate.lab[0]-group.mean[0])<=.22&&d<=22&&d<best){closest=i;best=d;}
    }else if(candidate.chroma<=Math.max(.015,chroma(group.mean)*.8+.005)&&
      (group.kind==='dark'?candidate.lab[0]<=Math.min(.52,group.mean[0]+.18):candidate.lab[0]>=Math.max(.78,group.mean[0]-.08)))mask|=1<<i;
  });
  // A single swatch cannot count as two distinct source hue groups.
  if(closest>=0)mask|=1<<closest;
  return mask;
}

function assignments(selected,distances,points){
  const first=new Float64Array(points.length).fill(Infinity),second=new Float64Array(points.length).fill(Infinity);
  const owners=new Int16Array(points.length).fill(-1);
  let error=0;
  for(let i=0;i<points.length;i++){
    for(const c of selected){
      const d=distances[c][i];
      if(d<first[i]){second[i]=first[i];first[i]=d;owners[i]=c;}
      else if(d<second[i])second[i]=d;
    }
    error+=first[i]*points[i].weight;
  }
  return {first,second,owners,error};
}

function mainColorMatch(priority,candidate){
  const target=priority.sourceLab,tc=chroma(target),cc=candidate.chroma;
  if(priority.structure){
    if(cc>Math.max(.015,tc*.8+.005))return Infinity;
    if(priority.structure==='dark'?candidate.lab[0]>.32:candidate.lab[0]<.88)return Infinity;
    return colorDistanceSq(target,candidate.lab);
  }
  if(tc>=.035){
    // Hue becomes less stable as a source approaches gray. A small smoothing
    // change must not turn a good pale match into a catalog gap; saturated
    // colors retain the tighter identity bound.
    const hueLimit=25+Math.min(5,Math.max(0,.09-tc)*120);
    if(cc<Math.max(.025,tc*.6)||hueDifference(hue(target),candidate.hue)>hueLimit||Math.abs(target[0]-candidate.lab[0])>.32)return Infinity;
    // A coherent pastel area is not permission to replace it with vivid paint.
    // If the catalog has no pale hue match, report that gap instead of reserving
    // a strongly saturated swatch and displacing another principal color.
    if(target[0]>.65&&tc<.09&&cc>Math.max(.06,tc*1.6))return Infinity;
    const dc=tc-cc,dl=target[0]-candidate.lab[0];
    const dh=Math.max(0,2*(tc*cc-target[1]*candidate.lab[1]-target[2]*candidate.lab[2]));
    // Preserve brightness alongside hue and strength. Underweighting it can
    // reserve a dark turquoise for a bright cyan even when a blue is closer.
    const identity=1.15*dl*dl+8*dc*dc+3*dh;
    const strength=Math.max(0,Math.min(1,(tc-.04)/.04));
    return identity*strength+colorDistanceSq(target,candidate.lab)*(1-strength);
  }
  if(cc>Math.max(.025,tc+.012))return Infinity;
  // Near-black strokes and near-white highlights are endpoints, not ordinary
  // gray shades. A midpoint tie must not wash out their source contrast.
  if(target[0]<=.28&&candidate.lab[0]>.32)return Infinity;
  if(target[0]>=.88&&candidate.lab[0]<.88)return Infinity;
  return colorDistanceSq(target,candidate.lab);
}

// Thin ink and highlights can be important even when downsampling leaves too
// few coherent cells to enter the region ranking. Reserve supported neutral
// extremes before shade refinements, and give them source anchors so ordinary
// nearest matching cannot immediately replace the highlight with a warm fill.
function structuralPriorities(points,totalWeight,priorities){
  const result=[...priorities],structures=[];
  for(const kind of ['dark','light']){
    let members=points.filter(p=>p.chroma<=(kind==='dark'?.03:.035)&&
      (kind==='dark'?p.lab[0]<=.28:p.lab[0]>=.86));
    let weight=members.reduce((sum,p)=>sum+p.weight,0),n=members.reduce((sum,p)=>sum+p.n,0);
    if(n<4||weight/totalWeight<.002)continue;
    members.sort((a,b)=>b.weight-a.weight||a.key-b.key);
    const representative=members[0],sourceLab=hexToOklab(representative.hex);
    let priority=result.find(p=>chroma(p.sourceLab)<=.035&&
      (kind==='dark'?p.sourceLab[0]<=.28:p.sourceLab[0]>=.86)&&squared(p.sourceLab,sourceLab)<=.08**2);
    if(!priority){
      const supportColors=members.slice(0,3).map(p=>p.hex),supportLabs=supportColors.map(hexToOklab);
      const low=Math.min(...supportLabs.map(lab=>lab[0])),high=Math.max(...supportLabs.map(lab=>lab[0]));
      priority={id:`structure-${kind}`,familyId:`structure-${kind}`,tier:'main',sourceColor:representative.hex,sourceLab,
        meanLab:sourceLab,hue:hue(sourceLab),chroma:chroma(sourceLab),weight,fraction:weight/totalWeight,
        coherentFraction:0,largestRegionFraction:0,regionCount:0,priority:Math.sqrt(weight/totalWeight),
        tolerance:.14,hueTolerance:180,lightnessRange:kind==='dark'?[0,Math.max(.28,high+.025)]:[Math.min(.86,low-.025),1],
        chromaRange:[0,Math.max(kind==='dark'?.035:.04,...supportLabs.map(chroma))],supportColors};
      result.push(priority);
    }
    priority.structure=kind;priority.tier='main';structures.push(priority);
  }
  // The serialized source model stays bounded, with supported endpoints taking
  // precedence over the last minor shade prototypes when all 32 are occupied.
  return [...structures,...result.filter(p=>!structures.includes(p))].slice(0,32);
}

function reserveMainColors(priorities,catalog,selected,budget){
  const reserved=new Set(),owners=new Map(),representedFamilies=new Set(),representedColors=[],pending=[];
  const strongest=priorities[0]?.priority??0;
  for(const priority of priorities){
    const eligible=catalog.map((candidate,index)=>({index,cost:mainColorMatch(priority,candidate)}))
      .filter(c=>Number.isFinite(c.cost)).sort((a,b)=>a.cost-b.cost||a.index-b.index);
    priority.candidateCount=eligible.length;priority.selectedCandidate=null;
    if(!eligible.length)continue;
    // Coherent, substantial alternate tones follow the first representative of
    // every family. Tiny shade fragments are left to the global error optimizer.
    if(priority.tier==='shade'&&(priority.fraction<.012||priority.priority<strongest*.2))continue;
    pending.push({priority,eligible});
  }
  while(pending.length){
    // Reward a previously unrepresented family, while allowing a substantial
    // pale/dark main region to outrank a tiny new hue. Pure hue-first ordering
    // would spend slots on small paint flecks before a large pale-cyan subject.
    let next=0,best=-1;
    const hasStructure=pending.some(item=>item.priority.structure);
    const hasMain=pending.some(item=>item.priority.tier==='main');
    for(let i=0;i<pending.length;i++){
      const p=pending[i].priority;
      if(hasStructure&&!p.structure||!hasStructure&&hasMain&&p.tier!=='main')continue;
      const related=representedColors.filter(other=>other.familyId===p.familyId);
      // Brown and vivid red, or dark green and pale teal, may share a broad hue
      // family while remaining different paint colors. Reward their distinct
      // chroma/tone until that identity is represented, not every nearby shade.
      const colorIdentity=p.tier==='main'&&chroma(p.sourceLab)>=.035&&related.length;
      const distinctChroma=colorIdentity&&related.every(other=>Math.abs(chroma(p.sourceLab)-chroma(other.sourceLab))>=.05);
      const distinctTone=colorIdentity&&related.every(other=>Math.abs(p.sourceLab[0]-other.sourceLab[0])>=.22);
      // Another lightness of green is useful, but it must not receive the same
      // diversity reward as an unrepresented cyan area or a new paint chroma.
      const diversity=!representedFamilies.has(p.familyId)||distinctChroma?3:distinctTone?2:1;
      // Family IDs are coarse and can split neighboring shades. Measure how
      // much source-color identity is still missing as well as area: a second
      // green/cream should not outrank a distinct coherent cyan merely because
      // it has more pixels or was assigned a different family ID.
      const novelty=representedColors.length?Math.min(...representedColors.map(other=>colorDistanceSq(p.sourceLab,other.sourceLab))):1;
      // Cap the distance reward so far-away accents cannot overwhelm area and
      // coherence; only identities within 0.2 perceptual units are discounted.
      const score=p.priority*diversity*Math.min(1,Math.sqrt(novelty)/.2)*(p.tier==='shade'?.55:1);
      if(score>best){best=score;next=i;}
    }
    const {priority,eligible}=pending.splice(next,1)[0];
    const reusable=eligible.find(c=>selected.includes(c.index)&&(!owners.has(c.index)||owners.get(c.index)===priority.familyId));
    let chosen=reusable&&reusable.cost<=eligible[0].cost+.001?reusable:null;
    if(!chosen&&selected.length<budget)chosen=eligible.find(c=>!selected.includes(c.index));
    if(!chosen)continue;
    if(!selected.includes(chosen.index))selected.push(chosen.index);
    owners.set(chosen.index,priority.familyId);reserved.add(chosen.index);representedFamilies.add(priority.familyId);representedColors.push(priority);priority.selectedCandidate=chosen.index;
  }
  return reserved;
}

/**
 * Choose <= count distinct actual catalog swatches together. Hue coverage is a
 * color-statistics constraint, not semantic recognition of grass, water, faces,
 * or objects. All thresholds operate in Oklab / image-area units.
 */
export function optimizeFilamentPalette(rgba,width,height,candidates,count,options={}){
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||rgba?.length!==width*height*4)throw Error('Image dimensions must match the RGBA pixel data.');
  if(!Number.isInteger(count)||count<1||count>MAX_COLORS)throw Error(`Choose 1–${MAX_COLORS} surface colors.`);
  if(!Array.isArray(candidates)||!candidates.length)throw Error('Choose at least one available filament color.');
  const catalog=[],seen=new Map();
  for(const candidate of candidates){
    if(!validHex(candidate?.color))throw Error('Filament colors must use six-digit #rrggbb values.');
    const color=candidate.color.toLowerCase();if(seen.has(color))continue;
    const lab=hexToOklab(color);
    seen.set(color,catalog.length);catalog.push({...candidate,color,lab,chroma:chroma(lab),hue:hue(lab)});
  }
  const lockedColors=[...new Set((options.lockedColors??[]).map(color=>{
    if(!validHex(color))throw Error('Locked colors must use six-digit #rrggbb values.');return color.toLowerCase();
  }))];
  if(lockedColors.length>count)throw Error('The locked filament colors exceed the surface color budget.');
  for(const color of lockedColors)if(!seen.has(color))throw Error(`Locked filament ${color} is unavailable in the selected catalog.`);
  const {points,sampleCount,totalWeight}=histogram(rgba);
  const analysis=analyzeArtworkPriorities(rgba,width,height,{indexed:options.vector&&points.length<=MAX_COLORS});
  const minFraction=options.minimumColorFraction??.005;
  if(!Number.isFinite(minFraction)||minFraction<0||minFraction>1)throw Error('The minimum color fraction must be between 0 and 1.');
  const groups=supportedGroups(points,totalWeight,minFraction);
  const distances=catalog.map(c=>Float64Array.from(points,p=>colorDistanceSq(p.lab,c.lab)));
  const masks=catalog.map(c=>candidateCoverage(c,groups));
  const budget=Math.min(count,catalog.length),locked=new Set(lockedColors.map(color=>seen.get(color)));
  const selected=[...locked];
  const priorities=budget>=4?structuralPriorities(points,totalWeight,analysis.priorities):analysis.priorities;
  const reserved=reserveMainColors(priorities,catalog,selected,budget);
  let covered=selected.reduce((mask,c)=>mask|masks[c],0);
  for(let g=0;g<groups.length;g++){
    const group=groups[g],bit=1<<g;
    group.candidates=catalog.map((_,i)=>i).filter(i=>masks[i]&bit);
    if((covered&bit)||!group.candidates.length||selected.length>=budget)continue;
    let pick=-1,best=Infinity;
    for(const c of group.candidates){
      let score=0;for(const i of group.members)score+=distances[c][i]*points[i].weight;
      if(score<best-EPSILON){pick=c;best=score;}
    }
    if(pick>=0){selected.push(pick);covered|=masks[pick];}
  }
  if(!selected.length){
    let pick=0,best=Infinity;
    for(let c=0;c<catalog.length;c++){
      let score=0;for(let i=0;i<points.length;i++)score+=distances[c][i]*points[i].weight;
      if(score<best-EPSILON){pick=c;best=score;}
    }
    selected.push(pick);covered|=masks[pick];
  }
  let current=assignments(selected,distances,points);
  while(selected.length<budget){
    let bestGain=totalWeight*1e-10,pick=-1;
    for(let c=0;c<catalog.length;c++){
      if(selected.includes(c))continue;
      let gain=0;for(let i=0;i<points.length;i++)gain+=Math.max(0,current.first[i]-distances[c][i])*points[i].weight;
      if(gain>bestGain+EPSILON){bestGain=gain;pick=c;}
    }
    if(pick<0)break;
    selected.push(pick);covered|=masks[pick];current=assignments(selected,distances,points);
  }
  const protectedMask=covered;
  const maxPasses=Math.max(0,Math.min(4,Math.floor(options.swapPasses??2)));
  let swaps=0;
  for(let pass=0;pass<maxPasses;pass++){
    let bestGain=totalWeight*1e-10,bestSlot=-1,bestCandidate=-1;
    for(let slot=0;slot<selected.length;slot++){
      const outgoing=selected[slot];if(locked.has(outgoing)||reserved.has(outgoing))continue;
      const otherMask=selected.reduce((mask,c,j)=>j===slot?mask:mask|masks[c],0);
      for(let c=0;c<catalog.length;c++){
        if(selected.includes(c)||((otherMask|masks[c])&protectedMask)!==protectedMask)continue;
        let gain=0;
        for(let i=0;i<points.length;i++){
          const without=current.owners[i]===outgoing?current.second[i]:current.first[i];
          gain+=(current.first[i]-Math.min(without,distances[c][i]))*points[i].weight;
        }
        if(gain>bestGain+EPSILON){bestGain=gain;bestSlot=slot;bestCandidate=c;}
      }
    }
    if(bestSlot<0)break;
    selected[bestSlot]=bestCandidate;swaps++;current=assignments(selected,distances,points);
  }
  const counts=new Map(selected.map(c=>[c,0]));
  for(let i=0;i<points.length;i++)counts.set(current.owners[i],counts.get(current.owners[i])+points[i].n);
  // Unused automatic choices should not consume a UI slot. Explicit locks stay
  // visible even when no sampled pixels use them.
  const final=selected.filter(c=>counts.get(c)||locked.has(c)||reserved.has(c)).sort((a,b)=>counts.get(b)-counts.get(a)||a-b);
  const sourcePalette=final.map(c=>{
    const members=points.filter((_,i)=>current.owners[i]===c);
    if(!members.length)return points.reduce((a,b)=>colorDistanceSq(a.lab,catalog[c].lab)<=colorDistanceSq(b.lab,catalog[c].lab)?a:b).hex;
    const mean=[0,0,0],weight=members.reduce((sum,p)=>sum+p.weight,0);
    for(const p of members)for(let k=0;k<3;k++)mean[k]+=p.lab[k]*p.weight/weight;
    return members.reduce((best,p)=>{
      const score=squared(p.lab,mean)/(1+Math.log1p(p.n));
      return !best||score<best.score?{hex:p.hex,score}:best;
    },null).hex;
  });
  const coverage=groups.map((group,g)=>{
    const compatible=final.filter(c=>masks[c]&(1<<g));
    const representedWeight=group.members.reduce((sum,i)=>sum+(compatible.includes(current.owners[i])?points[i].weight:0),0);
    const representedFraction=representedWeight/group.weight,represented=representedFraction>=.5;
    return {kind:group.kind,...(group.kind==='hue'?{hueDegrees:Math.round(group.hue)}:{}),sourceColor:group.sourceColor,
      sampleCount:group.n,fraction:group.weight/totalWeight,available:group.candidates.length>0,represented,representedFraction,
      reason:represented?null:group.candidates.length?'color-budget':'no-compatible-filament'};
  });
  const palette=final.map(c=>catalog[c].color);
  const mainColors=priorities.map(priority=>{
    const candidate=priority.selectedCandidate,slot=candidate===null?-1:final.indexOf(candidate);
    let matchQuality=null;
    if(slot>=0){
      const target=priority.sourceLab,actual=catalog[candidate],sourceChroma=chroma(target);
      const hueError=sourceChroma>=.035?hueDifference(hue(target),actual.hue):null;
      const chromaRatio=sourceChroma>=.035?actual.chroma/sourceChroma:null;
      const lightnessDifference=actual.lab[0]-target[0];
      matchQuality={hueError,chromaRatio,lightnessDifference,approximate:Math.abs(lightnessDifference)>.12||
        (hueError!==null&&(hueError>15||chromaRatio<.75||chromaRatio>1.33))};
    }
    return {id:priority.id,familyId:priority.familyId,tier:priority.tier,sourceColor:priority.sourceColor,
      weight:priority.weight,fraction:priority.fraction,coherentFraction:priority.coherentFraction,
      largestRegionFraction:priority.largestRegionFraction,regionCount:priority.regionCount,priority:priority.priority,
      slot:slot<0?null:slot,matchedColor:slot<0?null:catalog[candidate].color,
      filament:slot<0?null:{family:catalog[candidate].family,colorName:catalog[candidate].colorName},matchQuality,
      status:slot>=0?'covered':priority.candidateCount?'budget-limited':'catalog-limited'};
  });
  const displayedSources=new Set();
  for(const color of [...mainColors].sort((a,b)=>b.priority-a.priority)){
    if(color.tier!=='main'||color.slot===null||displayedSources.has(color.slot))continue;
    sourcePalette[color.slot]=color.sourceColor;displayedSources.add(color.slot);
  }
  const priorityAnchors=priorities.flatMap((priority,index)=>{
    const match=mainColors[index];if(match.slot===null)return [];
    const {id,familyId,tier,sourceColor,sourceLab,tolerance,hueTolerance,lightnessRange,chromaRange,
      supportColors,fraction,coherentFraction,largestRegionFraction,regionCount}=priority;
    return [{id,familyId,tier,sourceColor,sourceLab,matchedColor:match.matchedColor,slot:match.slot,tolerance,hueTolerance,
      lightnessRange,chromaRange,supportColors,priority:priority.priority,fraction,coherentFraction,largestRegionFraction,regionCount}];
  });
  const principal=mainColors.filter(color=>color.tier==='main');
  const missingCatalog=principal.length?principal.filter(color=>color.status==='catalog-limited').length:coverage.filter(g=>!g.available).length;
  const missingBudget=principal.length?principal.filter(color=>color.status==='budget-limited').length:coverage.filter(g=>g.available&&!g.represented).length;
  // Catalog-nearest counts precede source-family assignment. A reserved source
  // anchor may deliberately use a swatch that this preliminary pass did not.
  const unusedLockedColors=final.filter(c=>locked.has(c)&&!counts.get(c)&&!reserved.has(c)).map(c=>catalog[c].color);
  const warnings=[];
  if(missingCatalog)warnings.push(`The selected filament range has no compatible match for ${missingCatalog} main ${missingCatalog===1?'color':'colors'}. Try a wider filament range.`);
  if(missingBudget)warnings.push(`${missingBudget} main ${missingBudget===1?'color could':'colors could'} not be reserved with this palette. Increase Surface colors or free a locked color.`);
  if(unusedLockedColors.length)warnings.push(`${unusedLockedColors.length} locked filament ${unusedLockedColors.length===1?'color is':'colors are'} unused in the sampled artwork.`);
  return {sourcePalette,palette,assignmentPalette:[...palette],priorityAnchors,filaments:final.map(c=>({family:catalog[c].family,colorName:catalog[c].colorName})),
    diagnostics:{algorithm:'spatial-priority-v2',sampleCount,histogramSize:points.length,candidateCount:catalog.length,
      requestedCount:count,usedCount:final.filter(c=>counts.get(c)>0||reserved.has(c)).length,assignedSampleCounts:final.map(c=>counts.get(c)),
      assignmentCountsStage:'before-main-color-mapping',
      objective:current.error/totalWeight,swaps,coverage,lockedColors,mainColors,
      regionAnalysis:{width:analysis.grid.width,height:analysis.grid.height,coherentColors:analysis.priorities.length},
      budgetLimited:missingBudget>0,catalogLimited:missingCatalog>0,unusedLockedColors,warnings}};
}
