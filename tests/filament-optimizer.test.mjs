import test from 'node:test';
import assert from 'node:assert/strict';
import {optimizeFilamentPalette,hexToOklab,rgbToOklab,colorDistanceSq} from '../lib/filament-optimizer.mjs';

const candidates=colors=>colors.map((color,i)=>({family:'Test filament',colorName:`Swatch ${i+1}`,color}));
const pixels=entries=>Uint8ClampedArray.from(entries.flatMap(([hex,count,alpha=255])=>{
  const rgba=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).concat(alpha);
  return Array.from({length:count},()=>rgba).flat();
}));
const optimize=(entries,catalog,count,options)=>{
  const rgba=pixels(entries);return optimizeFilamentPalette(rgba,rgba.length/4,1,catalog,count,options);
};
const landscapeCatalog=candidates(['#ffffff','#c6b89e','#777777','#000000','#5b9344','#246a98','#926546','#d4ba63']);
const landscape=[['#d1c4a6',900],['#507f39',40],['#337caa',40],['#111111',20]];

test('small supported green and blue regions survive a dominant warm background',()=>{
  const result=optimize(landscape,landscapeCatalog,4);
  assert.deepEqual(new Set(result.palette),new Set(['#c6b89e','#5b9344','#246a98','#000000']));
  assert.deepEqual(result.diagnostics.assignedSampleCounts,[900,40,40,20]);
  assert.ok(result.diagnostics.coverage.every(group=>group.represented));
  assert.equal(result.diagnostics.budgetLimited,false);
  assert.deepEqual(result.diagnostics.warnings,[]);
  // Preserve frozen actual-filament assignment anchors separately from source
  // swatches; the latter must remain real pixels from the original image.
  assert.deepEqual(result.assignmentPalette,result.palette);
  assert.notEqual(result.assignmentPalette,result.palette);
  assert.ok(result.sourcePalette.every(hex=>landscape.some(([source])=>source===hex)));
});

test('insufficient color budget reports lost distinctions instead of promising preservation',()=>{
  const result=optimize(landscape,landscapeCatalog,2);
  assert.equal(result.palette.length,2);
  assert.equal(result.diagnostics.budgetLimited,true);
  assert.ok(result.diagnostics.coverage.some(group=>group.reason==='color-budget'));
  assert.ok(result.diagnostics.warnings.some(text=>text.includes('Increase Surface colors')));
});

test('a filament range without green or blue reports the missing matches',()=>{
  const result=optimize(landscape,candidates(['#ffffff','#c6b89e','#777777','#000000']),4);
  assert.equal(result.diagnostics.catalogLimited,true);
  assert.ok(result.diagnostics.coverage.filter(group=>!group.available).length>=2);
  assert.ok(result.diagnostics.warnings.some(text=>text.includes('wider filament range')));
  assert.ok(result.palette.every(color=>['#ffffff','#c6b89e','#777777','#000000'].includes(color)));
});

test('shared manufacturer swatches use one slot and retain the first family',()=>{
  const catalog=[{family:'First family',colorName:'White',color:'#FFFFFF'},
    {family:'Second family',colorName:'White',color:'#ffffff'},
    {family:'First family',colorName:'Black',color:'#000000'}];
  const result=optimize([['#ffffff',100],['#000000',100]],catalog,8);
  assert.deepEqual(result.palette,['#ffffff','#000000']);
  assert.equal(result.diagnostics.candidateCount,2);
  assert.deepEqual(result.filaments.map(f=>f.family),['First family','First family']);
});

test('neutral artwork uses useful light and dark tones without inventing hue anchors',()=>{
  const result=optimize([['#eeeeee',70],['#777777',20],['#101010',10]],
    candidates(['#ffffff','#777777','#000000','#ff0000','#00ff00','#0000ff']),3);
  assert.deepEqual(new Set(result.palette),new Set(['#ffffff','#777777','#000000']));
  assert.equal(result.diagnostics.coverage.some(group=>group.kind==='hue'),false);
});

test('photographed dark gray ink and white paper cannot use brown and beige as neutral anchors',()=>{
  const result=optimize([['#393738',800],['#fefefe',200]],
    candidates(['#4d3324','#f7e6de','#545454','#ffffff','#000000']),2);
  assert.deepEqual(new Set(result.palette),new Set(['#545454','#ffffff']));
  assert.ok(result.diagnostics.coverage.every(group=>group.representedFraction>=.5));
});

test('yellow-green cannot replace a supported yellow accent to improve a larger green region',()=>{
  const result=optimize([['#00ed00',900],['#ffce61',100]],
    candidates(['#00ae42','#becf00','#f7d959','#ffffff','#000000']),2);
  assert.ok(result.palette.includes('#f7d959'));
  assert.ok(result.palette.includes('#00ae42'));
  assert.ok(!result.palette.includes('#becf00'));
});

test('a light hue anchor cannot be replaced by a very dark swatch of the same hue',()=>{
  const result=optimize([['#383637',900],['#c3a8eb',100]],
    candidates(['#482960','#ae96d4','#545454','#000000']),2);
  assert.ok(result.palette.includes('#ae96d4'));
  assert.ok(result.palette.includes('#545454'));
  assert.ok(!result.palette.includes('#482960'));
});

test('pixel matching keeps neutral ink neutral even when a brown filament is closer in lightness',()=>{
  const target=hexToOklab('#342f31');
  assert.ok(colorDistanceSq(target,hexToOklab('#545454'))<colorDistanceSq(target,hexToOklab('#4d3324')));
});

test('chroma fidelity preserves vivid and pastel sources instead of always boosting saturation',()=>{
  const vivid=hexToOklab('#00de00'),pastel=hexToOklab('#c5dcae');
  assert.ok(colorDistanceSq(vivid,hexToOklab('#00ae42'))<colorDistanceSq(vivid,hexToOklab('#61c680')));
  assert.ok(colorDistanceSq(pastel,hexToOklab('#c2e189'))<colorDistanceSq(pastel,hexToOklab('#00ae42')));
});

test('a simple image does not consume spare slots with unused automatic colors',()=>{
  const result=optimize([['#5b9344',100]],landscapeCatalog,8);
  assert.deepEqual(result.palette,['#5b9344']);
  assert.equal(result.diagnostics.usedCount,1);
  assert.deepEqual(result.diagnostics.assignedSampleCounts,[100]);
});

test('locked colors remain explicit, including unused locks, and invalid locks fail clearly',()=>{
  const result=optimize([['#ffffff',100]],landscapeCatalog,3,{lockedColors:['#000000']});
  assert.ok(result.palette.includes('#000000'));
  assert.deepEqual(result.diagnostics.unusedLockedColors,['#000000']);
  assert.ok(result.diagnostics.warnings.some(text=>text.includes('unused')));
  assert.throws(()=>optimize(landscape,landscapeCatalog,1,{lockedColors:['#ffffff','#000000']}),/exceed/);
  assert.throws(()=>optimize(landscape,landscapeCatalog,4,{lockedColors:['#ff00ff']}),/unavailable/);
});

test('transparent pixels do not reserve colors or count toward coverage',()=>{
  const result=optimize([['#5b9344',100],['#246a98',900,0]],landscapeCatalog,4);
  assert.deepEqual(result.palette,['#5b9344']);
  assert.equal(result.diagnostics.sampleCount,100);
  assert.throws(()=>optimize([['#ffffff',10,0]],landscapeCatalog,4),/no visible pixels/);
});

test('circular hue detection treats neighboring reds across the hue wrap as one group',()=>{
  // Oklab hue straddles zero for these two deep magenta-reds.
  const colors=['#d02370','#d82d83'];
  const result=optimize(colors.map(h=>[h,100]),candidates([...colors,'#000000','#ffffff']),4);
  assert.equal(result.diagnostics.coverage.filter(group=>group.kind==='hue').length,1);
  assert.deepEqual(new Set(result.palette),new Set(colors));
});

test('results are deterministic, bounded, and retain only catalog colors',()=>{
  const rgba=new Uint8ClampedArray(256*256*4);
  for(let i=0;i<256*256;i++){rgba[i*4]=i%256;rgba[i*4+1]=(i>>8)%256;rgba[i*4+2]=(i*17)%256;rgba[i*4+3]=255;}
  const a=optimizeFilamentPalette(rgba,256,256,landscapeCatalog,5);
  const b=optimizeFilamentPalette(rgba,256,256,landscapeCatalog,5);
  assert.deepEqual(a,b);
  assert.ok(a.diagnostics.histogramSize<=4096);
  assert.ok(a.palette.length<=5);
  assert.equal(new Set(a.palette).size,a.palette.length);
  assert.equal(a.diagnostics.assignedSampleCounts.reduce((sum,n)=>sum+n,0),256*256);
  assert.ok(a.palette.every(color=>landscapeCatalog.some(c=>c.color===color)));
  assert.ok(Number.isFinite(a.diagnostics.objective));
});

test('Oklab reference endpoints and matching identity remain numerically sound',()=>{
  assert.deepEqual(rgbToOklab(0,0,0),[0,0,0]);
  const white=hexToOklab('#ffffff');
  assert.ok(Math.abs(white[0]-1)<1e-6);
  assert.ok(Math.abs(white[1])<1e-6&&Math.abs(white[2])<1e-6);
  for(const color of ['#777777','#507f39','#337caa','#ff0033'])assert.equal(colorDistanceSq(hexToOklab(color),hexToOklab(color)),0);
  assert.throws(()=>hexToOklab('#fff'),/six-digit/);
  assert.throws(()=>optimizeFilamentPalette(new Uint8Array(8),1,1,landscapeCatalog,4),/dimensions/);
});
