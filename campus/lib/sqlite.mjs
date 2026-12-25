import {DatabaseSync} from 'node:sqlite';
export function sqlite(path=':memory:'){
  const db=new DatabaseSync(path);
  db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS campus(id INTEGER PRIMARY KEY,revision INTEGER NOT NULL,body TEXT NOT NULL)');
  return {
    check(){db.prepare('SELECT revision FROM campus WHERE id=1').get()},
    read(){
      const row=db.prepare('SELECT revision,body FROM campus WHERE id=1').get();
      return row?{...JSON.parse(row.body),rev:row.revision}:null;
    },
    save({rev,...body}){
      const json=JSON.stringify(body);
      return 1===(rev===0?db.prepare('INSERT OR IGNORE INTO campus VALUES(1,1,?)').run(json)
        :db.prepare('UPDATE campus SET revision=revision+1,body=? WHERE id=1 AND revision=?').run(json,rev)).changes;
    },
    close(){db.close()}
  };
}
