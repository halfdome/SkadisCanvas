import {vectorEnabled,vectorSampling} from './vector-artwork.mjs';
import {dimensions} from './geometry.mjs';

export function detailHint(c,textureStep){
  if(!vectorEnabled(c))return 'Each square prints as a block of color. Smaller squares give finer steps along curves.';
  if(textureStep)return `Dense texture needs ${textureStep.toFixed(2)} mm spacing for preview and export. Try fewer colors to keep finer detail.`;
  const wall=dimensions(c);
  if([c.width,c.height,c.pixel,wall.width,wall.height].every(n=>Number.isFinite(n)&&n>0)){
    const {step}=vectorSampling(c,wall.width,wall.height);
    if(step.toFixed(2)!==c.pixel.toFixed(2)){
      return `This project uses ${step.toFixed(2)} mm spacing to fit the processing limit. For finer detail, try smaller tiles or fewer rows and columns.`;
    }
  }
  return c.pixel===0.4?'Fine detail for lettering and thin lines. Larger values speed up drafts.':'For small letters or thin lines, try 0.4 mm / pixel. Larger values speed up drafts.';
}

export function cleanupHint(c){
  if(c.textureCleanup==='balanced'){
    return 'Reduces speckles in solid colors. Try Light if thin lines look too heavy or small marks disappear.';
  }
  if(c.textureCleanup==='light')return 'Keeps more shading and fine marks. Try Balanced if solid areas look speckled.';
  return 'Leaves texture alone. Try Light to reduce stray dots while keeping fine marks.';
}
