// Radius is measured in the tile plane at the widest section of the body.
export const referenceCornerRadius=10;
export const defaultCornerRadius=referenceCornerRadius;
export const pictureCornerRadius=1;
export const maxCornerRadius=10;
const segments=16;

// One closed ring for clipping artwork, extruding bodies and drawing previews.
// Exact tangent points prevent tiny slivers along straight edges.
export function tileOutline({width,height,cornerRadius:r=defaultCornerRadius},inset=0){
  const x0=inset,y0=inset,x1=width-inset,y1=height-inset;
  if(!r)return [[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]];
  const ring=[];
  for(const [x,y,dx,dy] of [[x0,y0,1,1],[x1,y0,-1,1],[x1,y1,-1,-1],[x0,y1,1,-1]]){
    for(let i=0;i<=segments;i++){
      const j=dx===dy?i:segments-i,angle=j*Math.PI/(2*segments);
      const u=j===0?0:j===segments?r:r*(1-Math.cos(angle));
      const v=j===0?r:j===segments?0:r*(1-Math.sin(angle));
      ring.push([x+dx*u,y+dy*v]);
    }
  }
  ring.push(ring[0]);
  return ring;
}

// Distance to the closest edge, including the chords used to print each arc.
// dx and dy are distances from a point to its nearest vertical/horizontal edge.
export function edgeClearance({cornerRadius:r=defaultCornerRadius},dx,dy){
  if(!r||dx>=r||dy>=r)return Math.min(dx,dy);
  const step=Math.PI/(2*segments);
  const angle=(Math.floor(Math.atan2(r-dy,r-dx)/step)+.5)*step;
  return r*Math.cos(step/2)-(r-dx)*Math.cos(angle)-(r-dy)*Math.sin(angle);
}

export function cornerGuide({cornerRadius=defaultCornerRadius}){
  return cornerRadius?`Each tile has a ${cornerRadius} mm corner radius. Rounded corners leave openings where tiles meet.`:'Each tile has square corners.';
}
