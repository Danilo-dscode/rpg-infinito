'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Game } = require('./game');

const base = (sup = 'paladin', atk = 'warrior', rand = () => 0.5) => {
  const g = new Game({ pause: 0, cooldown: 0, rand });
  g.names = { sup: 'A', atk: 'B' };
  g.act('sup', { type: 'class', cls: sup }); g.act('atk', { type: 'class', cls: atk });
  g.act('sup', { type: 'seen' }); g.act('atk', { type: 'seen' });
  return g;
};
const fight = (...a) => { const g = base(...a); g.team.floor = 1; g.startFight(false); return g; };
const idx = (g, role, kind) => g.p[role].cards.find(c => c.kind === kind).id;
const put = (g, role, side, index, kind) => g.act(role, { type: 'place', side, index, card: idx(g, role, kind) });
const turn = g => { g.act('sup', { type: 'ready' }); g.act('atk', { type: 'ready' }); };

test('avançar sobe um andar e só depois que os dois viram a história', () => {
  const g = base(); g.storySeen.atk = false;
  assert.ok(g.act('sup', { type: 'advance' }));
  g.act('atk', { type: 'seen' });
  assert.equal(g.act('sup', { type: 'advance' }), null);
  assert.equal(g.team.floor, 1); assert.equal(g.phase, 'prep');
});

test('baú entrega o mesmo prêmio aos dois', () => {
  for (let n = 0; n < 2000; n++) {
    const g = base('healer', 'mage', Math.random); g.team.level = 3;
    const count = r => [g.p[r].cards.length, g.p[r].bag.join(), g.p[r].fx.length];
    g.chest();
    assert.deepEqual(count('sup'), count('atk'));
  }
});

test('2º slot travado depois do 1º turno', () => {
  const g = fight(); put(g, 'atk', 'atk', 0, 'attack'); turn(g);
  assert.equal(g.phase, 'confirm');
  assert.ok(put(g, 'atk', 'atk', 1, 'heavy'));
});

test('combo, guarda, perfuração e trava de slot', () => {
  const g = fight(); g.enemy.seq = [['x', 10, 'pierce']];
  put(g, 'sup', 'sup', 0, 'shield'); put(g, 'atk', 'atk', 0, 'heavy'); g.enemy.guard = 50;
  const hp = g.enemy.hp; turn(g);
  assert.ok(g.anim.events.some(e => e.name === 'Contra-ataque'));
  assert.equal(hp - g.enemy.hp, 6 + 1 + 4, 'machado quebra a guarda; bônus = metade do bloqueio 8');
  assert.equal(g.team.hp, 35, 'perfuração ignora escudo');
  g.enemy.seq = [['y', 1, 'lock']]; turn(g);
  assert.ok(g.locked);
  assert.ok(g.act(g.locked.side, { type: 'place', side: g.locked.side, index: g.locked.index, card: g.p[g.locked.side].cards[0].id }));
});

test('ceder slot e devolver a carta', () => {
  const g = fight();
  assert.ok(put(g, 'atk', 'sup', 0, 'attack'));
  g.act('sup', { type: 'cede', index: 0 });
  assert.equal(put(g, 'atk', 'sup', 0, 'attack'), null);
  g.enemy.hp = 999; turn(g); turn(g);
  assert.equal(g.ceded.length, 0); assert.equal(g.arena.sup[0].card, null);
});

test('loja no andar 20: ouro compartilhado e os dois precisam sair', () => {
  const g = base(); g.team.floor = 19; g.advance(); g.enemy.hp = 1;
  put(g, 'atk', 'atk', 0, 'attack'); turn(g);
  assert.equal(g.phase, 'shop');
  g.team.gold = 40;
  const card = g.shop.atk[0].id;
  assert.equal(g.act('atk', { type: 'buy', item: card }), null);
  assert.ok(g.act('atk', { type: 'buy', item: card }));
  assert.ok(g.act('sup', { type: 'buy', item: g.shop.sup[0].id }), 'sem ouro');
  turn(g); assert.equal(g.phase, 'explore');
});

test('dá para ceder os dois slots, e só um lado por vez', () => {
  const g = fight();
  g.act('sup', { type: 'cede', index: 0 }); g.act('sup', { type: 'cede', index: 1 });
  assert.equal(g.ceded.length, 2);
  assert.equal(put(g, 'atk', 'sup', 0, 'attack'), null);
  assert.equal(put(g, 'atk', 'sup', 1, 'heavy'), null);
  assert.ok(g.act('atk', { type: 'cede', index: 0 }));
  g.act('sup', { type: 'cede', index: 0 });
  assert.equal(g.arena.sup[0].card, null); assert.ok(g.arena.sup[1].card);
});

test('lojinha no andar 5 e prêmios visíveis', () => {
  const g = base(); g.team.floor = 4; g.advance();
  g.enemy.hp = 1; put(g, 'atk', 'atk', 0, 'attack'); turn(g);
  assert.equal(g.phase, 'shop'); assert.equal(g.shop.sup.length, 3); assert.equal(g.shopBasic, true);
  g.chest = g.chest.bind(g); g.rand = () => .9; g.scene = null; g.chest();
  assert.equal(g.scene.items.sup.length, 1); assert.equal(g.scene.items.atk.length, 1);
});

test('solo: um toque em Pronto vale pelos dois lados', () => {
  const g = fight(); g.solo = true; put(g, 'atk', 'atk', 0, 'attack');
  g.act('sup', { type: 'ready' });
  assert.equal(g.phase, 'confirm');
});

test('itens da Bag funcionam no intervalo entre turnos', () => {
  const g = fight(); g.enemy.hp = g.enemy.maxHp = 100; turn(g);
  assert.equal(g.phase, 'confirm');
  g.p.atk.bag = ['bomb', 'rage']; g.p.sup.bag = ['potion'];
  g.team.hp = 20;
  assert.equal(g.act('sup', { type: 'item', index: 0 }), null);
  assert.equal(g.team.hp, 32);
  assert.equal(g.act('atk', { type: 'item', index: 0 }), null);
  assert.equal(g.enemy.hp, 90); assert.equal(g.phase, 'confirm');
  g.enemy.hp = 5; g.p.atk.bag = ['bomb']; g.act('atk', { type: 'item', index: 0 });
  assert.equal(g.enemy, null);
  assert.ok(g.act('atk', { type: 'item', index: 5 }));
});

test('prévia soma atributos, classe e efeito', () => {
  const g = fight(); g.p.atk.stats.str = 2;
  const c = g.p.atk.cards[0];
  g.act('atk', { type: 'place', side: 'atk', index: 0, card: c.id }); g.act('atk', { type: 'fx', index: 0, fx: 'Chama' });
  assert.equal(g.view('atk').preview[c.id].text, 'Dano ≈ 11');
  const hp = g.enemy.hp; turn(g); assert.equal(hp - g.enemy.hp, 11);
});

test('boss mostra o livrinho; monstro só o próximo golpe', () => {
  const v = fight().view('sup');
  assert.ok(v.enemy.next); assert.equal(v.enemy.book, null); assert.equal(v.enemy.seq, undefined);
  const g = base(); g.team.floor = 10; g.startFight(true);
  assert.ok(g.view('atk').enemy.book.length >= 4);
});

test('entradas inválidas são recusadas', () => {
  const g = fight();
  for (const a of [null, { type: '__proto__' }, { type: 'toString' }, { type: 'class', cls: 'mage' }, { type: 'ping', key: '__proto__' },
    { type: 'place', side: 'sup', index: 7 }, { type: 'buy', item: 'i1' }, { type: 'levelup', stat: '__proto__' }, { type: 'advance' }]) {
    assert.ok(g.act('sup', a), JSON.stringify(a));
  }
});
