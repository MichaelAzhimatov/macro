// 4.1.1 usda-api — command line: data/usda.sqlite → data/d1/NNN.sql
import { DatabaseSync } from 'node:sqlite';
import { exportD1 } from './export-d1';

const files = exportD1(new DatabaseSync(process.argv[2] ?? '/home/user/macro/data/usda.sqlite', { readOnly: true }), process.argv[3] ?? '/home/user/macro/data/d1');
console.log(`${files.length} files:\n${files.join('\n')}`);
