import test from 'node:test';
import assert from 'node:assert/strict';
import {boardExample,guideBoardConfig,turnAngle} from '../lib/board-illustration.mjs';
import {FLAT_BOARD,SPACER_BOARD,PICTURE_BOARD,chooseBoardDesign} from '../lib/board-designs.mjs';
import {defaults} from '../lib/geometry.mjs';

const styles=[FLAT_BOARD,SPACER_BOARD,PICTURE_BOARD];

test('the sample silhouette respects all four corner tangencies for each style and mount option',()=>{
  for(const boardDesign of styles)for(const mountSpacers of [false,true])for(const mountHoles of [false,true]){
    const c={boardDesign,mountHoles,mountSpacers};
    for(const cornerRadius of [0,1,4.5,10]){
      const model=boardExample({...c,cornerRadius});
      assert.equal(model.spacers,boardDesign===SPACER_BOARD||(boardDesign===PICTURE_BOARD&&mountSpacers));
      assert.equal(model.mounts,boardDesign===PICTURE_BOARD?mountHoles:boardDesign===SPACER_BOARD);
      assert.equal(model.slots.length===0,boardDesign===PICTURE_BOARD);
      for(const x of [0,160])for(const y of [0,100]){
        const distance=Math.min(...model.outline.map(([u,v])=>Math.hypot(u-x,v-y)));
        assert.ok(Math.abs(distance-cornerRadius*(Math.SQRT2-1))<1e-6);
      }
    }
  }
});

test('the three guide animations follow their own defaults and edits, including square corners',()=>{
  const radii=c=>styles.map(style=>boardExample(guideBoardConfig(c,style)).radius);
  assert.deepEqual(radii(defaults),[10,10,1]);
  const spacer=chooseBoardDesign({...defaults,cornerRadius:0},SPACER_BOARD);
  const picture=chooseBoardDesign({...spacer,cornerRadius:8},PICTURE_BOARD);
  assert.deepEqual(radii({...picture,cornerRadius:3.5}),[0,8,3.5]);
  assert.equal(boardExample({...defaults,cornerRadius:''}).radius,null);
});

test('rotation holds the front and back views and returns smoothly through the edge-on view',()=>{
  const front=turnAngle(0),back=turnAngle(3600);
  assert.ok(front>0&&front<Math.PI/2);
  assert.equal(back,Math.PI-front);
  assert.equal(turnAngle(1000),front);
  assert.equal(turnAngle(2800),back);
  assert.equal(turnAngle(7200),front);
  for(const t of [1800,5400])assert.ok(Math.abs(turnAngle(t)-Math.PI/2)<1e-8);
});

test('spacer edits open on the same rear view long enough to compare the four corners',()=>{
  const rear=turnAngle(3600);
  assert.ok(Math.cos(rear)<0);
  for(const ms of [0,1000,2000])assert.equal(turnAngle(ms,true),rear);
  assert.equal(turnAngle(4000,true),turnAngle(0));
  const c=chooseBoardDesign(defaults,SPACER_BOARD);
  const round=boardExample(c),square=boardExample({...c,cornerRadius:0});
  assert.equal(round.radius,10);
  assert.deepEqual(square.outline,[[0,0],[160,0],[160,100],[0,100],[0,0]]);
  assert.deepEqual(round.legs,square.legs);
  assert.equal(round.slots.length,10);
});

test('the editor and guide draw the chosen spacer lengths and diameters on all four legs',()=>{
  for(const boardDesign of [SPACER_BOARD,PICTURE_BOARD]){
    for(const [spacerHeight,spacerDiameter] of [[2,10],[10,15],[12.5,16.5],[40,20]]){
      const c={...chooseBoardDesign(defaults,boardDesign),mountSpacers:true,spacerHeight,spacerDiameter};
      const model=boardExample(c);
      assert.deepEqual(boardExample(guideBoardConfig(c,boardDesign)),model);
      assert.equal(model.base-model.tip,spacerHeight);
      assert.equal(model.legs.length,4);
      for(const {x,y,ring} of model.legs){
        assert.ok(ring.every(([u,v])=>Math.abs(2*Math.hypot(u-x,v-y)-spacerDiameter)<1e-7));
      }
    }
  }
});
