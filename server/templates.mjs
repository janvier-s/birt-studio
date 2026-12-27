// The templates a new report starts from: the ones of BIRT Studio, in this folder, and the ones of the user, in the folder
// of BIRT Studio on the computer (template.rptdesign, info.json and the picture of each).
import { checkStore, writePrivate } from './studio-home.mjs';
import { randomBytes } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { filesBeside, withoutSecrets } from './template-secrets.mjs';

const OURS = fileURLToPath(new URL('./templates/', import.meta.url));
/** Their names and descriptions are in web/src/lib/template-text.ts */
export const OUR_TEMPLATES = ['vide', 'facture', 'commande', 'livraison', 'liste', 'lettre', 'etiquettes'];

const MAX_PICTURE = 1_500_000;
const PICTURES = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff] };
const problem = (code, message, detail) => Object.assign(new Error(message), { code, detail });
const line = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

function pictureOf(dataUrl) {
  if (!dataUrl) return null;
  const [, type, data] = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl) ?? [];
  const body = data && Buffer.from(data, 'base64');
  if (!body || body.length > MAX_PICTURE || !PICTURES[type].every((byte, i) => body[i] === byte)) throw problem('TEMPLATE_PICTURE', 'This picture cannot be used');
  return { file: `preview.${type}`, body };
}

export function createTemplates({ home }) {
  const folder = path.join(home, 'templates');

  function own() {
    if (!existsSync(checkStore(folder))) return [];
    return readdirSync(folder).flatMap((id) => {
      try {
        if (!/^[0-9a-f]{12}$/.test(id) || !lstatSync(path.join(folder, id)).isDirectory()) return [];
        const regular = (file) => lstatSync(path.join(folder, id, file), { throwIfNoEntry: false })?.isFile();
        if (!regular('info.json') || !regular('template.rptdesign')) return [];
        const { name, description, created } = JSON.parse(readFileSync(path.join(folder, id, 'info.json'), 'utf8'));
        const picture = Object.keys(PICTURES).map((type) => `preview.${type}`).find(regular);
        return [{ id, name: line(name, 80), description: line(description, 200), created, picture }];
      } catch {
        // A damaged one is left alone, and not offered
        return [];
      }
    }).sort((a, b) => a.name.localeCompare(b.name));
  }
  const find = (id) => {
    if (OUR_TEMPLATES.includes(id)) return { file: path.join(OURS, `${id}.rptdesign`), picture: path.join(OURS, `${id}.webp`) };
    const mine = own().find((one) => one.id === id);
    if (!mine) throw problem('TEMPLATE_UNKNOWN', 'This template does not exist any more');
    const at = path.join(folder, id);
    return { mine, at, file: path.join(at, 'template.rptdesign'), picture: mine.picture && path.join(at, mine.picture) };
  };

  return {
    list: () => ({ ours: OUR_TEMPLATES, own: own().map(({ picture, ...one }) => ({ ...one, picture: Boolean(picture) })) }),

    /** A new file, never over another one */
    create({ id, file }) {
      const { file: from } = find(id);
      if (typeof file !== 'string' || !path.isAbsolute(file) || !/\.rptdesign$/i.test(file)) throw problem('TEMPLATE_PLACE', 'The file needs a folder and a name');
      const target = path.normalize(file);
      if (!statSync(path.dirname(target), { throwIfNoEntry: false })?.isDirectory()) throw problem('TEMPLATE_FOLDER', `This folder does not exist: ${path.dirname(target)}`, path.dirname(target));
      try {
        writeFileSync(target, readFileSync(from), { flag: 'wx' });
      } catch (err) {
        if (err.code === 'EEXIST') throw problem('TEMPLATE_EXISTS', `A file already has this name: ${path.basename(target)}`, path.basename(target));
        throw problem('TEMPLATE_DISK', `The file could not be written: ${err.message}`, err.message);
      }
      return { path: target };
    },

    /** A ready-to-open demo report inside the app home folder, never touching user files */
    demo() {
      const dir = path.join(home, 'demo');
      mkdirSync(checkStore(dir), { recursive: true, mode: 0o700 });
      const target = path.join(dir, 'facture-demo.rptdesign');
      writePrivate(target, readFileSync(find('facture').file));
      return { path: target };
    },

    /** What the user must know before a report becomes a template */
    check: (xml) => ({ secrets: withoutSecrets(xml).found, files: filesBeside(xml) }),

    save({ name, description, picture }, xml) {
      const title = line(name, 80);
      if (!title) throw problem('TEMPLATE_NAME', 'The template needs a name');
      const image = pictureOf(picture);
      const clean = withoutSecrets(xml);
      mkdirSync(checkStore(folder), { recursive: true, mode: 0o700 });
      const next = mkdtempSync(path.join(home, 'template-'));
      try {
        writeFileSync(path.join(next, 'template.rptdesign'), clean.xml, { mode: 0o600 });
        writeFileSync(path.join(next, 'info.json'), `${JSON.stringify({ name: title, description: line(description, 200), created: new Date().toISOString() })}\n`, { mode: 0o600 });
        if (image) writeFileSync(path.join(next, image.file), image.body, { mode: 0o600 });
        renameSync(next, path.join(folder, randomBytes(6).toString('hex')));
      } finally {
        rmSync(next, { recursive: true, force: true });
      }
      return { removed: clean.found };
    },

    remove(id) {
      const { mine, at } = find(id);
      if (!mine) throw problem('TEMPLATE_OURS', 'The templates of BIRT Studio cannot be deleted');
      rmSync(at, { recursive: true, force: true });
    },

    picture(id) {
      const { picture } = find(id);
      if (!picture || !existsSync(picture)) return null;
      return { type: `image/${path.extname(picture).slice(1)}`, body: readFileSync(picture) };
    },
  };
}
