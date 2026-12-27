import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plainProblem } from '../../web/src/lib/render-problems.ts';

const fr = { noConnection: 'La base de données ne répond pas.', wrongType: '« {1} » n’est pas un nombre.', unknown: 'BIRT n’a pas pu le faire.', writesQuery: 'Cette requête n’a pas été lancée.', noImage: 'L’image n’est pas affichée.' };
const RAW = [
  'There is an error in get connection, Connection to 127.0.0.1:55432 refused. Check that the hostname and port are correct.',
  'The original dataType of value FC260003 is class java.lang.String which can not be converted to the assigned dataType class java.math.BigDecimal.',
  'org.eclipse.birt.data.engine.core.DataException: Something nobody has a sentence for.',
];

test('a message of BIRT becomes a sentence of the interface, with the original kept as detail', () => {
  for (const raw of RAW) {
    const { text, detail } = plainProblem(raw, fr);
    assert.doesNotMatch(text, /refused|dataType|Exception|nobody/);
    assert.equal(detail, raw);
  }
  assert.equal(plainProblem(RAW[0], fr).text, fr.noConnection);
  assert.equal(plainProblem('DDL/write SQL blocked by DDL Safety Guard; switched to mock preview.', fr).text, fr.writesQuery);
  assert.equal(plainProblem('Image #123 has no address: it is not shown.', fr).text, fr.noImage);
  assert.match(plainProblem(RAW[1], fr).text, /FC260003/);
  assert.equal(plainProblem(RAW[2], fr).text, fr.unknown);
});

test('a sentence already written for the user is left alone', () => {
  for (const said of ['Le jeu de données est créé.', 'La requête a été refusée.', 'The database cannot be reached.']) {
    assert.deepEqual(plainProblem(said, fr), { text: said, detail: null });
  }
});
