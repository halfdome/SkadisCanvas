import {knockoutPlan,hasSpacers,isKnockout,isPictureBoard} from './board-designs.mjs';
import {layerPlan} from './layers.mjs';

// A project-wide illustration of the print order. The selected tile can be
// monochrome even when the artwork uses several filaments elsewhere.
export function crossSection(c){
  const layers=layerPlan(c),covered=isKnockout(c);
  if(!layers?.valid||c.layerHeight<.08||c.thickness>20||!c.palette?.length)return null;
  const cover=covered?knockoutPlan(c):null;
  if(covered&&(!c.faceDown||!cover.valid))return null;
  const opening=isPictureBoard(c)?(c.mountHoles?'hole':null):'slot';
  const rows=c.colorLayers,backRows=layers.total-rows;
  const height=Math.max(88,Math.min(168,layers.total*6.5));
  // Keep a thin face legible even on very thick boards.
  const face=layers.full?height:Math.min(height-6,Math.max(height*layers.depth/c.thickness,Math.min(24,rows*6)));
  const body=height-face,step=face/rows;
  const liner=covered?Math.min(height/(cover.rows+1),Math.max(6,step)):0;
  return {...layers,rows,backRows,face,body,step,liner,covered,cover,opening,
    mount:opening==='hole'&&hasSpacers(c),palette:[...new Set(c.palette)]};
}
