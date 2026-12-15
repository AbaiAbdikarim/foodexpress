import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
const require=createRequire(new URL('../server/package.json',import.meta.url));
const {Client}=require('pg');
const dotenv=require('dotenv');
dotenv.config({path:fileURLToPath(new URL('../.env',import.meta.url)),quiet:true});
if(!process.env.DATABASE_URL) throw new Error('Настрой DATABASE_URL в .env.');
const sql = new Client({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
await sql.connect();
try {
  for (const script of process.argv.includes('--schema-only')?['schema.sql']:['schema.sql','seed.sql']) {
    await sql.query(await readFile(new URL('../db/'+script,import.meta.url),'utf8'));
    console.log('Применён '+script);
  }
} finally { await sql.end(); }
