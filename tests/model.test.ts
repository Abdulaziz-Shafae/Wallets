import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaults,layout,measure,reverse,sample,validSettings} from '../src/model.ts'
import {imageInfo} from '../worker/images.ts'
import {readFileSync} from 'node:fs'
test('default physical layout and margins',()=>{
  const {width,height,x,y,wallets}=layout(defaults)
  assert.deepEqual([width,height,x,y,wallets.length],[55,45,2.5,7.5,16])
  assert.deepEqual([wallets[15].x,wallets[15].y],[47.5,45])
})
test('rectangular, independent, locked and zero spacing',()=>{
  const s={...defaults,width:75,height:40,walletWidth:8.25,walletHeight:6.5,gapX:0,gapY:3,locked:false,columns:5,rows:3}
  const {width,height,x,y}=layout(s)
  assert.deepEqual([width,height,x,y],[41.25,25.5,16.875,7.25])
  assert.equal(measure(s,'gapX',4).gapY,3)
  assert.equal(measure(defaults,'gapY',4).gapX,4)
})
test('all 400 positions are centered, including negative margins for overflow',()=>{
  const g=layout({...defaults,columns:20,rows:20,gapX:0,gapY:0})
  assert.deepEqual([g.wallets.length,g.x,g.y,g.width,g.height],[400,-70,-45,200,150])
})
test('horizontal and vertical uniform per axis, corner colors and physical diagonal projection',()=>{
  const horizontal=layout({...defaults,direction:'horizontal'}).wallets
  const vertical=layout({...defaults,direction:'vertical'}).wallets
  assert.equal(horizontal[0].color,horizontal[12].color)
  assert.equal(vertical[0].color,vertical[3].color)
  const diagonal=layout(defaults).wallets
  assert.equal(diagonal[0].color,'#F5CF86')
  assert.equal(diagonal[15].color,'#49271E')
  assert.equal(diagonal[1].color,sample(defaults.stops,100*15*45/(45**2+37.5**2)))
})
test('single wallet, row, column and opposite direction stay defined',()=>{
  for(const [rows,columns] of [[1,1],[1,4],[4,1]]){
    const {wallets}=layout({...defaults,rows,columns})
    assert.equal(wallets[0].color,'#F5CF86')
    assert.equal(wallets.at(-1)?.color,rows*columns===1?'#F5CF86':'#49271E')
  }
  const row=layout({...defaults,rows:1,direction:'vertical'}).wallets
  assert.equal(new Set(row.map(w=>w.color)).size,1)
})
test('multiple stops interpolate and reverse around their physical positions',()=>{
  const stops=[{position:0,color:'#000000'},{position:25,color:'#FF0000'},{position:100,color:'#FFFFFF'}]
  assert.equal(sample(stops,12.5),'#800000')
  assert.equal(sample(reverse(stops),75),'#FF0000')
  assert.equal(sample(reverse(stops),100),'#000000')
})
test('reject invalid physical or gradient settings',()=>{
  assert.ok(validSettings(defaults))
  for(const patch of [{width:0},{height:301},{walletWidth:51},{gapX:-1},{rows:1.5},{columns:21},{stops:[]},{gapY:4},{direction:'radial'}])
    assert.equal(validSettings({...defaults,...patch}),false)
})
test('provided PNG image files report aligned dimensions and corrupt headers fail',()=>{
  for(const name of ['base','mask']){
    const data=Uint8Array.from(readFileSync('public/wallet-'+name+'.png'))
    assert.deepEqual(imageInfo(data.buffer),{type:'image/png',width:800,height:800})
    assert.equal(imageInfo(data.buffer.slice(0,100)),null)
  }
})
