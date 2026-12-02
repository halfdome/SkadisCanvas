import ParameterHelp from './ParameterHelp.jsx';

function MainColorPriorities({config:c}){
 const colors=Array.isArray(c.colorDiagnostics?.mainColors)?c.colorDiagnostics.mainColors.filter(color=>color?.tier==='main'&&typeof color.sourceColor==='string'&&/^#[\da-f]{6}$/i.test(color.sourceColor)).slice(0,32):[];
 if(!colors.length)return null;
 return <details className="main-color-priorities">
  <summary>Main colors <span>{colors.length} detected</span></summary>
  <p className="hint">Main areas of color get priority before extra shades. Review each source color and its filament match.</p>
  <ol aria-label="Main artwork colors">{colors.map((color,i)=>{
   const hasSlot=Number.isInteger(color.slot)&&color.slot>=0&&color.slot<c.palette.length;
   const output=hasSlot?c.palette[color.slot]:null,filament=hasSlot?c.filaments?.[color.slot]:null;
   const share=Number.isFinite(color.fraction)?(color.fraction>0&&color.fraction<.01?'<1':String(Math.max(0,Math.min(100,Math.round(color.fraction*100))))):null;
   const edited=output&&typeof color.matchedColor==='string'&&output.toLowerCase()!==color.matchedColor.toLowerCase();
   const status=edited?'Manually changed':color.status==='covered'?(color.matchQuality?.approximate?'Prioritized · approximate':'Prioritized'):color.status==='budget-limited'?'Needs more color slots':'No close match in range';
   return <li key={color.id??i}>
    <div className="main-color-swatches" aria-label={`Source ${color.sourceColor}${output?`, filament ${output}`:''}`}>
     <i style={{background:color.sourceColor}} title={`Source ${color.sourceColor}`}/><span aria-hidden="true">→</span>
     {output?<i style={{background:output}} title={`Filament ${output}`}/>:<span className="main-color-unmatched" aria-label="No reserved match">—</span>}
    </div>
    <div className="main-color-description"><strong>{filament?.colorName??color.sourceColor}</strong><span>{share===null?'':`${share}% of artwork · `}{status}</span></div>
   </li>;
  })}</ol>
 </details>;
}

export default function ColorMappingControls({config:c,onChange,needsMatch}){
 const preserved=c.colorMethod==='preserve';
 return <div className="color-method-controls">
  <label className="select-label">Color matching<ParameterHelp label="Color matching"/>
   <select aria-label="Color matching" value={preserved?'preserve':'classic'} onChange={e=>onChange({colorMethod:e.target.value,lockedColors:e.target.value==='classic'?[]:(c.lockedColors??[]),...(e.target.value==='classic'?{priorityAnchors:undefined}: {})})}>
    <option value="preserve">Preserve artwork</option><option value="classic">Classic matching</option>
   </select>
  </label>
  {preserved&&<>
   <p className="hint">Prioritize the main colors in the visible artwork, then use remaining slots for extra shades.</p>
   {!needsMatch&&<MainColorPriorities config={c}/>}
   <label className="select-label">Texture cleanup<ParameterHelp label="Texture cleanup"/>
    <select aria-label="Texture cleanup" value={c.textureCleanup??'off'} onChange={e=>onChange({textureCleanup:e.target.value})}>
     <option value="off">Off · keep texture</option><option value="light">Light</option><option value="balanced">Balanced</option>
    </select>
   </label>
   <p className="hint">Smooth similar paint shades while retaining strong edges. Check eyes, lettering and small details at the chosen surface detail.</p>
   {!!c.lockedColors?.length&&<p className="hint">{c.lockedColors.length} {c.lockedColors.length===1?'color is':'colors are'} kept when rematching. Uncheck a color to free its slot.</p>}
   {needsMatch&&<p className="color-match-notice" role="status">The crop or print detail changed. Choose Match image colors to update the filament selection.</p>}
   {!needsMatch&&c.colorDiagnostics?.warnings?.length>0&&<div className="color-match-notice" role="status">{c.colorDiagnostics.warnings.map((warning,i)=><p key={i}>{warning}</p>)}</div>}
  </>}
  <p className="hint">Filament swatches approximate screen color. Review a printed sample before making the whole design.</p>
 </div>;
}
