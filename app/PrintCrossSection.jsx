import {hasSpacers,boardDepth} from '../lib/board-designs.mjs';
import {crossSection} from '../lib/cross-section.mjs';

function LayerDiagram({config:c,layers}){
  const {depth,backing,full,rows,backRows,face,body,step,liner,covered,cover,opening,mount,palette}=layers;
  const spaced=hasSpacers(c),width=320,open=opening&&!covered;
  const legs=spaced?Math.max(24,Math.min(80,c.spacerHeight*4)):0;
  const top=legs+(c.faceDown?0:face),start=legs+(c.faceDown?body:0);
  const end=legs+body+face;
  const edge='#7d9186',gap='#e4ece6',left=104,right=216;
  const patternHeight=covered?cover.rows*liner:0;
  const cavityEnd=end-patternHeight-liner;
  const openingLabel=covered?'Knockout':opening==='slot'?'Open slot':'Open hole';
  // Lay out the swatches around an open hole so no colors are hidden by it.
  const boundary=i=>{
    if(!open)return width*i/palette.length;
    const x=(width-(right-left))*i/palette.length;
    if(x===left)return width/2;
    return x<left?x:x+right-left;
  };
  const legWidth=mount?156:c.spacerDiameter*2.5;
  const legCenters=mount?[160]:[32,288];
  const label=rows+' colored '+(rows===1?'layer':'layers')+', '+depth.toFixed(2)+' mm. ';
  return <div className="layer-diagram" role="img" aria-label={
    (c.faceDown?'Face-down. ':'Face-up. ')+label+(full?'Color through the full thickness.':'Backing '+backing.toFixed(2)+' mm.')+
    (covered?` Knockout cover with ${cover.rows} pattern ${cover.rows===1?'layer':'layers'}, one backing layer and tabs on the first layer.`:open?' '+openingLabel+'.':'')
  }>
    {spaced&&<div className="spacer-dimensions"><span>Spacer height: {c.spacerHeight} mm</span><span>Foot diameter: {c.spacerDiameter} mm per leg</span></div>}
    <svg viewBox={`-1 -1 322 ${end+2}`} aria-hidden="true">
      {spaced&&legCenters.map(x=><g key={x}>
        <rect x={x-legWidth/2} width={legWidth} height={legs+1} rx="2" fill={c.backing} stroke={edge}/>
        <rect x={x-legWidth*.15} width={legWidth*.3} height={legs+1} fill={gap} stroke={edge}/>
      </g>)}
      {!full&&<g>
        <rect y={top} width={width} height={body} fill={c.backing}/>
        {Array.from({length:backRows-1},(_,i)=>
          <path key={i} d={`M0 ${top+body*(i+1)/backRows}h320`} stroke="#566e60" strokeOpacity=".18" strokeWidth={Math.min(1,body/backRows*.2)}/>)}
      </g>}
      <g transform={`translate(0 ${start})`}>
        {palette.map((color,i)=><rect key={color} x={boundary(i)} width={boundary(i+1)-boundary(i)} height={face} fill={color}/>)}
        {Array.from({length:rows-1},(_,i)=><g key={i} transform={`translate(0 ${(i+1)*step})`}>
          <path d="M0 0h320" stroke="#fff" strokeWidth={Math.min(1.8,step*.24)}/>
          <path d="M0 0h320" stroke="#20352d" strokeOpacity=".48" strokeWidth={Math.min(.7,step*.12)}/>
        </g>)}
        {!full&&<path d={`M0 ${c.faceDown?0:face}h320`} stroke={edge}/>}
      </g>
      <rect y={legs} width={width} height={body+face} fill="none" stroke={edge} rx="2"/>
      {opening&&<g>
        <path d={mount?`M136 0h48v${legs}L${right} ${cavityEnd}H${left}L136 ${legs}Z`:
          `M${left} ${legs}H${right}V${cavityEnd}H${left}Z`} fill={gap} stroke={edge}/>
        {cavityEnd-legs>=44&&<text x="160" y={covered?cavityEnd-26:(legs+end)/2+4} fontSize="12" fontWeight="600" textAnchor="middle" fill="#29483c">{openingLabel}</text>}
      </g>}
      {covered&&<g>
        {palette.map((color,i)=>{
          const x=Math.max(left+5,boundary(i)),w=Math.min(right-5,boundary(i+1))-x;
          return w>0&&<rect key={color} x={x} y={end-patternHeight} width={w} height={patternHeight} fill={color}/>;
        })}
        {Array.from({length:cover.rows-1},(_,i)=><g key={i} transform={`translate(${left+5} ${end-(i+1)*liner})`}>
          <path d="M0 0h102" stroke="#fff" strokeWidth="1.8"/>
          <path d="M0 0h102" stroke="#20352d" strokeOpacity=".48" strokeWidth=".7"/>
        </g>)}
        <rect x={left+5} y={cavityEnd} width={right-left-10} height={liner} fill={c.backing} stroke={edge}/>
        {[left,right-5].map(x=><g key={x}>
          <rect x={x} y={cavityEnd} width="5" height={patternHeight} fill={gap} stroke={edge}/>
          <rect x={x} y={end-liner} width="5" height={liner} fill="none" stroke="#2c4941" strokeWidth="1.4"/>
        </g>)}
        {cavityEnd-legs>=44&&<path d={`M160 ${cavityEnd-21}v15m-4 -4 4 4 4 -4`} stroke="#29483c" strokeWidth="1.5" fill="none"/>}
      </g>}
    </svg>
    <div className="build-plate-row"><div className="build-plate"/><span>Build plate</span></div>
  </div>;
}

export default function PrintCrossSection({config:c,colors=null}) {
  const layers=crossSection(c);
  const {depth,backing,full,backRows,palette,covered,cover}=layers??{};
  return <div className="layer-panel"><span className="eyebrow">PRINT CROSS-SECTION</span>
    {layers?<>
    <LayerDiagram config={c} layers={layers}/>
    <div className="layer-labels">{!full&&<span>{backRows} backing {backRows===1?'layer':'layers'} · {backing.toFixed(2)} mm</span>}<span>{c.colorLayers} colored {c.colorLayers===1?'layer':'layers'} · {depth.toFixed(2)} mm</span></div>
    {covered&&<p><strong>Knockout cover · {cover.thickness.toFixed(2)} mm</strong> · {cover.rows} pattern {cover.rows===1?'layer':'layers'} + 1 backing layer. The outlined tabs connect it to the board on the first layer.</p>}
    <p className="tile-color-status">Project palette · {palette.length} {palette.length===1?'color':'colors'}{colors?.length?` · ${colors.length} on selected tile`:''}</p>
    <p>{hasSpacers(c)?`Total depth: ${boardDepth(c).toFixed(2)} mm. Spacers use the backing filament. `:''}{full?'Artwork colors run through the full tile thickness.':c.faceDown?'Color prints first, against the build plate.':'Backing prints first, then the artwork.'} Diagram not to scale.</p>
  </>:<p className="hint">Set valid layer and board thicknesses to preview the cross-section.</p>}</div>;
}
