import test from 'node:test';
import assert from 'node:assert/strict';
import {analyzeArtworkPriorities,hexToOklab} from '../lib/artwork-priorities.mjs';
import {optimizeFilamentPalette} from '../lib/filament-optimizer.mjs';

const bytes=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)).concat(255);
const catalog=colors=>colors.map((color,i)=>({family:'Test',colorName:`Color ${i}`,color}));
const raster=(width,height,paint)=>{
  const data=new Uint8ClampedArray(width*height*4);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set(bytes(paint(x,y)),(y*width+x)*4);
  return data;
};
const histogram=data=>{
  const values=new Map();for(let i=0;i<data.length;i+=4){const key=Array.from(data.subarray(i,i+4)).join(',');values.set(key,(values.get(key)??0)+1);}
  return [...values].sort((a,b)=>a[0].localeCompare(b[0]));
};

test('a curved black and white vector boundary consumes only two source priorities',()=>{
  const data=raster(768,768,(x,y)=>x<300+Math.sin(y/150)*125?'#000000':'#ffffff');
  const result=optimizeFilamentPalette(data,768,768,catalog(['#000000','#ffffff','#888888']),2,{vector:true});
  assert.deepEqual(result.diagnostics.mainColors.map(c=>c.sourceColor).sort(),['#000000','#ffffff']);
  assert.deepEqual(result.diagnostics.warnings,[]);
});

test('equal color histograms prioritize a coherent patch over isolated texture',()=>{
  const scattered=new Set();
  for(let y=1;y<32;y+=3)for(let x=1;x<32;x+=3){if(x<=10&&y<=10)continue;if(scattered.size<100)scattered.add(y*32+x);}
  assert.equal(scattered.size,100);
  const scene=(main,noise)=>raster(32,32,(x,y)=>x>=1&&x<=10&&y>=1&&y<=10?main:scattered.has(y*32+x)?noise:'#777777');
  const red=scene('#cc2020','#2050cc'),blue=scene('#2050cc','#cc2020');
  assert.deepEqual(histogram(red),histogram(blue));
  const candidates=catalog(['#777777','#cc2020','#2050cc']);
  const redResult=optimizeFilamentPalette(red,32,32,candidates,2),blueResult=optimizeFilamentPalette(blue,32,32,candidates,2);
  assert.deepEqual(new Set(redResult.palette),new Set(['#777777','#cc2020']));
  assert.deepEqual(new Set(blueResult.palette),new Set(['#777777','#2050cc']));
  assert.ok(redResult.diagnostics.mainColors.some(color=>color.sourceColor==='#cc2020'&&color.largestRegionFraction>.09));
  assert.ok(!redResult.diagnostics.mainColors.some(color=>color.sourceColor==='#2050cc'));
});

test('a distinct coherent cyan area receives a slot before another warm shade',()=>{
  const shades=['#8f5a32','#a66e45','#c4895d'],cyan='#22b4bb';
  const data=raster(100,50,(x,y)=>x>=94?cyan:shades[Math.min(2,Math.floor(y/17))]);
  const result=optimizeFilamentPalette(data,100,50,catalog([...shades,cyan]),2);
  assert.ok(result.palette.includes(cyan));
  assert.equal(result.palette.filter(color=>shades.includes(color)).length,1);
  assert.equal(result.diagnostics.mainColors.find(color=>color.sourceColor===cyan).status,'covered');
});

test('a vivid red area is a principal paint color alongside brown, before a smaller new hue',()=>{
  const brown='#7d4037',red='#f44665',plum='#982655';
  const data=raster(100,100,(x,y)=>x<10&&y<10?red:x>=92&&y<10?plum:brown);
  const result=optimizeFilamentPalette(data,100,100,catalog([brown,red,plum]),2);
  assert.deepEqual(new Set(result.palette),new Set([brown,red]));
  assert.equal(result.diagnostics.mainColors.find(color=>color.sourceColor===red).tier,'main');
});

test('a main cyan area outranks another lightness of an already represented green',()=>{
  const green='#b3e79f',darkerGreen='#4f9e37',brown='#c5774d',cyan='#6ae5f7',white='#ffffff';
  const data=raster(100,50,x=>x<40?green:x<60?darkerGreen:x<85?brown:x<95?cyan:white);
  const result=optimizeFilamentPalette(data,100,50,catalog([green,darkerGreen,brown,cyan,white]),4);
  assert.ok(result.palette.includes(cyan));
  assert.ok(result.palette.includes(green));
  assert.ok(!result.palette.includes(darkerGreen));
});

test('bright cyan keeps its brightness when blue and darker turquoise are available',()=>{
  const source='#6ae5f7';
  const result=optimizeFilamentPalette(raster(40,40,()=>source),40,40,
    catalog(['#ffffff','#a3d8e1','#00b1b7','#56b7e6']),1);
  assert.deepEqual(result.palette,['#56b7e6']);
  assert.equal(result.diagnostics.mainColors.find(p=>p.sourceColor===source).matchedColor,'#56b7e6');
});

test('nearby colors in separate hue families do not crowd a coherent cyan out of eight slots',()=>{
  // Synthetic bands exercise palette competition without storing user artwork.
  const colors=['#f3ede6','#c1eab3','#38b471','#c97c50','#a9df5f','#167a64',
    '#fb5272','#419c4f','#f5f36f','#debe8b','#7789ab','#4ed8f5'];
  const widths=[30,20,15,12,10,10,8,8,7,7,6,5];
  const edges=widths.map((_,i)=>widths.slice(0,i+1).reduce((sum,n)=>sum+n,0));
  const width=edges.at(-1),data=raster(width,40,x=>colors[edges.findIndex(edge=>x<edge)]);
  const result=optimizeFilamentPalette(data,width,40,catalog(colors),8);
  assert.ok(result.palette.includes('#4ed8f5'));
  assert.ok(result.palette.includes('#f3ede6'));
  assert.ok(result.palette.includes('#38b471'));
  assert.ok(result.palette.includes('#fb5272'));
  assert.equal(new Set(result.palette).size,8);
});

test('adjacent green and teal form independent principal colors even at similar lightness',()=>{
  const colors=['#72b865','#56b7a3'];
  const data=raster(80,40,x=>colors[x<40?0:1]);
  const result=analyzeArtworkPriorities(data,80,40);
  assert.deepEqual(new Set(result.priorities.filter(color=>color.tier==='main').map(color=>color.sourceColor)),new Set(colors));
  assert.notEqual(result.grid.labels[20*80+20],result.grid.labels[20*80+60]);
});

test('a substantial pale area remains a main color alongside a saturated related hue',()=>{
  const colors=['#02702c','#b0d7c4'];
  const data=raster(60,30,x=>colors[x<30?0:1]);
  const result=analyzeArtworkPriorities(data,60,30);
  for(const color of colors)assert.equal(result.priorities.find(p=>p.sourceColor===color)?.tier,'main');
});

test('pale teal, saturated green and cream retain appropriate distinct matches under a tight budget',()=>{
  const source=['#8cc6c1','#02702c','#f1e0c9'];
  const data=raster(90,40,x=>source[Math.floor(x/30)]);
  const candidates=catalog(['#a3d8e1','#00b1b7','#61c680','#3f8e43','#e8dbb7','#ffffff']);
  const result=optimizeFilamentPalette(data,90,40,candidates,3);
  const pale=result.diagnostics.mainColors.find(color=>color.sourceColor===source[0]);
  assert.equal(pale.matchedColor,'#a3d8e1');
  assert.equal(pale.status,'covered');
  assert.ok(result.palette.includes('#3f8e43'));
  assert.ok(result.palette.includes('#e8dbb7'));
  assert.ok(!result.palette.includes('#00b1b7'));
});

test('an unavailable pale mint reports a catalog gap instead of consuming a slot with vivid green',()=>{
  const data=raster(80,40,x=>x<40?'#b0d7c4':'#8cc6c1');
  const result=optimizeFilamentPalette(data,80,40,catalog(['#61c680','#a3d8e1','#00b1b7']),2);
  const mint=result.diagnostics.mainColors.find(color=>color.sourceColor==='#b0d7c4');
  assert.equal(mint.status,'catalog-limited');
  assert.equal(mint.slot,null);
  assert.equal(result.diagnostics.mainColors.find(color=>color.sourceColor==='#8cc6c1').matchedColor,'#a3d8e1');
  assert.ok(!result.priorityAnchors.some(anchor=>anchor.matchedColor==='#61c680'));
});

test('small hue shifts in a pale source retain a compatible pastel filament',()=>{
  // These pale teal samples differ by less than one Oklab unit, but their hue
  // differs by six degrees. A fixed vivid-color cutoff must not erase one.
  const source=['#8fc7be','#8cc6c1'];
  for(const pale of source){
    const data=raster(80,40,x=>x<40?'#aed5bf':pale);
    const result=optimizeFilamentPalette(data,80,40,catalog(['#61c680','#a3d8e1','#00b1b7']),2);
    assert.equal(result.diagnostics.mainColors.find(color=>color.sourceColor===pale).matchedColor,'#a3d8e1');
    assert.equal(result.diagnostics.mainColors.find(color=>color.sourceColor==='#aed5bf').status,'catalog-limited');
  }
});

test('supported ink and highlights reserve slots before extra colorful shades',()=>{
  const tones=[['#205631','#3c954d','#a0dd8b'],['#123a82','#2759c3','#97bef9'],
    ['#5a0a21','#aa1939','#f87f91'],['#725305','#b78b17','#f7d85c']];
  const data=raster(96,96,(x,y)=>x===47||y===47?'#000000':
    x>=5&&x<=12&&y>=5&&y<=12?'#ffffff':tones[(y>=48?2:0)+(x>=48?1:0)][Math.floor((x%48)/16)]);
  const candidates=catalog([...tones.flat(),'#000000','#ffffff']);
  for(const count of [6,8,12]){
    const result=optimizeFilamentPalette(data,96,96,candidates,count);
    assert.ok(result.palette.includes('#000000'));
    assert.ok(result.palette.includes('#ffffff'));
    assert.ok(result.priorityAnchors.some(anchor=>anchor.sourceColor==='#000000'&&anchor.matchedColor==='#000000'));
    assert.ok(result.priorityAnchors.some(anchor=>anchor.sourceColor==='#ffffff'&&anchor.matchedColor==='#ffffff'));
    assert.ok(result.palette.length<=count);
  }
});

test('near-black structure cannot be covered by a middle gray filament',()=>{
  const data=raster(80,40,(x,y)=>y===19?'#1c1b1b':x<40?'#208947':'#2479bc');
  const result=optimizeFilamentPalette(data,80,40,catalog(['#000000','#545454','#208947','#2479bc']),4);
  const ink=result.diagnostics.mainColors.find(color=>color.sourceColor==='#1c1b1b');
  assert.equal(ink.matchedColor,'#000000');
  assert.ok(result.priorityAnchors.some(anchor=>anchor.sourceColor==='#1c1b1b'&&anchor.matchedColor==='#000000'));
});

test('one- and two-color budgets keep a dominant color before tiny neutral extremes',()=>{
  const data=raster(80,40,(x,y)=>x===39?'#000000':x<3&&y<3?'#ffffff':'#208947');
  const candidates=catalog(['#000000','#ffffff','#208947']);
  for(const count of [1,2]){
    const result=optimizeFilamentPalette(data,80,40,candidates,count);
    assert.ok(result.palette.includes('#208947'));
    assert.ok(result.palette.length<=count);
  }
});

test('small unsupported-in-grid highlights receive a real source anchor without displacing locks',()=>{
  const data=raster(128,128,(x,y)=>x>=10&&x<=16&&y>=10&&y<=16?'#dededb':
    x<64?'#208947':'#2479bc');
  const result=optimizeFilamentPalette(data,128,128,catalog(['#000000','#ffffff','#545454','#f7e6de','#208947','#2479bc']),4,{lockedColors:['#000000']});
  assert.ok(result.palette.includes('#000000'));
  assert.ok(result.palette.includes('#ffffff'));
  assert.ok(result.priorityAnchors.some(anchor=>anchor.sourceColor==='#dededb'&&anchor.matchedColor==='#ffffff'));
});

test('frozen priority slots, source samples and confidence ranges remain valid after palette sorting',()=>{
  const source=['#00ae42','#00b1b7','#ffffff','#000000'];
  const data=raster(80,40,(x,y)=>y<4?source[3]:x<35?source[0]:x<65?source[1]:source[2]);
  const result=optimizeFilamentPalette(data,80,40,catalog([...source,'#ff6600']),5);
  assert.ok(result.priorityAnchors.length<=32&&result.diagnostics.mainColors.length<=32);
  for(const anchor of result.priorityAnchors){
    assert.equal(result.assignmentPalette[anchor.slot],anchor.matchedColor);
    assert.deepEqual(anchor.sourceLab,hexToOklab(anchor.sourceColor));
    assert.ok(source.includes(anchor.sourceColor));
    for(const color of anchor.supportColors){
      const lab=hexToOklab(color),chroma=Math.hypot(lab[1],lab[2]);
      assert.ok(lab[0]>=anchor.lightnessRange[0]&&lab[0]<=anchor.lightnessRange[1]);
      assert.ok(chroma>=anchor.chromaRange[0]&&chroma<=anchor.chromaRange[1]);
    }
  }
});

test('analysis stays bounded as print resolution increases and ignores transparent margins',()=>{
  const data=raster(768,512,(x,y)=>x<384?'#00ae42':'#00b1b7');
  for(let y=0;y<512;y++)for(let x=0;x<16;x++)data[(y*768+x)*4+3]=0;
  const result=analyzeArtworkPriorities(data,768,512);
  assert.ok(result.grid.width<=192&&result.grid.height<=192);
  assert.equal(result.sampleCount,(768-16)*512);
  assert.deepEqual(new Set(result.priorities.map(color=>color.sourceColor)),new Set(['#00ae42','#00b1b7']));
  assert.equal(result.grid.labels[0],-1);
});
