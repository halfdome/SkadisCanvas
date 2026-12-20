import {tileOutline} from './corners.mjs';
import pc from 'polygon-clipping';
import {knockoutPlan,knockoutGap,tabWidth,hasSpacers,isPictureBoard,knockoutTabs,pictureMountHoles,pictureMountDefaults} from './board-designs.mjs';
import {capsule,colorRegions,labelCut,slots,validate} from './geometry.mjs';
import {filamentName} from './filaments.mjs';
import {layerPlan} from './layers.mjs';
import {meshFromSolid,polygonSolid} from './solid-extrusion.mjs';

// Coordinates are in the front view. The same rectangles interrupt the gap
// in the canvas mask and connect the cover to the frame on the first layer.
export function tabRings(c,x,y){
  const radius=c.slotWidth/2,straight=(c.slotHeight-c.slotWidth)/2;
  const rings=[],w=tabWidth/2;
  function tab(cy,nx,ny){
    const ring=[[-.2,-w],[knockoutGap+.2,-w],[knockoutGap+.2,w],[-.2,w]].map(([d,u])=>
      [x+(radius-d)*nx-ny*u,cy+(radius-d)*ny+nx*u]);
    rings.push([...ring,ring[0]]);
  }
  if(straight===0){
    const count=c.tabCount??8;
    for(let i=0;i<count;i++){
      const angle=2*Math.PI*i/count;
      tab(y,Math.cos(angle),Math.sin(angle));
    }
    return rings;
  }
  for(const side of [-1,1])for(const end of [-1,1]){
    tab(y+end*straight*.49,side,0);
    tab(y+end*straight,side*Math.SQRT1_2,end*Math.SQRT1_2);
  }
  return rings;
}

// Reuse the local outline across the entire mural, including the enlarged tile.
let lastMask;
export function knockoutMask(c){
  const {slotWidth:w,slotHeight:h,tabCount}=knockoutDimensions(c);
  if(lastMask?.w===w&&lastMask.h===h&&lastMask.tabCount===tabCount)return lastMask.rings;
  const tabs=tabRings({slotWidth:w,slotHeight:h,tabCount},0,0);
  const rings=pc.difference(capsule(0,0,w,h),capsule(0,0,w-2*knockoutGap,h-2*knockoutGap),...tabs.map(r=>[r])).flat();
  lastMask={w,h,tabCount,rings};
  return rings;
}

// The spacer lattice has fixed hook dimensions, independent of flat board settings.
export function knockoutDimensions(c){
  if(!isPictureBoard(c))return hasSpacers(c)?{slotWidth:5,slotHeight:15}:c;
  const d=hasSpacers(c)?8.6:c.mountHoleDiameter??pictureMountDefaults.mountHoleDiameter;
  return {slotWidth:d,slotHeight:d,tabCount:knockoutTabs(c)};
}

export function knockoutCenters(c,col=0,row=0){
  if(!isPictureBoard(c))return slots(c,col,row);
  const centers=pictureMountHoles(c);
  // The reference countersink centers sit 0.035 mm outward from the leg axes.
  return hasSpacers(c)?centers.map(([x,y])=>[x,y+Math.sign(y-c.height/2)*.035]):centers;
}

// Match the reference countersink's radial taper so the clearance stays
// constant through the liner and the cover releases toward the front.
function taperedCaps(api,c,centers,radius,height){
  const cap=api.Manifold.cylinder(height,radius,radius-.921*height,64);
  const copies=centers.map(([x,y])=>cap.translate([c.width-x,y,0]));
  try{return api.Manifold.union(copies);}
  finally{copies.forEach(s=>s.delete());cap.delete();}
}

function coverSolid(api,c,centers,margin=0){
  const gap=knockoutGap-margin,height=knockoutPlan(c).thickness+margin;
  const {slotWidth:w,slotHeight:h}=knockoutDimensions(c);
  if(isPictureBoard(c)&&hasSpacers(c))return taperedCaps(api,c,centers,w/2-gap,height);
  const covers=centers.map(([x,y])=>capsule(x,y,w-2*gap,h-2*gap));
  return polygonSolid(api,covers,c.thickness-height,c.thickness,c);
}

// Split once before applying the palette so no color boundary cuts the liner.
// The first-layer tabs are always inside the artwork on both sides of the gap.
export function splitKnockoutLayers(api,board,c,centers){
  const {depth}=layerPlan(c),pattern=knockoutPlan(c).depth;
  if(pattern===depth||!centers.length)return board.splitByPlane([0,0,-1],-depth);
  const owned=[],keep=s=>(owned.push(s),s);
  try{
    const slab=keep(keep(api.Manifold.cube([c.width+2,c.height+2,depth+1])).translate([-1,-1,-1]));
    // Keep the cutter inside the clearance, away from coincident side walls.
    const caps=keep(coverSolid(api,c,centers,knockoutGap/2));
    const [liner,art]=caps.splitByPlane([0,0,1],pattern);
    owned.push(liner,art);
    const cutter=keep(pattern<depth?slab.subtract(liner):slab.add(art));
    return board.split(cutter);
  }finally{owned.reverse().forEach(s=>s.delete());}
}

export function addCovers(api,board,c,centers){
  const dimensions=knockoutDimensions(c);
  const tabs=centers.flatMap(([x,y])=>tabRings(dimensions,x,y).map(ring=>[ring]));
  const caps=coverSolid(api,c,centers);
  let bridges;
  try{
    bridges=polygonSolid(api,tabs,c.thickness-c.layerHeight,c.thickness,c);
    return api.Manifold.union([board,caps,bridges]);
  }finally{caps.delete();bridges?.delete();}
}

export function knockoutTileParts(api,c,{col=0,row=0,labels,nx,ny,vectorRegions},blank=false){
  validate(c);
  const centers=knockoutCenters(c,col,row);
  const owned=[],keep=s=>(owned.push(s),s);
  const prism=(polygons,lo,hi)=>keep(polygonSolid(api,polygons,lo,hi,c));
  const mesh=solid=>{
    if(solid.status()!=='NoError'||solid.isEmpty())throw Error('Could not build knockout geometry.');
    return meshFromSolid(solid);
  };
  try{
    const outline=tileOutline(c);
    const {slotWidth:w,slotHeight:h}=knockoutDimensions(c);
    const holes=centers.map(([x,y])=>capsule(x,y,w,h)[0]);
    let board=prism([[outline,...holes]],0,c.thickness);
    if(centers.length)board=keep(addCovers(api,board,c,centers));
    if(c.backLabel){
      const label=labelCut(c,col,row,centers.map(([x,y])=>[x,y,w,h]));
      board=keep(board.subtract(prism(label.cut,-.02,label.depth)));
    }
    if(blank)return [mesh(board)];
    const [art,base]=splitKnockoutLayers(api,board,c,centers);
    owned.push(art,base);
    const parts=base.isEmpty()?[]:[{name:'Backing - '+filamentName(c,-1),color:c.backing,filament:c.backingFilament,...mesh(base)}];
    for(const {polygons,...metadata} of colorRegions(c,labels,nx,ny,vectorRegions)){
      const part=keep(art.intersect(prism(polygons,0,c.thickness)));
      if(!part.isEmpty())parts.push({...metadata,...mesh(part)});
    }
    return parts;
  }finally{owned.reverse().forEach(s=>s.delete());}
}
