import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
try {
  await writeFile(new URL('../.env',import.meta.url),`POSTGRES_PASSWORD=${randomBytes(32).toString('hex')}\n`,{flag:'wx',mode:0o600});
  console.log('Created local database secret.');
} catch(error) { if(error.code==='EEXIST') console.log('Using existing .env unchanged.'); else throw error; }
