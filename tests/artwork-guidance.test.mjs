import test from 'node:test';
import assert from 'node:assert/strict';
import {defaults} from '../lib/geometry.mjs';
import {detailHint,cleanupHint} from '../lib/artwork-guidance.mjs';

test('the guide distinguishes a limited wall from fine and draft vector tiles',()=>{
 const wall={...defaults,artworkGeometry:'vector',cols:8,rows:5,width:200,height:200,gap:0,pixel:0.4};
 assert.match(detailHint(wall),/1\.05 mm/);
 const small={...wall,cols:2,rows:2};
 assert.match(detailHint(small),/Fine detail/);
 assert.match(detailHint({...wall,pixel:2}),/try 0\.4/);
 assert.doesNotMatch(detailHint({...wall,width:''}),/NaN|Infinity|every/);
 assert.match(detailHint({...wall,artworkGeometry:undefined}),/square/);
});

test('cleanup hints reflect the selected strength, including older settings',()=>{
 assert.match(cleanupHint({textureCleanup:'balanced'}),/Try Light/);
 assert.match(cleanupHint({textureCleanup:'light'}),/Try Balanced/);
 assert.equal(cleanupHint({}),cleanupHint({textureCleanup:'off'}));
});
