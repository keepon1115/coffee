import test from 'node:test';
import assert from 'node:assert/strict';
import { words, appears } from '../app/js/coffee-words.js';

test('A–Z の全見出しが英語順で、日英の例文を持つ', () => {
  const names = words.map(w=>w[1]);
  assert.deepEqual(names, [...new Set(names)].sort((a,b)=>a.localeCompare(b)));
  assert.equal([...new Set(names.map(n=>n[0]))].join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  for (const [ja,en,s,t] of words) {
    assert.match(ja, /[ぁ-龠]/);
    assert.match(en, /^[A-Za-z -]+$/);
    assert.match(s, /[a-z]/);
    assert.match(t, /[ぁ-龠]/);
  }
});

test('感想からぶどうとグレープフルーツを区別する', () => {
  const grape = words.find(w=>w[1]==='Grape');
  for (const term of ['グレープ','ぶどう','ブドウ','GRAPES']) assert.ok(appears(term,grape));
  for (const term of ['グレープフルーツ','Grapefruit']) assert.ok(!appears(term,grape));
});
