
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {backup}=require('node:sqlite');
const D=require('./store');
process.umask(0o077);
async function manage(){
  const [op,arg]=process.argv.slice(2);
  const db=D.open();
  try{
    if(op==='init'){
      const entries=await D.init(db,JSON.parse(fs.readFileSync(arg||path.join(__dirname,'campus.example.json'),'utf8')));
      const output=path.join(D.dataDir(),'first-login.private.json');
      fs.writeFileSync(output,JSON.stringify(entries,null,2),{flag:'wx',mode:0o600});
      console.log(`Created ${entries.length} accounts. Private credentials are in ${output}. Transfer individually and remove that file.`);
    }else if(['reset','disable'].includes(op)){
      if(!Object.hasOwn(D.load(db).users,arg))throw Error('Unknown account.');
      const a=op==='reset'?await D.credentials(arg):null;
      D.tx(db,()=>{
        db.prepare('DELETE FROM sessions WHERE uid=?').run(arg);
        if(a)db.prepare('UPDATE accounts SET salt=?,pass=?,enabled=1 WHERE id=?').run(a.salt,a.pass,arg);
        else db.prepare('UPDATE accounts SET enabled=0 WHERE id=?').run(arg);
      });
      if(a)fs.writeFileSync(path.join(D.dataDir(),arg+'.private.json'),JSON.stringify({id:arg,password:a.password}),{mode:0o600});
      console.log('Sessions revoked. '+(a?'Replacement credential written to the private data directory.':'Account disabled.'));
    }else if(op==='backup'){
      D.load(db);
      if(!arg||fs.existsSync(arg))throw Error('Provide a new backup file path.');
      await backup(db,path.resolve(arg));
      console.log('Snapshot written. Protect it as private data.');
    }else if(op==='verify'){
      D.load(db);
      if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok')throw Error('Integrity check failed.');
      console.log('SQLite integrity check passed.');
    }else if(op==='invalidate'){
      db.exec("DELETE FROM sessions; UPDATE mail SET status='held' WHERE status IN ('waiting','sending')");
      console.log('All sessions revoked and pending mail held.');
    }else throw Error('Use init [config], reset ID, disable ID, backup FILE, verify or invalidate.');
  }finally{db.close()}
}
manage().catch(err=>{console.error(err.message);process.exitCode=1});

