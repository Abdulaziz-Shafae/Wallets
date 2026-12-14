import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gridMargins,suggestArrangements} from '../src/arrangements.ts'
import {defaults,layout} from '../src/model.ts'

test('default wizard shows spacious, balanced, and maximum centered layouts',()=>{
  const choices=suggestArrangements(defaults)
  assert.deepEqual(choices.map(s=>[s.columns,s.rows]),[[3,3],[4,4],[4,5]])
  assert.deepEqual(gridMargins({...defaults,...choices[2]}),{x:2.5,y:1.25,fits:true})
})
test('recommendations respect portrait, landscape, decimal and constrained physical sizes',()=>{
  for(const size of [[15,54],[120,28],[36.2,45.6],[10,7.5],[300,300]]){
    const settings={...defaults,width:size[0],height:size[1],walletWidth:10,walletHeight:7.5}
    const choices=suggestArrangements(settings)
    const counts=choices.map(s=>s.columns*s.rows)
    assert.equal(new Set(counts).size,choices.length)
    for(const choice of choices){
      const s={...settings,...choice}
      const margins=gridMargins(s),render=layout(s)
      assert.ok(margins.fits)
      assert.deepEqual([margins.x,margins.y],[render.x,render.y])
    }
    assert.ok(choices.length>0&&choices.length<=3)
    assert.equal(choices.at(-1)?.label,'Maximum capacity')
  }
})
test('a canvas smaller than a single wallet has no suggestions',()=>{
  assert.deepEqual(suggestArrangements({...defaults,width:9.99}),[])
  assert.deepEqual(suggestArrangements({...defaults,height:7.49}),[])
})
test('manual arrangements can recover by adjusting independent spacing',()=>{
  const s={...defaults,width:41,height:31,columns:4,rows:4}
  assert.equal(gridMargins(s).fits,false)
  assert.deepEqual(gridMargins({...s,gapX:0,gapY:0}),{x:.5,y:.5,fits:true})
})
