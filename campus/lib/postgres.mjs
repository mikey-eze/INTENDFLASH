// Atomic compare-and-swap prevents two simultaneous registrations taking the last seat.
export function postgres(pool){
  return {
    async check(){await pool.query("SELECT revision FROM intendflash_campus WHERE id=1");},
    async read(){
      const {rows}=await pool.query('SELECT revision,body FROM intendflash_campus WHERE id=1');
      if(!rows.length)return null;
      return {...rows[0].body,rev:rows[0].revision};
    },
    async save(state){
      const {rev,...body}=state;
      const json=JSON.stringify(body);
      const result=rev===0
        ? await pool.query('INSERT INTO intendflash_campus(id,revision,body) VALUES(1,1,$1::jsonb) ON CONFLICT (id) DO NOTHING RETURNING revision',[json])
        : await pool.query('UPDATE intendflash_campus SET body=$1::jsonb, revision=revision+1 WHERE id=1 AND revision=$2 RETURNING revision',[json,rev]);
      return result.rows.length===1;
    }
  };
}
