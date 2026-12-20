'use client';
import {useState,useEffect,useRef} from 'react';
import ExportTerms from './ExportTerms.jsx';
import SupportLink from './SupportLink.jsx';
import {APP_VERSION,createProvenance} from '../lib/provenance.mjs';
import GeometryWorker from '../lib/export-worker.mjs?worker';
import profiles,{isBambuPrinter} from '../lib/bambu-profiles.mjs';
import {loadProfile} from '../lib/profile-loader.mjs';
import {isBambu} from '../lib/project3mf.mjs';
import {partitionWall} from '../lib/partitions.mjs';
import {printers,printerLimits,plateLayout} from '../lib/printers.mjs';
import {filamentFamilies,matchingCandidates,availableFilaments,matchingFamilies,defaultMatchFamily,filamentWarnings,alignBackingMaterial} from '../lib/filaments.mjs';
import Upload from 'lucide-react/icons/upload';
import Download from 'lucide-react/icons/download';
import Save from 'lucide-react/icons/save';
import FolderOpen from 'lucide-react/icons/folder-open';
import Grid2X2 from 'lucide-react/icons/grid-2x2';
import ImageIcon from 'lucide-react/icons/image';
import ChevronDown from 'lucide-react/icons/chevron-down';
import ArrowUpRight from 'lucide-react/icons/arrow-up-right';
import Check from 'lucide-react/icons/check';
import SlidersHorizontal from 'lucide-react/icons/sliders-horizontal';
import RotateCcw from 'lucide-react/icons/rotate-ccw';
import Box from 'lucide-react/icons/box';
import MousePointer2 from 'lucide-react/icons/mouse-pointer-2';
import {layerPlan} from '../lib/layers.mjs';
import {MAX_COLORS} from '../lib/palette.mjs';
import {knockoutCenters,knockoutMask} from '../lib/knockout-geometry.mjs';
import {knockoutPlan,chooseMountHoles,knockoutTabs,knockoutSide,chooseKnockout,restoreBoardOptions,isKnockout,isPictureBoard,pictureMountHoles,pictureMountDefaults,choosePictureSpacers,hasSpacers,chooseBoardDesign,boardDepth} from '../lib/board-designs.mjs';
import {tileOutline,maxCornerRadius,referenceCornerRadius} from '../lib/corners.mjs';
import spacerOutline from '../lib/spacer-outline.json';
import {referenceSize,spacerFeet,spacerSlots,resizeCoordinate} from '../lib/spacer-layout.mjs';
import ParameterHelp from './ParameterHelp.jsx';
import ColorMappingControls from './ColorMappingControls.jsx';
import ActionButton from './ActionButton.jsx';
import SeamDiagram from './SeamDiagram.jsx';
import PrintCrossSection from './PrintCrossSection.jsx';
import PrintGuide from './PrintGuide.jsx';
import TileFilaments from './TileFilaments.jsx';
import useAutomaticUsage from './useAutomaticUsage.jsx';
import {usageConfigKey} from '../lib/usage-calculation.mjs';
import {MatchedPalette} from './PreviewPalette.jsx';
import {previewPalette,sourceShares} from '../lib/preview-palette.mjs';
import BoardStylePreview,{KnockoutPreview} from './BoardStylePreview.jsx';
import PrimeTowerPreview from './PrimeTowerPreview.jsx';
import {saveSettingsAs} from '../lib/settings-file.mjs';
import {defaults,validate,validatePreview,dimensions,slots,seamSlots,inspectStl,makeStl,boardShape,extrude} from '../lib/geometry.mjs';
import {artworkAccept,takeArtworkFile,readArtworkFile} from '../lib/artwork-upload.mjs';
import {zoomArtwork,panArtwork,paintImage,quantize,originalPalette,sampleTile,mappingPalette,matchArtwork,mappedArtwork,paintMappedArtwork,artworkMatchKey} from '../lib/image.mjs';
import {hasLabelRoom,tileName} from '../lib/tile-label.mjs';
import {GeometryHint} from './SurfaceDetailExample.jsx';
import {detailHint} from '../lib/artwork-guidance.mjs';
import {vectorEnabled} from '../lib/vector-artwork.mjs';
import {preservesArtwork,displaySourcePalette} from '../lib/artwork-colors.mjs';

function pixelDetail(c){
  // Keep the requested spacing when switching modes if the square cells fit.
  return [c.pixel,.8,1,2,4,8].find(step=>{
    const cells=Math.ceil(c.width/step)*Math.ceil(c.height/step);
    return step>=c.pixel&&cells<=160000&&cells*c.rows*c.cols<=1500000;
  })??c.pixel;
}
function save(data,name,type='application/octet-stream'){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
function Field({label,value,onChange,min,max,step=1,unit='mm',disabled=false,helpText}){return <label className="field"><span>{label}<ParameterHelp label={label} text={helpText}/></span><div><input type="number" aria-label={label} disabled={disabled} value={value} min={min} max={max} step={step} onChange={e=>onChange(e.target.value===''?'':Number(e.target.value))}/><small>{unit}</small></div></label>;}
function CornerDetail({radius}){
  const valid=Number.isFinite(radius)&&radius>=0&&radius<=maxCornerRadius;
  return <div className="corner-detail">
    <span>Corner detail</span>
    <svg viewBox="0 0 144 44" role="img" aria-label={valid?(radius?`Enlarged corner with a ${radius} mm radius`:'Square corner'):'Invalid corner radius'}>
      {valid&&<>
        <path d="M22 44V6H144" fill="none" stroke="#91a398" strokeDasharray="3 3"/>
        <rect x="22" y="6" width="170" height="86" rx={radius*3.4} fill="#dce7de" stroke="#304f4a" strokeWidth="1.6"/>
      </>}
    </svg>
  </div>;
}
function Section({n,title,children}){return <section className="control-section"><h2><span>{n}</span>{title}</h2>{children}</section>;}
function FilamentPicker({label,color,choice,onChange,printer}){
  const family=choice?.family||'Custom / other brand',data=filamentFamilies[family]||filamentFamilies['Custom / other brand'];
  const choices=availableFilaments(printer);
  return <div className="filament-picker"><div className="filament-row"><label><input type="color" aria-label={`${label} display color`} value={color} onChange={e=>onChange(e.target.value,{family,colorName:'Custom color'})}/><strong>{label}</strong><ParameterHelp label="Display color"/></label><ParameterHelp label="Filament type"/><select aria-label={`${label} filament type`} value={family} onChange={e=>{const next=e.target.value;const preset=filamentFamilies[next].colors.find(([,hex])=>hex===color);onChange(color,{family:next,colorName:preset?.[0]||'Custom color'});}}>{!choices.includes(family)&&<option disabled value={family}>{family} (unavailable)</option>}{choices.map(f=><option key={f}>{f}</option>)}</select></div><ParameterHelp label="Filament color"/><select className="color-preset" aria-label={`${label} filament color`} value={choice?.colorName||'Custom color'} onChange={e=>{const match=data.colors.find(([n])=>n===e.target.value);onChange(match?match[1]:color,{family,colorName:e.target.value});}}><option>Custom color</option>{data.colors.map(([name])=><option key={name}>{name}</option>)}</select></div>;
}
export default function Studio(){
const [c,setC]=useState({...defaults,pixel:.4,artworkGeometry:'vector',colorMethod:'preserve',textureCleanup:'balanced',lockedColors:[]}),[image,setImage]=useState(null),[imageName,setImageName]=useState('Coastal sunrise · sample illustration'),[selected,setSelected]=useState(0),[view,setView]=useState('print'),[showGrid,setShowGrid]=useState(true),[busy,setBusy]=useState(false),[progress,setProgress]=useState(''),[notice,setNotice]=useState(''),[stl,setStl]=useState(null),[help,setHelp]=useState(false),[adjusting,setAdjusting]=useState(false);
const [tileColors,setTileColors]=useState(null),[tileFilaments,setTileFilaments]=useState(null);
const [profileState,setProfileState]=useState({key:'',error:''}),[profileAttempt,setProfileAttempt]=useState(0);
useEffect(()=>{let active=true;setProfileState({key:c.printer,error:''});loadProfile(c.printer).then(()=>{if(active)setProfileState({key:c.printer,ready:true,error:''});}).catch(()=>{if(active)setProfileState({key:c.printer,error:'Printer settings could not be downloaded. Check your connection and retry.'});});return()=>{active=false;};},[c.printer,profileAttempt]);
const [termsMode,setTermsMode]=useState(null),[termsAccepted,setTermsAccepted]=useState(null);
const [tileAttempt,setTileAttempt]=useState(0);
const [tileUsage,setTileUsage]=useState(null),[usageError,setUsageError]=useState('');
const [colorShares,setColorShares]=useState([]);
const [customUndo,setCustomUndo]=useState(null);
const [uploadStatus,setUploadStatus]=useState({phase:'idle',text:''});
const previewArea=useRef(null),[previewSize,setPreviewSize]=useState({width:600,height:500});
const cropDrag=useRef(null),tileCanvas=useRef(null);
const [selectionFlash,setSelectionFlash]=useState(0);
const selectTile=value=>{setSelected(value);setSelectionFlash(n=>n+1);};
const canvas=useRef(null),worker=useRef(null),exportId=useRef(0),uploadId=useRef(0),imageInput=useRef(null),projectInput=useRef(null);
const setKnockout=enabled=>setC(prev=>chooseKnockout(prev,enabled));
const patch=(key,value)=>setC(prev=>({...prev,[key]:value}));
let limits;try{limits=printerLimits(c);}catch{}
let previewError='';try{validatePreview(c);}catch(e){previewError=e.message;}
let error='',placement;try{validate(c);if(isBambu(c))placement=plateLayout(c);}catch(e){error=e.message;}if(isBambuPrinter(c.printer)&&!profiles[c.printer])error=profileState.key===c.printer&&profileState.error||'Loading printer settings…';const d=dimensions(c),total=c.cols*c.rows;
const estimate=useAutomaticUsage(c,image,error),wallUsage=estimate.usage;
const usageKey=usageConfigKey(c);
const [textureStep,setTextureStep]=useState(null);
const [previewWarning,setPreviewWarning]=useState('');
const regions=isBambu(c)?partitionWall(c.cols,c.rows):[];
const materials=filamentWarnings(c,wallUsage?.materials??[]),layers=layerPlan(c);
const plaPetgWarning='Do not mix PLA and PETG in the same board. They do not fuse reliably and can separate. Use the same material for all surface colors and the backing.';
useEffect(()=>{const img=new window.Image();img.onload=()=>{if(uploadId.current)return;setImage(img);setC(prev=>({...prev,...matchArtwork(img,prev)}));};img.src='/sample.svg';return()=>worker.current?.terminate();},[]);
useEffect(()=>{const el=previewArea.current;if(!el)return;const observer=new ResizeObserver(([entry])=>setPreviewSize({width:entry.contentRect.width,height:entry.contentRect.height}));observer.observe(el);return()=>observer.disconnect();},[]);
useEffect(()=>{
 const el=canvas.current;if(!el)return;
 const wheel=e=>{
  if((view!=='original'&&!adjusting)||busy||previewError||!image||cropDrag.current||e.ctrlKey||e.metaKey||!e.deltaY)return;
  e.preventDefault();
  const rect=el.getBoundingClientRect(),delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?rect.height:1);
  setC(prev=>({...prev,...zoomArtwork(image,prev,delta,(e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)}));
 };
 el.addEventListener('wheel',wheel,{passive:false});return()=>el.removeEventListener('wheel',wheel);
},[image,view,adjusting,busy,previewError]);
useEffect(()=>{
 setTextureStep(null);
 if(!image){setColorShares([]);return;}
 try{
  if(preservesArtwork(c)||vectorEnabled(c)){
   const raster=mappedArtwork(image,c);
   if(raster.textureAdjusted)setTextureStep(raster.step);
   setColorShares(sourceShares(raster.labels,c.palette.length));return;
  }
  const source=mappingPalette(c),sample=document.createElement('canvas'),scale=Math.min(1,256/Math.max(image.width,image.height));sample.width=Math.max(1,Math.round(image.width*scale));sample.height=Math.max(1,Math.round(image.height*scale));const ctx=sample.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(image,0,0,sample.width,sample.height);setColorShares(sourceShares(quantize(ctx.getImageData(0,0,sample.width,sample.height).data,source,source.length),source.length));}catch{setColorShares([]);}},[image,usageKey]);
useEffect(()=>{if(selected>=total)setSelected(0);},[total,selected]);
useEffect(()=>{if(!image||previewError||!canvas.current)return;const can=canvas.current;const max=1100,scale=Math.min(max/d.width,max/d.height);can.width=Math.round(d.width*scale);can.height=Math.round(d.height*scale);const ctx=can.getContext('2d',{willReadFrequently:true});paintImage(ctx,image,c,can.width,can.height,view!=='original');
let mapped=false;
setPreviewWarning('');
if(view!=='original'&&(vectorEnabled(c)||(preservesArtwork(c)&&!error))){
 try{setPreviewWarning(paintMappedArtwork(ctx,image,c,can.width,can.height,view==='source'));mapped=true;}
 catch(e){paintImage(ctx,image,c,can.width,can.height);setPreviewWarning(`Showing original artwork. ${e.message}`);}
}
else if(view!=='original'){const raw=ctx.getImageData(0,0,can.width,can.height),labels=quantize(raw.data,mappingPalette(c),c.palette.length),colors=[...(view==='source'?displaySourcePalette(c):c.palette),c.backing].map(h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)));for(let i=0;i<labels.length;i++){raw.data.set([...colors[labels[i]],255],i*4);}ctx.putImageData(raw,0,0);}
const sx=can.width/d.width,sy=can.height/d.height;ctx.fillStyle='#ebe8e1';for(let row=0;row<c.rows;row++)for(let col=0;col<c.cols;col++){const ox=col*(c.width+c.gap),oy=row*(c.height+c.gap);if(col<c.cols-1)ctx.fillRect((ox+c.width)*sx,oy*sy,c.gap*sx,c.height*sy);if(row<c.rows-1)ctx.fillRect(ox*sx,(oy+c.height)*sy,(c.width+c.gap)*sx,c.gap*sy);paintBoardMask(ctx,c,col,row,ox,oy,sx,sy);if(showGrid){ctx.strokeStyle='#ffffff80';ctx.lineWidth=0.7;ctx.beginPath();ctx.roundRect(ox*sx,oy*sy,c.width*sx,c.height*sy,c.cornerRadius*Math.min(sx,sy));ctx.stroke();}}
const col=selected%c.cols,row=Math.floor(selected/c.cols);if(tileCanvas.current){const tile=tileCanvas.current;tile.width=400;tile.height=Math.round(400*c.height/c.width);const tc=tile.getContext('2d');if(mapped&&vectorEnabled(c)){paintMappedArtwork(tc,image,c,tile.width,tile.height,view==='source',{x:col*(c.width+c.gap),y:row*(c.height+c.gap),width:c.width,height:c.height});paintBoardMask(tc,c,col,row,0,0,tile.width/c.width,tile.height/c.height);}else tc.drawImage(can,col*(c.width+c.gap)*sx,row*(c.height+c.gap)*sy,c.width*sx,c.height*sy,0,0,tile.width,tile.height);}ctx.strokeStyle='#f5a45a';ctx.lineWidth=3;ctx.beginPath();ctx.roundRect(col*(c.width+c.gap)*sx+1.5,row*(c.height+c.gap)*sy+1.5,c.width*sx-3,c.height*sy-3,Math.max(0,c.cornerRadius*Math.min(sx,sy)-1.5));ctx.stroke();
},[c,image,selected,view,showGrid,previewError,error]);
useEffect(()=>{
  setTileColors(null);setTileFilaments(null);setTileUsage(null);setUsageError('');
  if(!image||error){setTileFilaments([]);setUsageError(error||'Waiting for artwork.');return;}
  let w,active=true;
  const timer=setTimeout(()=>{try{
    const col=selected%c.cols,row=Math.floor(selected/c.cols),sample={col,row,...sampleTile(image,c,col,row)};
    w=new GeometryWorker();w.onmessage=({data})=>{if(!active)return;if(data.surfaceColors){setTileColors(data.surfaceColors);setTileFilaments(data.filaments);setTileUsage(data.usage||null);setUsageError(data.usageError||'');w.terminate();}if(data.error){setTileColors([]);setTileFilaments([]);setUsageError(data.error);w.terminate();}};
    w.onerror=()=>{if(!active)return;setTileColors([]);setTileFilaments([]);setUsageError('Calculation failed.');w.terminate();};w.postMessage({config:c,samples:[sample],mode:'colors',profile:profiles[c.printer]});
  }catch(e){setTileColors([]);setTileFilaments([]);setUsageError(e.message||'Calculation failed.');}},180);
  return()=>{active=false;clearTimeout(timer);w?.terminate();};
},[usageKey,image,selected,error,tileAttempt]);
async function loadImage(file){
 if(!file)return;
 const id=++uploadId.current;
 setUploadStatus({phase:'loading',text:`Reading ${file.name}…`});
 try{
  const img=await readArtworkFile(file);
  if(id!==uploadId.current)return;
  // Extract before changing React state so unreadable/empty artwork cannot
  // replace the existing image or throw from a deferred state updater.
  const next={...c,zoom:1,panX:50,panY:50};
  const matched=matchArtwork(img,next);
  setCustomUndo(null);setImage(img);setImageName(file.name);setAdjusting(true);setView('original');
  setC(prev=>({...prev,zoom:1,panX:50,panY:50,...matched}));
  setUploadStatus({phase:'loaded',text:`Loaded ${file.name}. Drag or scroll the preview to adjust it.`});
 }catch(e){if(id===uploadId.current)setUploadStatus({phase:'error',text:e.message});}
}

function extract(){try{const palette=originalPalette(image,c.colorCount??c.palette.length);setCustomUndo(prev=>prev??structuredClone({palette:c.palette,sourcePalette:c.sourcePalette,assignmentPalette:c.assignmentPalette,priorityAnchors:c.priorityAnchors,filaments:c.filaments,colorCount:c.colorCount,colorMethod:c.colorMethod,textureCleanup:c.textureCleanup,lockedColors:c.lockedColors,colorDiagnostics:c.colorDiagnostics,matchedArtworkKey:c.matchedArtworkKey}));setC(prev=>({...prev,colorCount:palette.length,sourcePalette:palette,assignmentPalette:undefined,priorityAnchors:undefined,colorMethod:'classic',lockedColors:[],colorDiagnostics:undefined,palette,filaments:palette.map(()=>({family:'Custom / other brand',colorName:'Custom color'}))}));setNotice('Image colors applied as custom filaments. Use Undo custom filaments to restore your previous matches.');}catch(e){setNotice(e.message);}}
function undoCustom(){if(!customUndo)return;setC(prev=>({...prev,...customUndo}));setCustomUndo(null);setNotice('Previous surface colors and filament assignments restored.');}
async function exportTiles(mode,acceptedAt=termsAccepted){if(error||!image||busy)return;if(!acceptedAt){setTermsMode(mode);return;}const run=++exportId.current;setBusy(true);setNotice('');setProgress('Sampling artwork…');try{const config={...structuredClone(c),provenance:createProvenance(acceptedAt),exportTile:{col:selected%c.cols,row:Math.floor(selected/c.cols)}},samples=[];const indices=mode==='blank'?[]:mode==='selected'?[selected]:Array.from({length:total},(_,i)=>i);for(const i of indices){if(run!==exportId.current)return;const col=i%config.cols,row=Math.floor(i/config.cols);samples.push({col,row,...sampleTile(image,config,col,row)});await new Promise(r=>setTimeout(r,0));}if(run!==exportId.current)return;const w=new GeometryWorker();worker.current=w;w.onmessage=({data})=>{if(data.stage)setProgress(data.stage);if(data.progress)setProgress(`Building tile ${data.progress} of ${data.total}…`);if(data.error){setNotice(`Export failed: ${data.error}`);setBusy(false);w.terminate();}if(data.done){save(data.done,mode==='blank'?'skadis-fit-test.stl':mode==='selected'?`skadis-ONE-TILE-${vectorEnabled(config)?'vector-':''}${samples[0].row+1}-${samples[0].col+1}.zip`:`skadis-ENTIRE-WALL-${vectorEnabled(config)?'vector-':''}${config.printer||'custom'}-${config.cols}x${config.rows}-${samples.length}-tiles.${data.format}`);setBusy(false);setNotice(mode==='blank'?'Blank tile downloaded.':mode==='selected'?`Tile R${samples[0].row+1}/C${samples[0].col+1} exported: 3MF and STL parts.`:`Export complete: ${data.tileCount} ${data.tileCount===1?'tile':'tiles'} in ${data.projectCount} 3MF ${data.projectCount===1?'file':'files'}${data.format==='zip'?' in one ZIP.':'.'}`);w.terminate();}};w.onerror=e=>{setNotice('Export failed. Try a larger mm/pixel setting.');setBusy(false);w.terminate();};w.postMessage({config,samples,mode,profile:profiles[config.printer]});}catch(e){setNotice(e.message);setBusy(false);}}
async function loadStl(file){if(!file)return;try{if(file.size>50000000)throw Error('STL limit is 50 MB.');setStl({name:file.name,...inspectStl(await file.arrayBuffer())});}catch(e){setNotice(e.message);}}
function blankStl(){exportTiles('blank');}
async function loadSettings(file){try{const data=JSON.parse(await file.text());if(data.version!==1)throw Error('Unsupported project settings version.');data.config=restoreBoardOptions(data.config);await loadProfile(data.config.printer);validate(data.config);setCustomUndo(null);setC({...data.config,colorCount:data.config.colorCount??data.config.palette.length});setNotice('Settings restored. Check the crop and filament colors before exporting.');}catch(e){setNotice(`Could not load settings: ${e.message}`);}}
function paintBoardMask(ctx,c,col,row,ox,oy,sx,sy){ctx.fillStyle='#ebe8e1';ctx.save();ctx.beginPath();ctx.rect(ox*sx,oy*sy,c.width*sx,c.height*sy);ctx.clip();
if(hasSpacers(c)||c.cornerRadius){
  ctx.beginPath();
  ctx.rect(ox*sx,oy*sy,c.width*sx,c.height*sy);
  const rings=hasSpacers(c)?spacerPreviewOutline(c):[tileOutline(c)];
  for(const ring of rings){ring.forEach(([x,y],i)=>{const px=(ox+c.width-x)*sx,py=(oy+c.height-y)*sy;i?ctx.lineTo(px,py):ctx.moveTo(px,py);});ctx.closePath();}ctx.fill('evenodd');
}
if(!hasSpacers(c)&&isPictureBoard(c)&&!isKnockout(c)){for(const [x,y] of pictureMountHoles(c)){ctx.beginPath();ctx.ellipse((ox+x)*sx,(oy+c.height-y)*sy,(c.mountHoleDiameter??pictureMountDefaults.mountHoleDiameter)/2*sx,(c.mountHoleDiameter??pictureMountDefaults.mountHoleDiameter)/2*sy,0,0,Math.PI*2);ctx.fill();}}
if(isKnockout(c)){
  const gaps=knockoutMask(c);
  ctx.fillStyle='#263832b3';
  ctx.beginPath();
  for(const [x,y] of knockoutCenters(c,col,row))for(const ring of gaps){
    ring.forEach(([u,v],i)=>{
      const px=(ox+x+u)*sx,py=(oy+c.height-y-v)*sy;
      if(i)ctx.lineTo(px,py);else ctx.moveTo(px,py);
    });
    ctx.closePath();
  }
  ctx.fill();
}else if(!hasSpacers(c)&&!isPictureBoard(c))for(const [x,y] of slots(c,col,row)){ctx.beginPath();ctx.roundRect((ox+x-c.slotWidth/2)*sx,(oy+c.height-y-c.slotHeight/2)*sy,c.slotWidth*sx,c.slotHeight*sy,c.slotWidth/2*Math.min(sx,sy));ctx.fill();}ctx.restore();}
function spacerPreviewOutline(config){
 if(config.cornerRadius===referenceCornerRadius&&!isKnockout(config)&&!isPictureBoard(config)&&Math.abs(config.width-referenceSize.width)<1e-6&&Math.abs(config.height-referenceSize.height)<1e-6)return spacerOutline;
 const bounds=ring=>{const xs=ring.map(p=>p[0]),ys=ring.map(p=>p[1]);return [(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];};
 const slot=spacerOutline.find(r=>{const [x,y]=bounds(r);return Math.abs(x-80)<.1&&Math.abs(y-100.04)<.1&&r.length>20;});
 const [sx,sy]=bounds(slot),bore=spacerOutline[1],[bx,by]=bounds(bore);
 const outline=config.cornerRadius===referenceCornerRadius
   ?spacerOutline[0].map(([x,y])=>[resizeCoordinate(x,referenceSize.width,config.width),resizeCoordinate(y,referenceSize.height,config.height)])
   :tileOutline(config);
 return [outline,...(isPictureBoard(config)||isKnockout(config)?[]:spacerSlots(config)).map(([x,y])=>slot.map(([px,py])=>[px+x-sx,py+y-sy])),...(isPictureBoard(config)&&(!config.mountHoles||isKnockout(config))?[]:spacerFeet(config)).map(([x,y])=>bore.map(([px,py])=>[px+x-bx,py+y-by]))];
}
function chooseFilament(index,color,choice){if(index>=0)setCustomUndo(null);setC(prev=>index<0?{...prev,backing:color,backingFilament:choice,backingLocked:true}:alignBackingMaterial({...prev,palette:prev.palette.map((v,i)=>i===index?color:v),filaments:Array.from({length:prev.palette.length},(_,i)=>i===index?choice:prev.filaments?.[i]||{family:'Custom / other brand',colorName:'Custom color'}),lockedColors:(prev.lockedColors??[]).flatMap(h=>h.toLowerCase()===prev.palette[index].toLowerCase()?(matchingCandidates(prev.matchFamily??defaultMatchFamily,prev.printer).some(f=>f.color.toLowerCase()===color.toLowerCase())?[color.toLowerCase()]:[]):[h])},choice.family));}
function matchBambu(count=c.colorCount??c.palette.length,family=c.matchFamily??defaultMatchFamily,printer=c.printer,changes={}){
 try{
  const next={...c,...changes,printer,colorCount:count,matchFamily:family},matched=matchArtwork(image,next);
  setCustomUndo(null);setC(prev=>({...prev,...next,...matched}));setView('print');
  setNotice(`Palette updated: ${new Set(matched.palette.map(h=>h.toLowerCase())).size} filament colors. Review important details in Filament preview.`);
 }catch(e){setNotice(e.message);}
}
function keepFilament(color,keep){setC(prev=>({...prev,lockedColors:keep?[...new Set([...(prev.lockedColors??[]),color.toLowerCase()])]:(prev.lockedColors??[]).filter(h=>h.toLowerCase()!==color.toLowerCase())}));}

function choosePrinter(printer){
  const count=printers[printer].colorCount??c.colorCount;
  const family=matchingFamilies(printer).includes(c.matchFamily)?c.matchFamily:defaultMatchFamily;
  if(image)matchBambu(count,family,printer);else setC(prev=>({...prev,printer,colorCount:count,matchFamily:family}));
}
const selectedName=`R${String(Math.floor(selected/c.cols)+1).padStart(2,'0')}-C${String(selected%c.cols+1).padStart(2,'0')}`;
const palettePreview=previewPalette(c,colorShares,wallUsage);
const eligibleColors=new Set(matchingCandidates(c.matchFamily??defaultMatchFamily,c.printer).map(f=>f.color.toLowerCase()));
const cropNeedsMatch=preservesArtwork(c)&&c.matchedArtworkKey&&c.matchedArtworkKey!==artworkMatchKey(c);
return <div className="app-shell">{termsMode&&<ExportTerms onClose={()=>setTermsMode(null)} onAccept={termsMode==='review'?undefined:acceptedAt=>{const mode=termsMode;setTermsAccepted(acceptedAt);setTermsMode(null);exportTiles(mode,acceptedAt);}}/>}<div className="workspace"><aside className="controls" aria-label="Design controls" tabIndex={0}><header><a className="brand" href="/" aria-label="Skadis Canvas home"><span className="brand-mark">s<span>·</span></span><div>Skadis<span>CANVAS <small className="release-badge" aria-label={`Version ${APP_VERSION}`}>v{APP_VERSION}</small></span></div></a><ActionButton className="print-guide-link" onClick={()=>setHelp(true)}>Print guide <ArrowUpRight size={13}/></ActionButton></header><fieldset disabled={busy}>
<div className="printer-card"><h2 className="printer-heading"><span>01</span>Printer</h2><label className="select-label">Printer model<ParameterHelp label="Printer"/><select aria-label="Printer" value={c.printer||'custom'} onChange={e=>choosePrinter(e.target.value)}>{Object.entries(printers).map(([id,p])=><option key={id} value={id}>{p.name}</option>)}</select></label>{isBambuPrinter(c.printer)&&!profiles[c.printer]&&<p className="hint" role="status">{profileState.error||'Loading printer settings…'}{profileState.error&&<ActionButton onClick={()=>setProfileAttempt(n=>n+1)}>Retry printer settings</ActionButton>}</p>}{limits&&<><p className="hint">Build volume: {limits.width} × {limits.depth} × {limits.height} mm</p><p className="hint usable-area">Usable maximum tile area: <strong>{Math.max(40,Math.floor(limits.usableWidth))} × {Math.max(40,Math.floor(limits.usableDepth))} mm</strong> <small>*Space is reserved for the purge tower and edge / brim margins.</small></p>{isBambu(c)?<div className="prime-tower-control"><label className="select-label">Prime tower style<ParameterHelp label="Prime tower style" text="Automatic tries the standard tower first and uses a wide, shallow wall-style tower when needed. Choose a style to keep it in the exported Bambu project. A single-filament print needs no tower."/><select aria-label="Prime tower style" value={c.primeTowerStyle??'auto'} onChange={e=>patch('primeTowerStyle',e.target.value)}><option value="auto">Automatic</option><option value="standard">Standard</option><option value="wall">Wall-style</option></select></label><PrimeTowerPreview config={c} style={c.primeTowerStyle??'auto'} placement={placement} limits={limits}/></div>:<p className="hint">Arrange the build plate in your slicer</p>}<ActionButton className="text-button" onClick={()=>{setC(prev=>({...prev,width:Math.max(40,Math.floor(limits.usableWidth)),height:Math.max(40,Math.floor(limits.usableDepth))}));setNotice('Board dimensions updated to fit the build area.');}}>Use maximum tile size</ActionButton></>}<details><ActionButton as="summary">Build plate settings <ChevronDown size={14}/></ActionButton>{c.printer==='custom'&&<div className="field-grid"><Field label="Bed width" value={c.bedWidth??256} min={40} max={1000} onChange={v=>patch('bedWidth',v)}/><Field label="Bed depth" value={c.bedDepth??256} min={40} max={1000} onChange={v=>patch('bedDepth',v)}/><Field label="Build height" value={c.bedHeight??256} min={1} max={1000} onChange={v=>patch('bedHeight',v)}/></div>}<div className="field-grid"><Field label="Edge / brim margin" value={c.bedMargin??5} min={0} max={50} onChange={v=>patch('bedMargin',v)}/><Field label="Minimum tower clearance" value={c.towerReserve??0} min={0} max={150} onChange={v=>patch('towerReserve',v)}/></div><p className="hint">0 uses the calculated tower footprint, sizing buffer and 3 mm separation. Increase this value to reserve more space. {limits?.excludeLeft?' Includes clearance for the cutter exclusion zone.':''}</p></details></div>
<Section n="02" title="Board dimensions"><div className="field-grid"><Field label="Columns" value={c.cols} min={1} max={20} unit="tiles" onChange={v=>patch('cols',v)}/><Field label="Rows" value={c.rows} min={1} max={20} unit="tiles" onChange={v=>patch('rows',v)}/><Field label="Board width" value={c.width} min={hasSpacers(c)?50:40} max={500} onChange={v=>patch('width',v)}/><Field label="Board height" value={Math.round(c.height*100)/100} min={hasSpacers(c)?50:40} max={500} onChange={v=>patch('height',v)}/><Field disabled={hasSpacers(c)} label="Board thickness" value={c.thickness} min={1} max={20} step={0.2} onChange={v=>patch('thickness',v)}/><Field label="Tile gap" value={c.gap} min={0} max={20} step={0.5} onChange={v=>patch('gap',v)}/>
</div><div className="dimension-note"><Grid2X2 size={18}/><div><span>Total wall size (W × H)</span><strong>{previewError?'Check board dimensions':`${d.width.toLocaleString()} × ${d.height.toLocaleString()} mm`}</strong></div></div><div className="board-design" role="group" aria-label="Board style"><label className="select-label">Board style<ParameterHelp label="Board style"/><select aria-label="Board style" value={c.boardDesign??defaults.boardDesign} onChange={e=>{setC(prev=>chooseBoardDesign(prev,e.target.value));setStl(null);}}><option value="full-flat-board">Full flat board</option><option value="board-with-spacers">Board with spacers</option><option value="solid-picture-board">Solid picture board</option></select></label>
<div className="field-grid">
  <Field label="Corner radius" value={c.cornerRadius} min={0} max={maxCornerRadius} step={0.5} onChange={v=>patch('cornerRadius',v)}/>
  <CornerDetail radius={c.cornerRadius}/>
</div>
<BoardStylePreview config={c}/>
{isPictureBoard(c)?<><p className="hint">A continuous picture across solid tiles, with no hook slots.</p><label className="toggle-setting"><input type="checkbox" aria-label="Mounting spacers" checked={!!c.mountSpacers} onChange={e=>setC(prev=>choosePictureSpacers(prev,e.target.checked))}/>Mounting spacers<ParameterHelp label="Mounting spacers"/></label><label className="toggle-setting"><input type="checkbox" aria-label="Mounting holes" checked={!!c.mountHoles} onChange={e=>setC(prev=>chooseMountHoles(prev,e.target.checked))}/>Mounting holes<ParameterHelp label="Mounting holes"/></label>{c.mountHoles&&!hasSpacers(c)&&<><div className="field-grid"><Field label="Mounting-hole diameter" value={c.mountHoleDiameter??pictureMountDefaults.mountHoleDiameter} min={2} max={12} step={0.5} onChange={v=>patch('mountHoleDiameter',v)}/><Field label="Mounting-hole inset" value={c.mountHoleInset??pictureMountDefaults.mountHoleInset} min={4} max={Math.floor(Math.min(c.width,c.height)/2-3)} step={0.5} onChange={v=>patch('mountHoleInset',v)}/></div><p className="hint">Inset is measured from each edge to the hole center.</p></>}{hasSpacers(c)&&<p className="hint">{c.mountHoles?'Mounting holes follow the taper of each spacer bore.':'The picture surface stays unbroken; the hollow legs are closed at the front.'}</p>}</>:!hasSpacers(c)?<p className="hint"><span className="default-badge">Default</span>Flat pegboard with configurable slots.</p>:null}{hasSpacers(c)&&<><div className="field-grid"><Field label="Spacer height" value={c.spacerHeight} min={2} max={40} step={0.5} onChange={v=>patch('spacerHeight',v)}/><Field label="Spacer diameter" value={c.spacerDiameter} min={10} max={20} step={0.5} onChange={v=>patch('spacerDiameter',v)}/></div><p className="hint">Width and height are adjustable; the four legs follow the corners. Spacer height is the clearance behind the board. Diameter is the outer diameter of each leg. Defaults: 10 mm height · 15 mm diameter per leg.</p><ActionButton className="text-button" onClick={()=>setC(prev=>({...prev,spacerHeight:10,spacerDiameter:15}))}>Reset spacers</ActionButton></>}
<label className="toggle-setting">
  <input type="checkbox" aria-label="Knockout covers" aria-describedby="knockout-description" checked={isKnockout(c)} disabled={isPictureBoard(c)&&!c.mountHoles} onChange={e=>setKnockout(e.target.checked)}/>
  Knockout covers<ParameterHelp label="Knockout covers"/>
</label>
<p className="hint" id="knockout-description">
  {isPictureBoard(c)?<>
    {!c.mountHoles&&<>Turn on <strong>Mounting holes</strong> first. </>}
    Print removable covers over the four mounting holes. Each cover has {knockoutTabs(c)} tabs and a 0.30 mm gap. Press from the <strong>{knockoutSide(c)}</strong> with a blunt hex key before mounting.
  </>:<>
    Print artwork over the hook slots. Press out only the covers you need with a blunt hex key. {hasSpacers(c)?'Mounting holes stay open.':'Slots near tile edges are skipped.'}
  </>}
</p>
{isKnockout(c)&&<div className="knockout-layers">
  <label className="select-label">Knockout pattern layers<ParameterHelp label="Knockout pattern layers"/>
    <select aria-label="Knockout pattern layers" aria-describedby="knockout-stack" value={c.knockoutLayers} onChange={e=>patch('knockoutLayers',Number(e.target.value))}>
      {[1,2,3].map(n=><option key={n} value={n}>{n} {n===1?'layer':'layers'}</option>)}
    </select>
  </label>
  <p className="hint" id="knockout-stack">Canvas adds one solid layer of the backing color.{knockoutPlan(c).valid&&<> <strong>{knockoutPlan(c).thickness.toFixed(2)} mm</strong> per cover.</>}</p>
</div>}
{!isPictureBoard(c)&&<KnockoutPreview/>}
</div>{!hasSpacers(c)&&!isPictureBoard(c)&&<>{!isKnockout(c)&&<div className="seam-setting"><label className="select-label">Seam alignment<ParameterHelp label="Seam alignment"/><select aria-label="Seam alignment" value={c.edgeSlots===false?"inset":"shared"} onChange={e=>patch("edgeSlots",e.target.value==="shared")}><option value="shared">Shared edge slots</option><option value="inset">Inset slots</option></select></label><div className="seam-explanation"><SeamDiagram shared={c.edgeSlots!==false}/><p className="hint"><strong>{c.edgeSlots!==false?'Shared edge slots: ':'Inset slots: '}</strong>{c.edgeSlots!==false?'Neighboring tiles complete the slots at their seams. Use pitch-aligned dimensions for regular half-slots.':'The hole pattern is shifted inward. Some slots may still meet tile edges depending on board dimensions.'}</p></div></div>}<details><ActionButton as="summary">Hole pattern <ChevronDown size={14}/></ActionButton><div className="field-grid"><Field label="Slot width" value={c.slotWidth} min={2} max={10} step={0.1} onChange={v=>patch('slotWidth',v)}/><Field label="Slot height" value={c.slotHeight} min={5} max={30} step={0.1} onChange={v=>patch('slotHeight',v)}/><Field label="Pattern pitch" value={c.pitch} min={20} max={80} onChange={v=>patch('pitch',v)}/></div><p className="hint">{isKnockout(c)?'Use 5 × 15 mm slots at 40 mm pitch for the standard inset pattern.':'For evenly shared edge slots, use board dimensions that are multiples of the pattern pitch.'}</p></details></>}</Section>
<Section n="03" title="Artwork"><input ref={imageInput} hidden type="file" accept={artworkAccept} onChange={e=>loadImage(takeArtworkFile(e.currentTarget))}/><ActionButton className="upload" onClick={()=>imageInput.current.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();loadImage(e.dataTransfer.files[0]);}}><Upload size={20}/><strong>Upload an illustration</strong><span>PNG, JPG, WebP or SVG · up to 25 MB</span></ActionButton><p className={`upload-status ${uploadStatus.phase}`} role={uploadStatus.phase==='error'?'alert':'status'} aria-live="polite">{uploadStatus.text}</p>{image&&error&&!previewError&&<p className="upload-status error" role="alert">The artwork preview is current. Before exporting: {error}</p>}<div className="filename"><ImageIcon size={13}/><span>{imageName}</span></div><div className="placement-label">Artwork placement<ParameterHelp label="Artwork placement"/></div><div className="segmented"><ActionButton className={c.fit==='cover'?'active':''} onClick={()=>patch('fit','cover')}>Fill canvas</ActionButton><ActionButton className={c.fit==='contain'?'active':''} onClick={()=>patch('fit','contain')}>Fit artwork</ActionButton></div><label className="range-label">Scale<ParameterHelp label="Scale"/> <span>{Math.round(c.zoom*100)}%</span><input type="range" aria-label="Scale" min="0.25" max="4" step="0.01" value={c.zoom} onChange={e=>patch('zoom',Number(e.target.value))}/></label><div className="crop-controls"><ParameterHelp label="Adjust artwork"/><ActionButton className={adjusting?'crop-toggle active':'crop-toggle'} aria-pressed={adjusting} onClick={()=>{setAdjusting(!adjusting);setView(adjusting?'print':'original');}}>{adjusting?'Done adjusting':'Adjust artwork'}</ActionButton>{adjusting&&<><p className="hint">Drag the preview to reposition. Scroll over it to zoom, or use Scale.</p>{['panX','panY'].map((key,i)=><label className="range-label" key={key}>{i?'Vertical position':'Horizontal position'}<ParameterHelp label={i?'Vertical position':'Horizontal position'}/><input type="range" aria-label={i?'Vertical position':'Horizontal position'} min="0" max="100" value={c[key]} onChange={e=>patch(key,Number(e.target.value))}/></label>)}<ActionButton className="text-button" onClick={()=>setC(prev=>({...prev,zoom:1,panX:50,panY:50,fit:'cover'}))}><RotateCcw size={13}/>Reset crop</ActionButton></>}</div></Section>
<Section n="04" title="Color palette"><label className="select-label">Filament range<ParameterHelp label="Filament range"/><select aria-label="Filament matching range" value={c.matchFamily??'Bambu PLA Basic + Matte'} onChange={e=>matchBambu(c.colorCount,e.target.value)}>{matchingFamilies(c.printer).map(f=><option key={f}>{f}</option>)}</select></label><p className="hint">Choose the spools to search for color matches.</p><div className="palette-title"><label htmlFor="surface-colors">Number of surface colors<ParameterHelp label="Number of surface colors"/></label><select aria-label="Number of surface colors" id="surface-colors" value={c.colorCount??c.palette.length} onChange={e=>{const n=Number(e.target.value);if(image)matchBambu(n);else patch('colorCount',n);}}>{Array.from({length:MAX_COLORS},(_,i)=>i+1).map(n=><option key={n} value={n}>{n} {n===1?'color':'colors'}</option>)}</select></div><p className="hint">{preservesArtwork(c)?"Limit the picture to the spools you have. A different backing may need one more.":"Multiple image colors can use the same filament."}</p><ColorMappingControls config={c} needsMatch={cropNeedsMatch} onChange={changes=>image?matchBambu(c.colorCount,c.matchFamily,c.printer,changes):setC(prev=>({...prev,...changes}))}/><ActionButton className="text-button match-button" disabled={!image} onClick={()=>matchBambu()}>Match image colors</ActionButton><p className="hint">{preservesArtwork(c)?`${new Set(c.palette.map(h=>h.toLowerCase())).size} surface filament colors selected.`:`${c.palette.length} source colors → ${new Set(c.palette).size} filament colors.`}</p><div className="filament-list">{c.palette.map((color,i)=><div className="color-mapping" key={i}><div className="source-swatch"><i style={{background:displaySourcePalette(c)[i]}}/><span>Source {i+1} <code>{displaySourcePalette(c)[i]}</code></span><span>→</span><i style={{background:color}}/><code>{color}</code></div><FilamentPicker printer={c.printer} label={`Color ${i+1}`} color={color} choice={c.filaments?.[i]} onChange={(hex,choice)=>chooseFilament(i,hex,choice)}/>{preservesArtwork(c)&&<label className="keep-filament"><input type="checkbox" aria-label={`Keep Color ${i+1} when rematching`} checked={(c.lockedColors??[]).includes(color.toLowerCase())} disabled={!eligibleColors.has(color.toLowerCase())} onChange={e=>keepFilament(color,e.target.checked)}/>Keep when rematching<ParameterHelp label="Keep when rematching"/></label>}</div>)}</div><ActionButton className="text-button" onClick={extract} disabled={!image}><SlidersHorizontal size={13}/>Use source colors as custom filaments</ActionButton>{customUndo&&<ActionButton className="text-button undo-custom" onClick={undoCustom}><RotateCcw size={14}/>Undo custom filaments</ActionButton>}</Section>
<Section n="05" title="Print layers"><label className="select-label orientation-select">Print orientation<ParameterHelp label="Print orientation"/>{isKnockout(c)?<span className="fixed-orientation">Face-down · required for knockouts</span>:hasSpacers(c)?<span className="fixed-orientation">Face-down · required for spacers</span>:<select aria-label="Print orientation" value={c.faceDown?'down':'up'} onChange={e=>patch('faceDown',e.target.value==='down')}><option value="down">Face-down · color first</option><option value="up">Face-up · color last</option></select>}</label>{hasSpacers(c)&&<p className="hint">The artwork rests on the build plate so the spacer legs print upward from the back.</p>}<div className="field-grid"><Field label="Layer height" value={c.layerHeight} min={0.08} max={0.4} step={0.02} onChange={v=>patch('layerHeight',v)}/><Field label="Colored layers" value={c.colorLayers} min={1} max={layers?.total??1} unit="layers" onChange={v=>patch('colorLayers',v)}/></div>{layers&&<p className="hint">{isKnockout(c)?'These layers set the board’s artwork depth. Adjust the covers in Section 02.':layers.full?'Color throughout the tile.':`Up to ${layers.total} layers. Use the maximum for color throughout.`}</p>}<div className="artwork-options"><label className="select-label">Artwork geometry<ParameterHelp label="Artwork geometry"/><select aria-label="Artwork geometry" aria-describedby="geometry-hint" value={c.artworkGeometry??'pixel'} onChange={e=>{const artworkGeometry=e.target.value;setC(prev=>({...prev,artworkGeometry,pixel:artworkGeometry==='vector' ? 0.4 : pixelDetail(prev)}));}}><option value="vector">Vector Artwork · smooth contours</option><option value="pixel">Pixel Art · square cells</option></select></label><GeometryHint config={c}/><label className="select-label">Surface detail<ParameterHelp label="Surface detail"/><select aria-label="Surface detail" aria-describedby="detail-hint" value={c.pixel} onChange={e=>patch('pixel',Number(e.target.value))}><option value="0.4">0.4 mm / pixel · fine</option><option value="0.8">0.8 mm / pixel</option><option value="1">1 mm / pixel</option><option value="2">2 mm / pixel · draft</option><option value="4">4 mm / pixel · fast</option></select></label><p className="hint" id="detail-hint">{detailHint(c,textureStep)}</p>{cropNeedsMatch&&<p className="color-match-notice">Refresh the palette with <strong>Match image colors</strong> in Section 04.</p>}</div><label className="toggle-setting"><input type="checkbox" aria-label="Engrave tile ID on the back" checked={!!c.backLabel} onChange={e=>patch('backLabel',e.target.checked)}/>Engrave tile ID on the back<ParameterHelp label="Engrave tile ID on the back"/></label>{c.backLabel&&<p className="hint">{layers?.valid&&!hasLabelRoom(c,layers)?'Reduce Colored layers or turn off engraving to keep the current layer count.':<>Each tile gets its own ID. The selected tile will read <strong>{tileName(selected%c.cols,Math.floor(selected/c.cols))}</strong>.</>}</p>}<div className="backing-picker"><p className="hint">Choosing PLA or PETG for the artwork automatically switches an incompatible backing to the same material, using the closest available backing color.</p><h3>{layers?.full?'Background filament':'Single-color backing'}</h3><FilamentPicker printer={c.printer} label={layers?.full?'Background':'Backing'} color={c.backing} choice={c.backingFilament} onChange={(hex,choice)=>chooseFilament(-1,hex,choice)}/><ActionButton className="text-button" onClick={()=>setC(prev=>({...prev,backing:prev.palette[0],backingFilament:prev.filaments?.[0],backingLocked:false}))}>Match dominant surface color</ActionButton>{materials.plaPetg&&<p className="material-warning incompatible-materials" role="alert"><strong>PLA + PETG are incompatible.</strong> {plaPetgWarning} <span>Artwork: {[...new Set(c.filaments?.map(f=>f.family))].filter(f=>materials.families.includes(f)).join(", ")}. Backing/background: {c.backingFilament?.family||"Custom / other brand"}.</span></p>}{!materials.plaPetg&&materials.mixed&&<p className="material-warning">Mixed materials used. Check adhesion and printing temperatures before combining them.</p>}</div>{materials.abrasive&&<p className="material-warning">Fiber-filled filament requires a hardened nozzle. Check the spool’s feeder compatibility.</p>}{materials.translucent&&<p className="hint">Translucent colors vary with the backing and layer thickness.</p>}<PrintCrossSection config={c} colors={tileColors}/></Section>
{!hasSpacers(c)&&<details className="template"><ActionButton as="summary"><Box size={15}/>Import STL dimensions <ChevronDown size={14}/></ActionButton><p className="hint">Use an STL’s width, height and thickness. The board is generated with the hole pattern above; the STL geometry is not imported.</p><input type="file" accept=".stl" aria-label="STL template" onChange={e=>loadStl(e.target.files[0])}/>{stl&&<div className="stl-result"><strong>{stl.name}</strong><p>{stl.size.map(x=>x.toFixed(1)).join(' × ')} mm · {stl.triangles.toLocaleString()} triangles</p><ActionButton onClick={()=>{const next={...c,width:Math.round(stl.size[0]*10)/10,height:Math.round(stl.size[1]*10)/10,thickness:Math.round(stl.size[2]*10)/10};try{validate(next);setC(next);setNotice('Board dimensions imported.');}catch(e){setNotice(e.message);}}}>Apply dimensions</ActionButton></div>}</details>}
<div className="project-actions"><ActionButton onClick={async()=>{try{const result=await saveSettingsAs(c);if(result==='download')setNotice('Settings downloaded.');else if(result==='saved')setNotice('Settings saved.');}catch(e){setNotice(`Could not save settings: ${e.message}`);}}}><Save size={16} aria-hidden="true"/>Save settings as…</ActionButton><ActionButton onClick={()=>projectInput.current.click()}><FolderOpen size={16} aria-hidden="true"/>Load settings</ActionButton><input hidden ref={projectInput} type="file" accept=".json" onChange={e=>{const file=e.target.files[0];e.target.value='';if(file)loadSettings(file);}}/></div></fieldset><div className="project-footer"><SupportLink/><button className="service-terms-link" onClick={()=>setTermsMode('review')}>Service terms &amp; export identification</button></div></aside>
<main><section className="preview-pane" aria-label="Mural preview" tabIndex={0}><div className="canvas-toolbar compact-toolbar"><div className="composition-summary"><h2 aria-label="Total wall size (width × height)" title="Total wall size (width × height)">{previewError?'Wall dimensions':`${d.width.toLocaleString()} × ${d.height.toLocaleString()} mm`}</h2><p aria-live="polite">{busy?progress:previewWarning||`${vectorEnabled(c)?(textureStep?`Vector Artwork · ${textureStep.toFixed(2)} mm spacing`:'Vector Artwork'):'Pixel Art'} · ${total} ${total===1?'tile':'tiles'} · ${regions.length>1?`${regions.length} 3MF files in ZIP`:'One 3MF'}`}</p></div><div className="canvas-actions"><ParameterHelp label="Preview mode"/><div className="segmented"><ActionButton className={view==='print'?'active':''} onClick={()=>setView('print')}>Filament preview</ActionButton><ActionButton className={view==='source'?'active':''} onClick={()=>setView('source')}>Extracted colors</ActionButton><ActionButton className={view==='original'?'active':''} onClick={()=>setView('original')}>Original</ActionButton></div><ActionButton className={'icon-button '+(showGrid?'chosen':'')} aria-label="Toggle tile grid" onClick={()=>setShowGrid(!showGrid)}><Grid2X2 size={17}/></ActionButton><ParameterHelp label="Tile grid"/></div><div className="export-actions">{busy&&<ActionButton onClick={()=>{exportId.current++;worker.current?.terminate();setBusy(false);setNotice('Export cancelled.');}}>Cancel</ActionButton>}<ActionButton className="primary" aria-label={'Download All'} disabled={busy||!!error||!image} onClick={()=>exportTiles('all')}><Download size={17}/>{busy?'Generating…':'Download All'}<span>{regions.length>1?'ZIP / 3MF':'3MF'}</span></ActionButton></div><SupportLink iconOnly/></div><div className="preview-area with-palette-rails"><div className="preview-board" ref={previewArea}><div className="preview-caption">{adjusting?'Adjust artwork':'Wall preview'}</div><div className="art-stage" style={{width:previewError?200:Math.max(40,Math.min(previewSize.width-60,Math.max(100,previewSize.height-80)*d.width/d.height))}}><div className="ruler-top">{previewError?'—':`${d.width.toLocaleString()} mm`}<span/></div><div className="canvas-holder"><canvas ref={canvas} role="img" tabIndex={adjusting?0:undefined} aria-label={adjusting?'Artwork crop preview. Drag to reposition, or use arrow keys.':'Assembled pegboard mural. Use the tile selector below to choose a tile.'} className={adjusting?'crop-canvas':''}
 onPointerDown={e=>{if(!adjusting||busy||previewError||!image)return;const r=e.currentTarget.getBoundingClientRect();cropDrag.current={x:e.clientX,y:e.clientY,config:c,width:r.width,height:r.height};e.currentTarget.setPointerCapture(e.pointerId);}}
 onPointerMove={e=>{const drag=cropDrag.current;if(!drag)return;const pan=panArtwork(image,drag.config,(e.clientX-drag.x)/drag.width*d.width,(e.clientY-drag.y)/drag.height*d.height);setC(prev=>({...prev,...pan}));}}
 onPointerUp={()=>{cropDrag.current=null;}} onPointerCancel={()=>{cropDrag.current=null;}}
 onKeyDown={e=>{if(!adjusting||!image||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();const step=e.shiftKey?5:1;setC(prev=>({...prev,panX:Math.max(0,Math.min(100,prev.panX+(e.key==='ArrowLeft'?-step:e.key==='ArrowRight'?step:0))),panY:Math.max(0,Math.min(100,prev.panY+(e.key==='ArrowUp'?-step:e.key==='ArrowDown'?step:0)))}));}} onClick={e=>{if(busy||previewError||adjusting)return;const r=e.currentTarget.getBoundingClientRect(),x=(e.clientX-r.left)/r.width*d.width,y=(e.clientY-r.top)/r.height*d.height;const col=Math.min(c.cols-1,Math.floor(x/(c.width+c.gap))),row=Math.min(c.rows-1,Math.floor(y/(c.height+c.gap)));selectTile(row*c.cols+col);}} style={{aspectRatio:previewError?'1':`${d.width}/${d.height}`}}/>{selectionFlash>0&&!adjusting&&!previewError&&<div className="tile-focus-mask" aria-hidden="true" key={selectionFlash}><div style={{left:`${(selected%c.cols)*(c.width+c.gap)/d.width*100}%`,top:`${Math.floor(selected/c.cols)*(c.height+c.gap)/d.height*100}%`,width:`${c.width/d.width*100}%`,height:`${c.height/d.height*100}%`}}/></div>}<div className="ruler-side">{previewError?'—':`${d.height.toLocaleString()} mm`}</div></div></div><div className="canvas-bottom"><span><MousePointer2 size={13}/>{adjusting?'Drag to reposition · Scroll to zoom':view==='original'?'Scroll to zoom artwork · Click a tile to inspect':'Click a tile to inspect or print individually'}</span></div></div><MatchedPalette sources={palettePreview.sources} filaments={palettePreview.filaments} count={palettePreview.surfaceFilamentCount} usage={wallUsage} estimate={estimate}/></div>
</section><section className="details-pane" aria-label="Tile details and export information" tabIndex={0}><div className="lower-panel"><div className="selected-panel"><div className="selected-info"><span className="eyebrow">SELECTED TILE</span><div className="tile-heading"><h3>R{String(Math.floor(selected/c.cols)+1).padStart(2,'0')} <span>/</span> C{String(selected%c.cols+1).padStart(2,'0')}</h3><ParameterHelp label="Selected tile"/><select aria-label="Selected tile" disabled={busy||!!previewError} value={selected} onChange={e=>selectTile(Number(e.target.value))}>{Array.from({length:Number.isFinite(total)&&total>0&&total<=100?total:0},(_,i)=><option value={i} key={i}>Row {Math.floor(i/c.cols)+1}, column {i%c.cols+1}</option>)}</select></div><p>{c.width} × {Number(c.height.toFixed(2))} × {c.thickness} mm</p>{hasSpacers(c)&&<p>Spacers: {c.spacerHeight} mm high · Ø{c.spacerDiameter} mm</p>}<details className="single-tile-export"><ActionButton as="summary"><Download size={16} aria-hidden="true"/>Export tile<ChevronDown size={15} className="disclosure-arrow" aria-hidden="true"/></ActionButton><div className="tile-links"><ActionButton disabled={busy||!!error||!image} onClick={()=>exportTiles('selected')}>Download tile {selectedName} <ArrowUpRight size={14}/></ActionButton><ActionButton disabled={busy||!!error} onClick={blankStl}>Download blank tile</ActionButton></div></details></div><figure className="selected-preview"><canvas ref={tileCanvas} role="img" aria-label={`Preview of selected tile ${selectedName}`}/><figcaption>{selectedName}</figcaption></figure></div><TileFilaments filaments={tileFilaments} usage={tileUsage} usageError={usageError} onRetry={()=>setTileAttempt(n=>n+1)}/></div>
{(notice||error)&&<div className={'notice '+(error?'error':'')} role="status">{error||notice}<ActionButton aria-label="Dismiss message" onClick={()=>setNotice('')}>×</ActionButton></div>}
{isBambu(c)&&regions.length>0&&<section className="batch-panel"><div><strong>{regions.length>1?`${regions.length} 3MF projects`:`One Bambu Studio project · ${total} print ${total===1?'plate':'plates'}`}</strong><p>{regions.length>1?'Rectangular sections, up to 36 plates per project. Includes an assembly map.':'One tile per plate, with filament and layer settings.'}</p>{regions.length>1&&<ol>{regions.map(r=><li key={r.number}>Part {r.number}: rows {r.row+1}–{r.row+r.rows}, columns {r.col+1}–{r.col+r.cols} · {r.count} plates</li>)}</ol>}{c.filaments?.some(f=>f?.family==='Custom / other brand')||c.backingFilament?.family==='Custom / other brand'?<p>Select the matching material preset for custom filaments in Bambu Studio.</p>:null}</div></section>}
</section>
</main></div>{help&&<PrintGuide config={c} colors={tileColors} onClose={()=>setHelp(false)}/>}</div>;
}
