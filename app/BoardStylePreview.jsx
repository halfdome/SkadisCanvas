import {useEffect,useMemo,useRef} from 'react';
import {boardExample,drawBoard,turnAngle} from '../lib/board-illustration.mjs';
import AnimatedExample from './AnimatedExample.jsx';

function TurningBoard({model,playing,alt}){
  const canvas=useRef(null);
  useEffect(()=>{
    const element=canvas.current,ctx=element.getContext('2d');
    const still=turnAngle(0,model.spacers);
    drawBoard(ctx,model,still);
    if(!playing)return;
    let frame,started,last=still;
    function tick(now){
      started??=now;
      const angle=turnAngle(now-started,model.spacers);
      if(angle!==last){drawBoard(ctx,model,angle);last=angle;}
      frame=requestAnimationFrame(tick);
    }
    const visibility=new IntersectionObserver(([entry])=>{
      cancelAnimationFrame(frame);
      if(entry.isIntersecting)frame=requestAnimationFrame(tick);
    });
    visibility.observe(element);
    return ()=>{visibility.disconnect();cancelAnimationFrame(frame);};
  },[model,playing]);
  return <canvas ref={canvas} role="img" aria-label={alt} width={720} height={456}/>;
}

export default function BoardStylePreview({config:c}) {
  const {boardDesign,cornerRadius,mountSpacers,mountHoles,spacerHeight,spacerDiameter}=c;
  const model=useMemo(()=>boardExample({boardDesign,cornerRadius,mountSpacers,mountHoles,spacerHeight,spacerDiameter}),
    [boardDesign,cornerRadius,mountSpacers,mountHoles,spacerHeight,spacerDiameter]);
  const {picture,spacers,radius}=model;
  const face=picture?'Solid picture board'+(mountHoles?' with four mounting holes':' without holes'):'Slotted pegboard';
  const corners=radius===null?'Check corner radius':radius?radius+' mm corner radius':'Square corners';
  const alt=face+(spacers?'. Four rear spacers, '+spacerHeight+' mm high and '+spacerDiameter+' mm across. ':'. Flat back. ')+corners+'.';
  return <figure className="board-style-preview">
    <AnimatedExample name="board style">
      {playing=><TurningBoard model={model} playing={playing} alt={alt}/>}
    </AnimatedExample>
    <figcaption><strong>{corners}</strong> · {spacers?<>Four rear spacers · {c.spacerHeight} mm high · Ø{c.spacerDiameter} mm per leg</>:picture?(mountHoles?'Four mounting holes':'No holes'):'Flat back · no spacers'}</figcaption>
  </figure>;
}

export function KnockoutPreview({example=false}){
  return <figure className="board-style-preview">
    <AnimatedExample asset="knockout" name="knockout" width={600} height={380}
      alt="A hex key presses one cover out from the front, leaving the other two intact."/>
    <figcaption>{example&&'Hook slot · '}0.30 mm gap · 8 tabs per cover</figcaption>
  </figure>;
}
