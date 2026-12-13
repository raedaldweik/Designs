/**
 * Writes the curated demo content (both languages) to a JSON file the backend's data generator reads.
 * Run by `npm run seed`; see ../backend/scripts/generate_data.py.
 */
import './seed-shim';
import { writeFileSync } from 'node:fs';
import * as ministries from '../src/data/ministries';
import * as tenders from '../src/data/tenders';
import * as tenderList from '../src/data/tenderList';
import * as indicators from '../src/data/indicators';
import * as spend from '../src/data/spend';
import * as projects from '../src/data/projects';
import * as network from '../src/data/network';
import * as suppliers from '../src/data/suppliers';
import * as documents from '../src/data/documents';
import * as imaging from '../src/data/imaging';
import * as tenderRecords from '../src/data/tenderRecords';
import * as governorates from '../src/data/governorates';
import * as plain from '../src/views/tenders/plain';

const out = { ministries, tenders, tenderList, indicators, spend, projects, network, suppliers, documents, imaging, tenderRecords, governorates, plain };
writeFileSync(process.argv[2], JSON.stringify(out, (_k, v) => (v instanceof Map ? Object.fromEntries(v) : v instanceof Set ? [...v] : v)));
console.log('wrote', process.argv[2]);
