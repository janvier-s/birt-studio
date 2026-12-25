#!/usr/bin/env node
// Opens BIRT Studio in the browser with a single-use link: node server/open-link.mjs [--print] [port] [address]
import { execFile } from 'node:child_process';
import { createLink } from './studio-home.mjs';

const args = process.argv.slice(2);
const [port = process.env.BIRT_BRIDGE_PORT || '4171', origin] = args.filter((a) => a !== '--print');
const link = createLink(Number(port), origin);
if (args.includes('--print') || process.platform !== 'darwin') console.log(link);
else execFile('open', [link]);
