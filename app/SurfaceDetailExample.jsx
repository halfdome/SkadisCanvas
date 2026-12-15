import {vectorEnabled} from '../lib/vector-artwork.mjs';
import {detailHint} from '../lib/artwork-guidance.mjs';

// One source circle. The pixel version fills cells whose centers fall inside it.
function Circle({vector}){
 return <svg viewBox="0 0 20 20" aria-hidden="true">
  <rect width="20" height="20" rx="2" fill="#f0e5cf"/>
  <g fill="#304f4a">{vector?<circle cx="10" cy="10" r="8"/>:
    Array.from({length:10},(_,row)=>Array.from({length:10},(_,col)=>
      (col*2-9)**2+(row*2-9)**2<64?<rect key={row*10+col} x={col*2} y={row*2} width="2" height="2" shapeRendering="crispEdges"/>:null))}</g>
 </svg>;
}

export function GeometryHint({config:c}){
 const vector=vectorEnabled(c);
 return <div className="geometry-hint" id="geometry-hint">
  <Circle vector={vector}/>
  <span>{vector?'Traces color edges for smoother curves in the 3MF, even from a PNG or JPG.':'Keeps square edges for pixel art. For smoother curves in the 3MF, choose Vector Artwork.'}</span>
 </div>;
}

export default function SurfaceDetailExample({config:c}){
 const vector=vectorEnabled(c);
 return <figure className="surface-detail-example">
  <div className="geometry-pair">{[true,false].map(smooth=>
   <div key={String(smooth)}><Circle vector={smooth}/><strong>{smooth?'Vector Artwork':'Pixel Art'}</strong></div>
  )}</div>
  <figcaption>Same circle, two edge styles. <strong>Selected · {vector?'Vector Artwork':'Pixel Art'}</strong> {detailHint(c)}</figcaption>
 </figure>;
}
