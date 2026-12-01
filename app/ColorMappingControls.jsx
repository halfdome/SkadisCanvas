import ParameterHelp from './ParameterHelp.jsx';

export default function ColorMappingControls({config:c,onChange,needsMatch}){
 const preserved=c.colorMethod==='preserve';
 return <div className="color-method-controls">
  <label className="select-label">Color matching<ParameterHelp label="Color matching"/>
   <select aria-label="Color matching" value={preserved?'preserve':'classic'} onChange={e=>onChange({colorMethod:e.target.value,lockedColors:e.target.value==='classic'?[]:(c.lockedColors??[])})}>
    <option value="preserve">Preserve artwork</option><option value="classic">Classic matching</option>
   </select>
  </label>
  {preserved&&<>
   <p className="hint">Keep distinct color families and choose filament colors for the visible artwork.</p>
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
