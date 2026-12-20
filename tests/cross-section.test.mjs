import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../lib/geometry.mjs';
import {chooseKnockout,PICTURE_BOARD,SPACER_BOARD} from '../lib/board-designs.mjs';
import {crossSection} from '../lib/cross-section.mjs';

test('the wall diagram uses the full project palette and the actual layer counts',()=>{
  const plan=crossSection(defaults);
  assert.equal(plan.opening,'slot');
  assert.equal(plan.covered,false);
  assert.deepEqual(plan.palette,defaults.palette);
  assert.equal(plan.palette.length,4);
  assert.equal(plan.rows,3);
  assert.equal(plan.backRows,22);
  assert.equal(plan.liner,0);
  assert.ok(Math.abs(plan.face/(plan.body+plan.face)-.6/5)<1e-8);
  const full=crossSection({...defaults,faceDown:false,colorLayers:25});
  assert.equal(full.rows,25);
  assert.equal(full.body,0);
  assert.equal(full.backRows,0);
});

test('the cover follows the shared setting on pegboards and eligible picture boards',()=>{
  for(const knockoutLayers of [1,2,3])for(const colorLayers of [1,2,3,5])for(const boardDesign of [defaults.boardDesign,SPACER_BOARD,PICTURE_BOARD]){
    const c=chooseKnockout({...defaults,knockoutLayers,colorLayers,boardDesign,mountHoles:true},true);
    const plan=crossSection(c);
    assert.equal(plan.covered,true);
    assert.equal(plan.opening,boardDesign===PICTURE_BOARD?'hole':'slot');
    assert.equal(plan.liner,plan.step);
    assert.equal(plan.rows,colorLayers);
    assert.equal(plan.cover.rows,knockoutLayers);
    assert.equal(plan.cover.thickness,(knockoutLayers+1)*c.layerHeight);
    assert.equal(plan.backRows+plan.rows,25);
    assert.equal(crossSection(chooseKnockout(c,false)).liner,0);
  }
  const picture={...defaults,boardDesign:PICTURE_BOARD,knockout:true,mountSpacers:true};
  assert.equal(crossSection(picture).opening,null);
  assert.equal(crossSection(picture).covered,false);
  assert.equal(crossSection({...picture,mountHoles:true}).mount,true);
  assert.equal(crossSection({...defaults,knockout:true,knockoutLayers:4}),null);
});
