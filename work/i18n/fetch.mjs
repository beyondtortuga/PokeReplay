import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/box/ittai/pokemon-tv/.tools/node_modules/playwright-core');
const b = await chromium.launch({ executablePath: '/opt/ungoogled-chromium/chrome', args: ['--no-sandbox'] });
const pg = await b.newPage();
const url = process.argv[2], out = process.argv[3];
await pg.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
for (let i = 0; i < 20; i++) { await pg.waitForTimeout(2000); const t = await pg.title(); if (!/bot|moment/i.test(t)) break; }
console.log(await pg.title());
fs.writeFileSync(out, await pg.content());
await b.close();
