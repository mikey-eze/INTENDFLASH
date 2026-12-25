import {getDatabase} from '@netlify/database';
import {postgres} from '../../lib/postgres.mjs';
import {handle} from '../../lib/handler.mjs';
export const config={path:'/api/*'};
let store;
export default async function campus(req){
  try{
    const owner=process.env.INTENDFLASH_ADMIN_HASH;
    if(!/^[a-f0-9]{64}$/.test(owner||''))throw new Error('Configuration missing');
    store??=postgres(getDatabase().pool);
    return await handle(req,store,owner);
  }catch{
    return Response.json({error:'The private service is unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
