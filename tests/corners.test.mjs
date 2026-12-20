import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import Module from 'manifold-3d';
import {strFromU8,unzipSync} from 'fflate';
import {defaults,validate,validatePreview,boardShape,slots,tileParts,makeProject3mf} from '../lib/geometry.mjs';
import {tileOutline,edgeClearance} from '../lib/corners.mjs';
import {SPACER_BOARD,PICTURE_BOARD,FLAT_BOARD,chooseBoardDesign,choosePictureSpacers,restoreBoardOptions} from '../lib/board-designs.mjs';
import {solidFromMesh} from '../lib/watermark.mjs';
import {solidExtruder} from '../lib/solid-extrusion.mjs';
import {knockoutTileParts} from '../lib/knockout-geometry.mjs';
import {referenceSolid,spacerSolid,spacerTileParts} from '../lib/spacer-geometry.mjs';
import {usageConfigKey} from '../lib/usage-calculation.mjs';

const api=await Module();api.setup();
const base={...defaults,cols:1,rows:1,width:80,height:80};
const sample={labels:Uint8Array.of(0,1,1,0),nx:2,ny:2};
const bytes=readFileSync(new URL('../public/designs/spacer-reference.bin',import.meta.url));
const reference=referenceSolid(api,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
test.after(()=>reference.delete());

test('new boards use the original spacer radius except for picture boards and preserve old outlines',()=>{
  for(const style of [FLAT_BOARD,PICTURE_BOARD,SPACER_BOARD]){
    assert.equal(chooseBoardDesign(base,style).cornerRadius,style===PICTURE_BOARD?1:10);
    assert.equal(restoreBoardOptions({boardDesign:style}).cornerRadius,style===SPACER_BOARD?10:0);
    assert.equal(restoreBoardOptions({boardDesign:style,cornerRadius:0}).cornerRadius,0);
  }
  assert.equal(restoreBoardOptions({boardDesign:PICTURE_BOARD,mountSpacers:true}).cornerRadius,10);
  assert.notEqual(usageConfigKey(base),usageConfigKey({...base,cornerRadius:2}));
  for(const cornerRadius of [-1,10.01,'',NaN,Infinity])assert.throws(()=>validatePreview({...base,cornerRadius}),/corner radius/);
});

test('style switches remember independent radii through saving, including zero and picture mounting spacers',()=>{
  const picture=choosePictureSpacers(chooseBoardDesign({...base,cornerRadius:0},PICTURE_BOARD),true);
  assert.equal(picture.cornerRadius,1);
  const spacer=chooseBoardDesign({...picture,cornerRadius:4.5},SPACER_BOARD);
  assert.equal(spacer.cornerRadius,10);
  const saved=restoreBoardOptions(JSON.parse(JSON.stringify({...spacer,cornerRadius:7})));
  const flat=chooseBoardDesign(saved,FLAT_BOARD);
  assert.equal(flat.cornerRadius,0);
  const restoredPicture=chooseBoardDesign(flat,PICTURE_BOARD);
  assert.equal(restoredPicture.cornerRadius,4.5);
  assert.equal(chooseBoardDesign(restoredPicture,SPACER_BOARD).cornerRadius,7);
});

test('each closed tile outline has the requested tangencies, area and identical seams',()=>{
  for(const cornerRadius of [0,.5,1,4,10]){
    const c={...base,boardDesign:PICTURE_BOARD,cols:2,rows:2,cornerRadius};
    const outline=tileOutline(c);
    assert.deepEqual(outline[0],outline.at(-1));
    assert.deepEqual(boardShape(c,1,1),[[outline]]);
    const area=outline.slice(1).reduce((sum,[x,y],i)=>sum+(outline[i][0]*y-outline[i][1]*x)/2,0);
    assert.ok(Math.abs(area-(6400-(4-Math.PI)*cornerRadius**2))<.006*cornerRadius**2+1e-7);
    assert.equal(Math.min(...outline.filter(([,y])=>y===0).map(([x])=>x)),cornerRadius);
  }
});

test('curved edges protect mounting holes and skip unsupported knockout tabs',()=>{
  const c={...chooseBoardDesign(base,PICTURE_BOARD),mountHoles:true,mountHoleDiameter:4,mountHoleInset:4};
  validate(c);
  assert.throws(()=>validate({...c,cornerRadius:10}),/Increase the inset/);
  validate({...c,cornerRadius:10,mountHoleInset:6});
  // The slot at (50, 9) clears both straight edges but crosses a 10 mm arc.
  const flat={...base,width:54,height:59,knockout:true,cornerRadius:10};
  assert.ok(slots({...flat,cornerRadius:0}).length>slots(flat).length);
  for(const [x,y] of slots(flat))assert.ok(edgeClearance(flat,Math.min(x,flat.width-x),Math.min(y,flat.height-y)-5)>=3.3-1e-7);
});

for(const [style,mountSpacers] of [[FLAT_BOARD,false],[PICTURE_BOARD,false],[SPACER_BOARD,false],[PICTURE_BOARD,true]]){
  test(`${style} (picture spacers ${mountSpacers}): blank and artwork share the rounded perimeter`,()=>{
    for(const cornerRadius of [0,1,7.5,10]){
      const c={...chooseBoardDesign(base,style),mountHoles:true,mountSpacers,backLabel:false,spacerHeight:10,spacerDiameter:15,cornerRadius,knockout:true};
      validate(c);
      const spaced=mountSpacers||style===SPACER_BOARD;
      const blank=spaced?spacerSolid(api,reference,c):solidFromMesh(api,knockoutTileParts(api,c,sample,true)[0]);
      const parts=spaced?spacerTileParts(api,blank,c,sample.labels,2,2):knockoutTileParts(api,c,sample);
      const solids=parts.map(p=>solidFromMesh(api,p));
      const mid=blank.slice(2.5),pieces=blank.decompose();
      try{
        assert.equal(blank.status(),'NoError');
        assert.equal(pieces.length,1);
        assert.ok(Math.abs(solids.reduce((sum,s)=>sum+s.volume(),0)-blank.volume())<.02);
        const limit=cornerRadius*(2-Math.SQRT2);
        for(const x0 of [0,80])for(const y0 of [0,80]){
          const closest=Math.min(...mid.toPolygons().flat().map(([x,y])=>Math.abs(x-x0)+Math.abs(y-y0)));
          assert.ok(Math.abs(closest-limit)<.04,`corner ${x0},${y0}: ${closest} vs ${limit}`);
        }
      }finally{[blank,...pieces,...solids,mid].forEach(s=>s.delete());}
    }
  });
}

test('ordinary flat artwork clips both faces and exports the selected radius with the guide',()=>{
  for(const faceDown of [true,false]){
    const c={...base,cornerRadius:6,faceDown,backLabel:true};
    const parts=tileParts(c,sample.labels,2,2,0,0,solidExtruder(api));
    for(const part of parts)for(const [x,y] of part.vertices){
      assert.ok(Math.hypot(Math.max(0,6-Math.min(x,80-x)),Math.max(0,6-Math.min(y,80-y)))<=6.00001);
    }
    const zip=unzipSync(makeProject3mf([{name:'R01-C01',col:0,row:0,parts}],c));
    assert.equal(JSON.parse(strFromU8(zip['Metadata/surface-project.json'])).config.cornerRadius,6);
    assert.match(strFromU8(zip['Metadata/print-guide.txt']),/6 mm corner radius/);
  }
});
