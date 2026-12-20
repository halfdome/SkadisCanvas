import {hasSpacers,isPictureBoard} from '../lib/board-designs.mjs';
import AnimatedExample from './AnimatedExample.jsx';

export default function BoardStylePreview({config:c}) {
  const picture=isPictureBoard(c),spacers=hasSpacers(c);
  const style=picture
    ?(spacers?(c.mountHoles?'picture-mounts':'picture-feet'):(c.mountHoles?'picture-holes':'picture'))
    :(spacers?'spacer':'flat');
  const face=picture?'Solid picture board'+(c.mountHoles?' with four mounting holes':' without holes'):'Slotted pegboard';
  return <figure className="board-style-preview">
    <AnimatedExample asset={'board-'+style} name="board style" width={480} height={304}
      alt={face+(spacers?'. Four rear spacers.':'. Flat back.')}/>
    <figcaption>{spacers?<>Four rear spacers · <strong>{c.spacerHeight} mm</strong> high · <strong>Ø{c.spacerDiameter} mm</strong> per leg</>:picture?`Solid picture tile · ${c.mountHoles?'four mounting holes':'no holes'} · no spacers`:'Flat back · no spacers'}</figcaption>
  </figure>;
}

export function KnockoutPreview({example=false}){
  return <figure className="board-style-preview">
    <AnimatedExample asset="knockout" name="knockout" width={600} height={380}
      alt="A hex key presses one cover out from the front, leaving the other two intact."/>
    <figcaption>{example&&'Hook slot · '}0.30 mm gap · 8 tabs per cover</figcaption>
  </figure>;
}
