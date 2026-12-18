import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readRoute,routeHref} from '../src/routes.ts'

const parse=(href:string,fresh=false)=>readRoute(new URL(href,'https://wallet-grid.example'),fresh)

test('saved project identity survives refresh and direct links',()=>{
  const id='a-saved-project'
  const href=routeHref('studio',id)
  assert.equal(href,'/studio?project=a-saved-project')
  assert.deepEqual(parse(href,true),{page:'studio',projectId:id})
  assert.deepEqual(parse(href),{page:'studio',projectId:id})
})
test('legacy Studio links without a valid project return to Gallery',()=>{
  for(const href of ['/studio','/studio?project=','/studio?project=%20','/studio?other=value']){
    assert.deepEqual(parse(href,true),{page:'gallery'})
    assert.deepEqual(parse(href),{page:'gallery'})
  }
  assert.equal(routeHref('studio'),'/gallery')
})
test('Gallery stays Gallery and never opens the wizard or a default artwork',()=>{
  for(const href of ['/','/gallery','/unknown']){
    assert.deepEqual(parse(href,true),{page:'gallery'})
  }
  assert.equal(routeHref('gallery'),'/gallery')
})
test('new project wizard requires explicit navigation, not a refresh',()=>{
  assert.deepEqual(parse(routeHref('new')),{page:'new'})
  assert.deepEqual(parse(routeHref('new'),true),{page:'gallery'})
})
test('navigation and Save as new preserve distinct project identities',()=>{
  const original=routeHref('studio','first')
  const duplicate=routeHref('studio','second')
  assert.notEqual(original,duplicate)
  assert.deepEqual(parse(original),{page:'studio',projectId:'first'})
  assert.deepEqual(parse(duplicate),{page:'studio',projectId:'second'})
  assert.deepEqual(parse(duplicate,true),{page:'studio',projectId:'second'})
})
