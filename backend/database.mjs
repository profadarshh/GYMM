import pg from 'pg'
import {env} from './config.mjs'
pg.types.setTypeParser(1082,x=>x)
export const pool=new pg.Pool({connectionString:env.DATABASE_URL,options:'-c timezone=Asia/Kolkata'})
export const sql=c=>async(q,...args)=>(await c.query(q,args)).rows
export const query=sql(pool)
export async function tx(fn){
 const c=await pool.connect()
 try{await c.query('begin');const v=await fn(sql(c));await c.query('commit');return v}
 catch(e){await c.query('rollback');throw e}finally{c.release()}
}
