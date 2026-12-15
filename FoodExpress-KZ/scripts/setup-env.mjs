import {randomBytes} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
const target = new URL('../.env', import.meta.url);
const template = new URL('../.env.example', import.meta.url);
try {
  const secret=randomBytes(48).toString('hex'), databasePassword=randomBytes(24).toString('hex');
  const env=(await readFile(template,'utf8')).replace(/^JWT_SECRET=.*$/m,'JWT_SECRET='+secret)
    .replace(/^POSTGRES_PASSWORD=.*$/m,'POSTGRES_PASSWORD='+databasePassword);
  await writeFile(target,env,{flag:'wx',mode:0o600});
  console.log('Файл .env создан. Для запуска без Docker проверь DATABASE_URL.');
} catch (error) {
  if (error.code!=='EEXIST') throw error;
  console.log('Файл .env уже существует. Изменения не внесены.');
}
