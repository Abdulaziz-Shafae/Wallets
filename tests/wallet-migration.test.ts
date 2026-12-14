import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

test('wallet library migration preserves stored projects, assets and sessions',()=>{
  const db=new DatabaseSync(':memory:')
  try{
    db.exec(readFileSync('worker/migrations/0001_initial.sql','utf8'))
    db.exec(`
      INSERT INTO assets VALUES ('base',800,800),('mask',800,800),('thumb',420,420);
      INSERT INTO projects VALUES ('existing','Existing','created','updated','{}','base','mask','thumb');
      INSERT INTO sessions VALUES ('owner-session',2000000000);
    `)
    db.exec(readFileSync('worker/migrations/0002_wallet_library.sql','utf8'))
    const project=db.prepare('SELECT * FROM projects WHERE id=?').get('existing')!
    assert.deepEqual([project.name,project.created,project.updated,project.settings,project.base,project.mask,project.thumbnail,project.wallet_id],
      ['Existing','created','updated','{}','base','mask','thumb',null])
    assert.equal(db.prepare('SELECT count(*) AS n FROM assets').get()?.n,3)
    assert.equal(db.prepare('SELECT expires FROM sessions WHERE id=?').get('owner-session')?.expires,2000000000)
    db.exec(`
      INSERT INTO wallet_types VALUES ('preset','Wallet','base','mask',10,7.5,'created','updated');
      UPDATE projects SET wallet_id='preset' WHERE id='existing';
      UPDATE wallet_types SET name='Renamed' WHERE id='preset';
    `)
    assert.equal(db.prepare('SELECT base FROM projects WHERE id=?').get('existing')?.base,'base')
    assert.throws(()=>db.exec("DELETE FROM wallet_types WHERE id='preset'"),/foreign key/i)
  }finally{db.close()}
})
