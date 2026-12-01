'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { Game } = require('./game');

const base = (opts = {}, sup = 'paladin', atk = 'warrior') => {
  const g = new Game({ pause: 0, cooldown: 0, rand: () => 0.5, ...opts });
  g.names = { sup: 'A', atk: 'B' };
  g.act('sup', { type: 'class', cls: sup }); g.act('atk', { type: 'class', cls: atk });
  g.act('sup', { type: 'seen' }); g.act('atk', { type: 'seen' });
  return g;
};
const fight = opts => { const g = base(opts); g.team.floor = 1; g.startFight(false); return g; };
const idx = (g, role, kind) => g.p[role].cards.find(c => c.kind === kind).id;
const put = (g, role, side, index, kind) => g.act(role, { type: 'place', side, index, card: idx(g, role, kind) });
const turn = g => { g.act('sup', { type: 'ready' }); g.act('atk', { type: 'ready' }); };
const use = (g, role, id) => { g.team.bag = [id]; return g.act(role, { type: 'item', index: 0 }); };

test('slot do parceiro precisa de autorização; a carta volta no fim da rodada', () => {
  const g = fight(); g.enemy.hp = 999;
  put(g, 'sup', 'sup', 0, 'shield');
  assert.equal(put(g, 'atk', 'sup', 0, 'attack'), null);
  assert.equal(g.arena.sup[0].by, 'sup', 'ainda não entrou');
  assert.ok(g.act('sup', { type: 'ready' }), 'precisa responder');
  assert.ok(g.act('atk', { type: 'answer', ok: true }), 'quem pede não responde');
  g.act('sup', { type: 'answer', ok: true });
  assert.equal(g.arena.sup[0].by, 'atk');
  put(g, 'atk', 'sup', 1, 'heavy'); g.act('sup', { type: 'answer', ok: false });
  assert.equal(g.arena.sup[1].card, null);
  put(g, 'sup', 'atk', 1, 'heal'); g.act('atk', { type: 'answer', ok: true });
  assert.equal(g.arena.atk[1].by, 'sup', 'vice-versa');
  turn(g); turn(g);
  assert.equal(g.arena.sup[0].card, null); assert.equal(g.arena.atk[1].card, null);
});

test('Bag única com 16 lugares; só uma fumaça por turno', () => {
  const g = fight(); g.enemy.hp = 999;
  assert.equal(g.team.bag.length, 2);
  g.team.bag = ['smoke', 'smoke'];
  assert.equal(g.act('sup', { type: 'item', index: 0 }), null);
  assert.ok(g.act('atk', { type: 'item', index: 0 }));
  turn(g);
  assert.equal(g.act('atk', { type: 'item', index: 0 }), null, 'no turno seguinte pode');
  g.team.bag = Array(16).fill('potion'); g.addItem('bomb'); assert.equal(g.team.bag.length, 16);
});

test('fuga não vale contra Boss; selo corta metade uma vez', () => {
  let g = fight();
  assert.equal(use(g, 'atk', 'escape'), null);
  assert.equal(g.enemy, null); assert.equal(g.team.xp, 0);
  g = base(); g.team.floor = 10; g.startFight(true);
  assert.ok(use(g, 'atk', 'escape'));
  const hp = g.enemy.hp;
  assert.equal(use(g, 'atk', 'seal'), null);
  assert.equal(g.enemy.hp, hp - Math.floor(hp / 2));
  assert.ok(use(g, 'atk', 'seal'));
});

test('Desespero fica mais forte com pouca vida', () => {
  const g = base(); const c = g.card('berserk');
  const full = g.total(c, null); g.team.hp = 5;
  assert.ok(g.total(c, null) >= full + 10);
});

test('vender carta na loja', () => {
  const g = base(); g.team.floor = 5; g.openShop(true);
  const c = g.p.atk.cards[0].id;
  assert.ok(g.act('sup', { type: 'sell', card: c }));
  assert.equal(g.act('atk', { type: 'sell', card: c }), null);
  assert.equal(g.team.gold, 8); assert.equal(g.p.atk.cards.length, 3);
  g.act('atk', { type: 'sell', card: g.p.atk.cards[0].id });
  assert.ok(g.act('atk', { type: 'sell', card: g.p.atk.cards[0].id }), 'mínimo de 2');
});

test('história: chefes sem livrinho, usam itens, e o fim encerra a jornada', () => {
  const g = base({ mode: 'story' });
  g.team.floor = 100; g.startFight(true);
  assert.equal(g.enemy.name, 'Monstro das Almas'); assert.equal(g.view('sup').enemy.book, null);
  assert.equal(g.cutscene.key, 'soul_in');
  g.team.hp = g.team.maxHp = 999; const items = g.enemy.items.length;
  turn(g); turn(g);
  assert.ok(g.enemy.items.length < items);
  g.enemy.hp = 1; g.enemy.guard = 0; g.arena.atk[0] = { card: idx(g, 'atk', 'attack'), by: 'atk', fx: null }; turn(g);
  assert.equal(g.cutscene.key, 'soul_out'); assert.equal(g.phase, 'shop');
  g.team.floor = 150; g.phase = 'explore'; g.startFight(true);
  assert.equal(g.enemy.name, 'Rei Demônio');
  g.enemy.hp = 1; g.arena.atk[0] = { card: idx(g, 'atk', 'attack'), by: 'atk', fx: null }; turn(g);
  assert.equal(g.phase, 'victory');
  assert.equal(base({ mode: 'infinite' }).mode, 'infinite');
  const inf = base(); inf.team.floor = 100; inf.startFight(true); assert.ok(inf.view('sup').enemy.book);
});

test('relógio do Boss resolve o turno sozinho', async () => {
  const g = base({ bossTime: 20, introTime: 0 });
  g.team.floor = 10; g.startFight(true); g.afterChange();
  assert.ok(g.view('sup').timeLeft > 0);
  await new Promise(r => setTimeout(r, 60));
  assert.equal(g.phase, 'confirm'); assert.equal(g.view('sup').timeLeft, null);
  g.dispose();
});

test('relógio do Boss espera a cutscene e o parceiro conectado', () => {
  let online = true;
  const g = base({ mode: 'story', bossTime: 5000, canAuto: () => online });
  g.team.floor = 100; g.startFight(true); g.afterChange();
  assert.equal(g.view('sup').timeLeft, null);
  g.act('sup', { type: 'seen' }); g.act('atk', { type: 'seen' });
  assert.ok(g.view('sup').timeLeft > 0);
  online = false; g.afterChange(); assert.equal(g.view('sup').timeLeft, null);
  g.dispose();
});

test('subida automática e pausa', async () => {
  const g = base({ autoDelay: 15 });
  await new Promise(r => setTimeout(r, 50));
  assert.ok(g.team.floor >= 1); g.dispose();
  const h = base(); h.autoDelay = 15; h.act('sup', { type: 'auto' });
  await new Promise(r => setTimeout(r, 50));
  assert.equal(h.team.floor, 0); h.dispose();
});

test('entradas inválidas são recusadas', () => {
  const g = fight();
  for (const a of [null, { type: '__proto__' }, { type: 'toString' }, { type: 'cede', index: 0 }, { type: 'ping', key: '__proto__' }, { type: 'answer', ok: true },
    { type: 'place', side: 'sup', index: 7 }, { type: 'buy', item: 'i1' }, { type: 'sell', card: 'c1' }, { type: 'item', index: 99 }]) {
    assert.ok(g.act('sup', a), JSON.stringify(a));
  }
});
