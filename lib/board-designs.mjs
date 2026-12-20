import {defaultCornerRadius,pictureCornerRadius,referenceCornerRadius,maxCornerRadius} from './corners.mjs';
import {spacerFeet} from './spacer-layout.mjs';
export const FLAT_BOARD='full-flat-board';
export const isKnockout=c=>c.knockout===true&&(!isPictureBoard(c)||!!c.mountHoles);
// Very small circles need room for a printable gap between adjacent tabs.
export const knockoutTabs=c=>isPictureBoard(c)&&!hasSpacers(c)&&c.mountHoleDiameter<3.5?4:8;
export const knockoutSide=c=>isPictureBoard(c)&&hasSpacers(c)?'back':'front';
export const defaultKnockoutLayers=2;
export function knockoutPlan(c){
  const rows=c.knockoutLayers??defaultKnockoutLayers;
  const depth=rows*c.layerHeight,thickness=(rows+1)*c.layerHeight;
  const valid=Number.isInteger(rows)&&rows>=1&&rows<=3&&thickness<=c.thickness+1e-8;
  return {rows,depth,thickness,valid};
}
export function chooseKnockout(c,knockout){
  if(!knockout)return {...c,knockout:false};
  return {...c,knockout:true,faceDown:true,knockoutLayers:c.knockoutLayers??defaultKnockoutLayers};
}
export function restoreBoardOptions(c){
  const legacy=c.boardDesign==='knockout-board';
  // Projects saved before engraving became the default omitted the unchecked setting.
  const restored={...c,backLabel:c.backLabel??false,boardDesign:legacy?FLAT_BOARD:c.boardDesign??FLAT_BOARD,knockout:legacy||c.knockout===true};
  // Preserve the original outlines when reopening projects saved before the radius control.
  restored.cornerRadius=c.cornerRadius??(hasSpacers(restored)?referenceCornerRadius:0);
  // Older projects used the board's artwork depth for enabled covers.
  restored.knockoutLayers=c.knockoutLayers??(isKnockout(restored)?c.colorLayers:defaultKnockoutLayers);
  return restored;
}
export const knockoutGap=.30;
export const tabWidth=.50;
export function knockoutGuide(c){
  const {rows,thickness}=knockoutPlan(c);
  return `Print face-down with Arachne walls, 0.50 mm initial line width and concentric top and bottom surfaces. Check for ${knockoutTabs(c)===8?'eight':'four'} first-layer tabs per cover and a clear 0.30 mm gap above them. Each cover has ${rows} pattern ${rows===1?'layer':'layers'} and one continuous layer of backing filament on layer ${rows+1} (${thickness.toFixed(2)} mm total). After cooling, support the board around the opening and press the cover out from the ${knockoutSide(c)} with a blunt hex key.`;
}
export const PICTURE_BOARD='solid-picture-board';
export const isPictureBoard=c=>c.boardDesign===PICTURE_BOARD;
export const pictureMountDefaults={mountSpacers:false,mountHoles:false,mountHoleDiameter:4.5,mountHoleInset:10};
export function chooseMountHoles(c,mountHoles){
  const next={...c,mountHoles};
  return isKnockout(next)?chooseKnockout(next,true):next;
}
export function pictureMountHoles(c){
 if(!isPictureBoard(c)||!c.mountHoles)return [];
 if(hasSpacers(c))return spacerFeet(c);
 const inset=c.mountHoleInset??pictureMountDefaults.mountHoleInset;
 return [[inset,inset],[c.width-inset,inset],[inset,c.height-inset],[c.width-inset,c.height-inset]];
}
export const SPACER_BOARD='board-with-spacers';
export const spacerDefaults={width:200,height:200,thickness:5,spacerHeight:10,spacerDiameter:15};
export const hasSpacers=c=>c.boardDesign===SPACER_BOARD||(isPictureBoard(c)&&c.mountSpacers===true);
export const boardDepth=c=>c.thickness+(hasSpacers(c)?c.spacerHeight*1.0002:0);
export function chooseBoardDesign(c,boardDesign){
  // Keep the active radius in the usual field for previews, exports and older projects.
  // Remember edits per style, including square corners, when switching away.
  if(boardDesign!==c.boardDesign){
    const radii={...c.cornerRadii};
    if(Number.isFinite(c.cornerRadius)&&c.cornerRadius>=0&&c.cornerRadius<=maxCornerRadius)
      radii[c.boardDesign]=c.cornerRadius;
    const initial=boardDesign===PICTURE_BOARD?pictureCornerRadius:defaultCornerRadius;
    c={...c,cornerRadii:radii,cornerRadius:radii[boardDesign]??initial};
  }
  if(boardDesign===PICTURE_BOARD){const next={...pictureMountDefaults,...c,boardDesign};return next.mountSpacers?choosePictureSpacers(next,true):next;}
  const next=boardDesign===SPACER_BOARD?{...c,...spacerDefaults,width:Math.max(50,c.width),height:Math.max(50,c.height),boardDesign,faceDown:true}:{...c,boardDesign};
  return isKnockout(next)?chooseKnockout(next,true):next;
}

export function choosePictureSpacers(c,enabled){
 return enabled?{...c,mountSpacers:true,spacerHeight:c.spacerHeight??10,spacerDiameter:c.spacerDiameter??15,thickness:5,width:Math.max(50,c.width),height:Math.max(50,c.height),faceDown:true}:{...c,mountSpacers:false};
}
