import pc from 'polygon-clipping';
import {knockoutGap,tabWidth} from './board-designs.mjs';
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
  for(const side of [-1,1])for(const end of [-1,1]){
    tab(y+end*straight*.49,side,0);
    tab(y+end*straight,side*Math.SQRT1_2,end*Math.SQRT1_2);
  }
  return rings;
}

// Reuse the local outline across the entire mural, including the enlarged tile.
let lastMask;
export function knockoutMask({slotWidth:w,slotHeight:h}){
  if(lastMask?.w===w&&lastMask.h===h)return lastMask.rings;
  const tabs=tabRings({slotWidth:w,slotHeight:h},0,0);
  const rings=pc.difference(capsule(0,0,w,h),capsule(0,0,w-2*knockoutGap,h-2*knockoutGap),...tabs.map(r=>[r])).flat();
  lastMask={w,h,rings};
  return rings;
}

export function knockoutTileParts(api,c,{col=0,row=0,labels,nx,ny,vectorRegions},blank=false){
  validate(c);
  const centers=slots(c,col,row),{depth,backing}=layerPlan(c),h=c.layerHeight;
  const owned=[],keep=s=>(owned.push(s),s);
  const prism=(polygons,lo,hi)=>keep(polygonSolid(api,polygons,lo,hi,c));
  const mesh=solid=>{
    if(solid.status()!=='NoError'||solid.isEmpty())throw Error('Could not build knockout geometry.');
    return meshFromSolid(solid);
  };
  try{
    const outline=[[0,0],[c.width,0],[c.width,c.height],[0,c.height],[0,0]];
    const holes=centers.map(([x,y])=>capsule(x,y,c.slotWidth,c.slotHeight)[0]);
    let board=prism([[outline,...holes]],0,c.thickness);
    if(centers.length){
      const covers=centers.map(([x,y])=>capsule(x,y,c.slotWidth-2*knockoutGap,c.slotHeight-2*knockoutGap));
      const tabs=centers.flatMap(([x,y])=>tabRings(c,x,y).map(ring=>[ring]));
      board=keep(api.Manifold.union([board,prism(covers,backing-h,c.thickness),prism(tabs,c.thickness-h,c.thickness)]));
    }
    if(c.backLabel){
      const label=labelCut(c,col,row,centers);
      board=keep(board.subtract(prism(label.cut,-.02,label.depth)));
    }
    if(blank)return [mesh(board)];
    // The backing cut includes one uninterrupted liner per cover. All
    // artwork cuts stop at exactly the same plane, even across color seams.
    const base=keep(board.trimByPlane([0,0,1],depth));
    const parts=[{name:'Backing - '+filamentName(c,-1),color:c.backing,filament:c.backingFilament,...mesh(base)}];
    for(const {polygons,...metadata} of colorRegions(c,labels,nx,ny,vectorRegions)){
      const part=keep(board.intersect(prism(polygons,backing,c.thickness)));
      if(!part.isEmpty())parts.push({...metadata,...mesh(part)});
    }
    return parts;
  }finally{owned.reverse().forEach(s=>s.delete());}
}
