import test from 'node:test'
import assert from 'node:assert/strict'
import {project,metadata,pin,storageKey} from '../pages/policy.js'
test('only GitHub project Pages origins can supply community games',()=>{
  assert.equal(project('Example/my-mod'),'https://example.github.io/my-mod/')
  for(const path of ['https://example.com','bad.name/repo','evil@site/repo','user/../game','user/repo?redirect','user/a%2fb','x/x.github.io','user/..','user/x#url'])
    assert.throws(()=>project(path))
  assert.throws(()=>pin({name:'demo/test',sha:'main',digest:'a'.repeat(64)}))
})
test('save keys separate projects and games across versions',()=>{
  const key=storageKey('me/host','me/one','progress')
  assert.notEqual(key,storageKey('me/host','me/two','progress'))
  assert.notEqual(key,storageKey('me/other','me/one','progress'))
  assert.equal(key,storageKey('Me/Host','me/one','progress'))
})
test('public metadata discards unknown settings',()=>{
  const data={TITLE:'Room',MODE:'Race',MAP:'City',DESCRIPTION:'Race to finish',VERSION:'1.0.0'}
  assert.deepEqual(metadata({...data,URL:'https://example.org',TOKEN:'secret'}),data)
  assert.throws(()=>metadata({...data,TITLE:''}))
})
