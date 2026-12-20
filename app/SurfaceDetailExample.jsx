import {vectorEnabled} from '../lib/vector-artwork.mjs';
import {detailHint} from '../lib/artwork-guidance.mjs';
import AnimatedExample from './AnimatedExample.jsx';

function EdgeComparison({vector}){
 return <>
  <div className="geometry-pair">
    <span className={vector?'selected':''}>Vector Artwork</span>
    <span className={!vector?'selected':''}>Pixel Art</span>
  </div>
  <AnimatedExample asset="artwork-geometry" name="artwork geometry" width={600} height={286}
    alt="The same sunset enlarged side by side. Vector Artwork keeps the sun round. Pixel Art makes its edge a series of square steps."/>
 </>;
}

export function GeometryHint({config:c}){
 const vector=vectorEnabled(c);
 return <div className="geometry-hint" id="geometry-hint">
  <EdgeComparison vector={vector}/>
  <span>{vector?'Vector Artwork traces color edges for smoother curves, even from a PNG or JPG.':'Pixel Art keeps square edges. For smoother curves, choose Vector Artwork.'}</span>
 </div>;
}

export default function SurfaceDetailExample({config:c}){
 const vector=vectorEnabled(c);
 return <figure className="surface-detail-example">
  <EdgeComparison vector={vector}/>
  <figcaption><strong>Selected · {vector?'Vector Artwork':'Pixel Art'}</strong> {detailHint(c)}</figcaption>
 </figure>;
}
