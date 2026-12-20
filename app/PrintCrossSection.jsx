import {isKnockout,isPictureBoard,hasSpacers,boardDepth} from '../lib/board-designs.mjs';
import {layerPlan} from '../lib/layers.mjs';

function LayerDiagram({config:c,colors,layers}){
  const {depth,backing,full}=layers;
  const covered=isKnockout(c),spaced=hasSpacers(c),mount=covered&&spaced&&isPictureBoard(c);
  const palette=colors?.length?colors:['#dfe4db'];
  // Enlarge the thin face and liner together so individual print passes remain legible.
  const rows=c.colorLayers,width=320,face=covered?rows*10:full?Math.min(144,Math.max(84,rows*8)):
    Math.min(100,Math.max(84*depth/c.thickness,rows*10));
  const step=face/rows,liner=covered?step:0;
  const body=full?0:Math.max(covered?64:12,88-face);
  const legs=spaced?Math.max(24,Math.min(80,c.spacerHeight*4)):0;
  const top=legs+(c.faceDown?0:face),start=legs+(c.faceDown?body:0);
  const end=legs+body+face;
  const edge='#7d9186',gap='#e4ece6',left=104,right=216;
  const legWidth=mount?156:c.spacerDiameter*2.5;
  const legCenters=mount?[160]:[32,288];
  const label=rows+' colored '+(rows===1?'layer':'layers')+', '+depth.toFixed(2)+' mm. ';
  return <div className="layer-diagram" role="img" aria-label={
    (c.faceDown?'Face-down. ':'Face-up. ')+label+(full?'Color through the full thickness.':'Backing '+backing.toFixed(2)+' mm.')+
    (covered?' Knockout cover with one backing layer and tabs on the first layer.':'')
  }>
    {spaced&&<div className="spacer-dimensions"><span>Spacer height: {c.spacerHeight} mm</span><span>Foot diameter: {c.spacerDiameter} mm per leg</span></div>}
    <svg viewBox={`-1 -1 322 ${end+2}`} aria-hidden="true">
      {spaced&&legCenters.map(x=><g key={x}>
        <rect x={x-legWidth/2} width={legWidth} height={legs+1} rx="2" fill={c.backing} stroke={edge}/>
        <rect x={x-legWidth*.15} width={legWidth*.3} height={legs+1} fill={gap} stroke={edge}/>
      </g>)}
      {!full&&<g>
        <rect y={top} width={width} height={body} fill={c.backing}/>
        {Array.from({length:Math.max(0,Math.floor(body/6)-1)},(_,i)=>
          <path key={i} d={`M0 ${top+6*(i+1)}h320`} stroke="#566e60" strokeOpacity=".14"/>)}
      </g>}
      <g transform={`translate(0 ${start})`}>
        {palette.map((color,i)=><rect key={i} x={i*width/palette.length} width={width/palette.length} height={face} fill={color}/>)}
        {Array.from({length:rows-1},(_,i)=><g key={i} transform={`translate(0 ${(i+1)*step})`}>
          <path d="M0 0h320" stroke="#fff" strokeWidth={Math.min(1.8,step*.24)}/>
          <path d="M0 0h320" stroke="#20352d" strokeOpacity=".48" strokeWidth={Math.min(.7,step*.12)}/>
        </g>)}
        {!full&&<path d={`M0 ${c.faceDown?0:face}h320`} stroke={edge}/>}
      </g>
      <rect y={legs} width={width} height={body+face} fill="none" stroke={edge} rx="2"/>
      {covered&&<g>
        <path d={mount?`M136 0h48v${legs}L${right} ${start-liner}H${left}L136 ${legs}Z`:
          `M${left} ${legs}H${right}V${start-liner}H${left}Z`} fill={gap} stroke={edge}/>
        <rect x={left+5} y={start-liner} width={right-left-10} height={liner} fill={c.backing} stroke={edge}/>
        {[left,right-5].map(x=><g key={x}>
          <rect x={x} y={start-liner} width="5" height={face} fill={gap} stroke={edge}/>
          <rect x={x} y={end-step} width="5" height={step} fill="none" stroke="#2c4941" strokeWidth="1.4"/>
        </g>)}
        <text x="160" y={start-liner-26} fontSize="12" fontWeight="600" textAnchor="middle" fill="#29483c">Knockout</text>
        <path d={`M160 ${start-liner-21}v15m-4 -4 4 4 4 -4`} stroke="#29483c" strokeWidth="1.5" fill="none"/>
      </g>}
    </svg>
    <div className="build-plate-row"><div className="build-plate"/><span>Build plate</span></div>
  </div>;
}

export default function PrintCrossSection({config:c,colors=null}) {
  const layers=layerPlan(c);
  const {depth=0,backing=0,valid=false,full=false}=layers??{};
  const covered=isKnockout(c);
  const show=valid&&(!covered||(c.faceDown&&c.colorLayers<=3&&backing+1e-8>=c.layerHeight));
  return <div className="layer-panel"><span className="eyebrow">PRINT CROSS-SECTION</span>{show?<>
    <LayerDiagram config={c} colors={colors} layers={layers}/>
    <div className="layer-labels">{!full&&<span>Backing · {backing.toFixed(2)} mm</span>}<span>{c.colorLayers} colored {c.colorLayers===1?'layer':'layers'} · {depth.toFixed(2)} mm</span></div>
    {covered&&<p><strong>Knockout cover · {(depth+c.layerHeight).toFixed(2)} mm</strong> including one {c.layerHeight.toFixed(2)} mm backing layer. The outlined tabs connect it to the board on the first layer.</p>}
    <p className="tile-color-status">{colors===null?'Checking selected tile colors…':colors.length?`${colors.length} surface filament ${colors.length===1?'color':'colors'} in selected tile`:'Tile colors unavailable'}</p>
    <p>{hasSpacers(c)?`Total depth: ${boardDepth(c).toFixed(2)} mm. Spacers use the backing filament. `:''}{full?'Artwork colors run through the full tile thickness.':c.faceDown?'Color prints first, against the build plate.':'Backing prints first, then the artwork.'} Diagram not to scale.</p>
  </>:<p className="hint">Set valid layer and board thicknesses to preview the cross-section.</p>}</div>;
}
