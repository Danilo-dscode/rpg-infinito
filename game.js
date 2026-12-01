'use strict';
// Regras do jogo. Não conhece rede: o server.js só repassa ações para cá.
const ROLES = ['sup', 'atk'];
const other = r => (r === 'sup' ? 'atk' : 'sup');
const ROLE_NAME = { sup: 'Suporte', atk: 'Ataque' };

// ===== BALANCEAMENTO: ajuste os números aqui =====
// O número escrito na carta é o efeito dela (antes de atributos e efeitos).
const CARDS = {
  shield:  { name: 'Escudo',   base: 7, tab: 'skill', desc: 'Bloqueia dano neste turno.' },
  thorns:  { name: 'Espinhos', base: 4, tab: 'skill', desc: 'Bloqueia e devolve o mesmo valor ao inimigo, se ele atacar.' },
  heal:    { name: 'Cura',     base: 6, tab: 'extra', desc: 'Recupera vida do corpo.' },
  attack:  { name: 'Espada',   base: 6, tab: 'skill', desc: 'Golpe simples e forte.' },
  heavy:   { name: 'Machado',  base: 6, tab: 'skill', desc: 'Ataque pesado: quebra a guarda do inimigo antes de ferir.' },
  spark:   { name: 'Faísca',   base: 6, tab: 'skill', desc: 'Magia: atravessa a guarda do inimigo.' },
  drain:   { name: 'Dreno',    base: 4, tab: 'skill', desc: 'Fere e recupera metade do dano causado.' },
  execute: { name: 'Foice',    base: 4, tab: 'skill', desc: '+6 de dano se o inimigo estiver com metade da vida ou menos.' },
  berserk: { name: 'Desespero', base: 4, tab: 'skill', desc: 'Quanto menos vida vocês têm, mais forte: até +12.' },
  fury:    { name: 'Fúria',    base: 7, tab: 'extra', desc: 'Soma o valor ao próximo golpe da dupla.' },
};
const CLASSES = {
  paladin: { role: 'sup', name: 'Paladino',   desc: '+1 em todo bloqueio. Usa Espinhos.', start: ['shield', 'shield', 'thorns', 'heal'], pool: ['shield', 'thorns', 'heal'] },
  healer:  { role: 'sup', name: 'Curandeiro', desc: '+2 em toda cura. Duas curas no início.', start: ['shield', 'shield', 'heal', 'heal'], pool: ['shield', 'thorns', 'heal'] },
  warrior: { role: 'atk', name: 'Guerreiro',  desc: '+1 em golpes de arma. Usa Machado.', start: ['attack', 'attack', 'heavy', 'fury'], pool: ['attack', 'heavy', 'execute', 'berserk', 'fury'] },
  mage:    { role: 'atk', name: 'Mago',       desc: '+1 em magias. Ignora guarda e drena vida.', start: ['spark', 'spark', 'drain', 'fury'], pool: ['spark', 'drain', 'execute', 'berserk', 'fury'] },
};
const FX = {
  Barreira:      { side: 'sup', desc: '+2 de bloqueio' },
  'Regeneração': { side: 'sup', desc: '+2 de vida ao usar a carta' },
  Chama:         { side: 'atk', desc: '+2 de dano' },
  Veneno:        { side: 'atk', desc: '+1 de veneno acumulado' },
};
const COMBOS = [
  { a: 'shield', b: 'heavy',  name: 'Contra-ataque',    desc: 'dano extra igual à metade do bloqueio' },
  { a: 'shield', b: 'spark',  name: 'Escudo arcano',    desc: '+4 de bloqueio' },
  { a: 'heal',   b: 'attack', name: 'Golpe abençoado',  desc: '+4 de dano' },
  { a: 'heal',   b: 'drain',  name: 'Pacto vital',      desc: '+5 de cura' },
  { a: 'thorns', b: 'fury',   name: 'Muralha furiosa',  desc: 'espinhos em dobro' },
];
const PINGS = { slot: 'Posso usar um slot?', heal: 'Preciso de cura!', hold: 'Segura o ataque!', guard: 'Defende agora!', nice: 'Boa!',
  combo: 'Vamos de combo?', axe: 'Quebra a guarda!', item: 'Usa um item!', save: 'Guarda os itens!', wait: 'Espera um pouco', go: 'Pode confirmar!',
  shop: 'Deixa ouro pra mim', thanks: 'Valeu!', sorry: 'Foi mal!', boss: 'Cuidado com o Boss!',
  e1: '👍', e2: '👎', e3: '😂', e4: '😱', e5: '😭', e6: '😡', e7: '🔥', e8: '❤️', e9: '🙏', e10: '💀', e11: '🎉', e12: '🤔' };
// itens da Bag. use: 'any' (também fora de combate) ou 'fight' (preparação e intervalo entre turnos)
const ITEMS = {
  potion:    { name: 'Poção',          desc: '+12 de vida.',                          price: 12, use: 'any' },
  bigpotion: { name: 'Poção grande',   desc: '+25 de vida.',                          price: 24, use: 'any' },
  bomb:      { name: 'Bomba',          desc: '10 de dano na hora (atravessa guarda).', price: 18, use: 'fight' },
  stone:     { name: 'Pele de pedra',  desc: '+8 de bloqueio no próximo turno.',      price: 14, use: 'fight' },
  rage:      { name: 'Elixir de fúria', desc: '+6 no próximo golpe.',                 price: 14, use: 'fight' },
  smoke:     { name: 'Fumaça',         desc: 'O próximo ataque inimigo causa metade.', price: 18, use: 'fight' },
  key:       { name: 'Chave mestra',   desc: 'Abre o slot travado pelo inimigo.',     price: 12, use: 'fight' },
  escape:    { name: 'Pergaminho fuga', desc: 'Foge do combate, sem prêmios. Não vale contra Boss.', price: 35, use: 'fight' },
  seal:      { name: 'Selo da ruína',  desc: 'Corta pela metade a vida atual do Boss. Uma vez por luta.', price: 120, use: 'fight' },
};
const BAG_SIZE = 16; // Bag única, da dupla
const START_HP = 45, SHOP_EVERY = 10, BOSS_EVERY = 10, GROWTH = 0.023;
const PRICE = { card: 30, effect: 40, vigor: 30 };
const BASIC_PRICE = { card: 20 };   // lojinha dos andares 5, 15, 25...
const STORY_GROWTH = 0.014;              // no modo história os inimigos crescem mais devagar
const SOUL_FLOOR = 100, KING_FLOOR = 150;
const MINI_SHOP_EVERY = 5, DROP_CHANCE = 0.3;   // chance de cada um ganhar carta ao vencer um monstro

// golpes: [nome, valor, tipo]  tipo: hit | pierce (fura escudo) | guard (se defende) | lock (trava slot)
const TEMPLATES = [
  { hp: 24, seq: [['Ataque', 7, 'hit'], ['Golpe', 10, 'hit'], ['Casco duro', 6, 'guard']] },
  { hp: 22, seq: [['Investida', 9, 'hit'], ['Presa afiada', 5, 'pierce'], ['Ataque feroz', 11, 'hit']] },
  { hp: 26, seq: [['Corte', 8, 'hit'], ['Amarras', 4, 'lock'], ['Estocada', 10, 'hit']] },
];
const BOSSES = [
  { name: 'Górgon, o Destruidor', sprite: 'gorgon', hp: 55, seq: [['Soco brutal', 9, 'hit'], ['Pele de pedra', 8, 'guard'], ['Investida', 13, 'hit'], ['Preparação', 0, 'hit'], ['Destruição', 19, 'hit']] },
  { name: 'Bruxa das Cinzas', sprite: 'witch', hp: 50, seq: [['Raio sombrio', 9, 'hit'], ['Maldição', 5, 'lock'], ['Raio que atravessa', 7, 'pierce'], ['Explosão arcana', 16, 'hit']] },
  { name: 'Touro de Ferro', sprite: 'ironbull', hp: 62, seq: [['Chifrada', 11, 'hit'], ['Couraça', 9, 'guard'], ['Chifre perfurante', 8, 'pierce'], ['Fúria', 17, 'hit']] },
  { name: 'Rei Esqueleto', sprite: 'reiesqueleto', hp: 60, seq: [['Cetro de osso', 10, 'hit'], ['Grilhões', 6, 'lock'], ['Muralha de ossos', 10, 'guard'], ['Ceifa real', 18, 'hit']] },
  { name: 'Hidra do Pântano', sprite: 'hidra', hp: 66, seq: [['Três mordidas', 12, 'hit'], ['Ácido', 8, 'pierce'], ['Escamas', 10, 'guard'], ['Dilúvio', 18, 'hit']] },
];
const TAUNTS = ['Esse será seu fim!', 'Até aqui achou que estava fácil?', 'Sua morte será lenta.', 'Duas almas, um só túmulo.',
  'O Rei Demônio manda lembranças.', 'Vocês não passam daqui!', 'Que corpo frágil vocês dividem...'];
// Chefes da história: sem livrinho, e usam itens como a dupla. Valores já são os finais.
const SOUL = { story: 'soul', name: 'Monstro das Almas', sprite: 'soul', hp: 312, seq: [['Garra espectral', 26, 'hit'], ['Lamento', 15, 'pierce'], ['Véu das almas', 19, 'guard'], ['Correntes', 12, 'lock'], ['Colheita de almas', 39, 'hit']],
  items: ['potion', 'potion', 'potion', 'bomb', 'bomb', 'stone', 'stone', 'rage', 'rage', 'smoke', 'smoke'], taunt: 'Fui eu que costurei vocês. E agora vou desfazer os dois.' };
const KING = { story: 'king', name: 'Rei Demônio', sprite: 'demon', hp: 380, seq: [['Lâmina do abismo', 29, 'hit'], ['Olhar do rei', 17, 'pierce'], ['Trono de ossos', 23, 'guard'], ['Decreto', 16, 'lock'], ['Fim dos tempos', 45, 'hit']],
  items: ['potion', 'potion', 'potion', 'potion', 'bomb', 'bomb', 'bomb', 'stone', 'stone', 'rage', 'rage', 'rage', 'smoke', 'smoke'], taunt: 'Ajoelhem-se. Os dois.' };

// [nome, feminino?]
const NOUNS = [['javali'],['lobo'],['hiena',1],['urso'],['pantera',1],['rato'],['goblin'],['orc'],['ogro'],['troll'],['kobold'],['ciclope'],['zumbi'],
  ['múmia',1],['esqueleto'],['aranha',1],['besouro'],['escorpião'],['morcego'],['corvo'],['gárgula',1],['harpia',1],['crocodilo'],['lagarto'],
  ['sapo'],['minotauro'],['slime'],['gosma',1],['fantasma'],['espectro'],['golem'],['cogumelo'],['planta carnívora',1],['cobra',1],['serpente',1],
  ['diabrete'],['vampiro'],['feiticeira',1]];
const ADJ = [['raivoso','raivosa'],['das trevas'],['faminto','faminta'],['imperial'],['ancestral'],['corrompido','corrompida'],['selvagem'],
  ['de gelo'],['venenoso','venenosa'],['errante'],['amaldiçoado','amaldiçoada'],['de fogo'],['sombrio','sombria'],['feroz'],['sangrento','sangrenta'],
  ['de pedra'],['gigante'],['enfurecido','enfurecida'],['putrefato','putrefata'],['do abismo'],['carniceiro','carniceira'],['das cavernas'],['de cristal'],['demoníaco','demoníaca']];

class Game {
  constructor(opts = {}) {
    this.rand = opts.rand || Math.random;
    this.pause = opts.pause ?? null; // null = proporcional à animação
    this.cooldown = opts.cooldown ?? 900;
    this.onChange = opts.onChange || (() => {});
    this.names = { sup: null, atk: null };
    this.record = 0;
    this.uid = 0;
    this.journey = 0;
    this.mode = opts.mode === 'story' ? 'story' : 'infinite';
    this.storySeen = { sup: this.mode !== 'story', atk: this.mode !== 'story' };
    // relógios: 0 = desligado (o server.js liga)
    this.autoDelay = opts.autoDelay || 0;
    this.bossTime = opts.bossTime || 0;
    this.introTime = opts.introTime ?? 5000;
    this.canAuto = opts.canAuto || (() => true);
    this.pings = {};
    this.reset();
  }
  pick(list) { return list[Math.floor(this.rand() * list.length)]; }
  card(kind, tier = 0) { return { id: 'c' + (++this.uid), kind, value: CARDS[kind].base + tier }; }
  say(text) { this.log.unshift({ n: ++this.uid, text }); this.log.length = Math.min(this.log.length, 60); }

  reset() {
    this.dispose();
    this.journey++;
    this.team = { level: 1, xp: 0, gold: 0, hp: START_HP, maxHp: START_HP, floor: 0 };
    const mk = (a, b, fx) => ({ cls: null, stats: { [a]: 0, [b]: 0 }, cards: [], fx: [fx], pending: 0 });
    this.team.bag = ['potion', 'potion'];
    this.requests = { sup: null, atk: null };
    this.cutscene = null;
    this.auto = true;
    this.p = { sup: mk('def', 'int', 'Barreira'), atk: mk('str', 'luk', 'Chama') };
    const empty = () => [{ card: null, by: null, fx: null }, { card: null, by: null, fx: null }];
    this.arena = { sup: empty(), atk: empty() };
    this.locked = this.pendingLock = this.scene = null;
    this.ready = { sup: false, atk: false };
    this.enemy = this.shop = this.anim = null;
    this.buff = this.itemBlock = 0;
    this.smoke = this.smokeUsed = false;
    this.step = 0;
    this.phase = 'setup';
    this.path = [];
    this.log = [];
    this.lastAdvance = 0;
    this.say('Uma nova jornada começa.');
  }

  both() { return !!(this.names.sup && this.names.atk); }

  // ---------- relógios ----------
  dispose() {
    clearTimeout(this.timer); clearTimeout(this.autoTimer); clearTimeout(this.bossTimer);
    this.autoTimer = this.bossTimer = this.deadline = null;
  }
  afterChange() { this.syncBossClock(); this.scheduleAuto(); this.onChange(); }
  autoReady() {
    return this.auto && this.phase === 'explore' && this.both() && this.canAuto() && ROLES.every(r => this.storySeen[r] && !this.p[r].pending);
  }
  scheduleAuto() {
    if (!this.autoDelay || !this.autoReady()) { clearTimeout(this.autoTimer); this.autoTimer = null; return; }
    if (this.autoTimer) return;
    this.autoTimer = setTimeout(() => {
      this.autoTimer = null;
      if (!this.autoReady()) return;
      this.anim = this.scene = null;
      this.advance();
      this.afterChange();
    }, this.scene ? this.autoDelay * 2.2 : this.autoDelay);
  }
  // no Boss a preparação tem tempo limitado
  syncBossClock() {
    // o relógio só corre com os dois conectados e depois das cutscenes
    if (!(this.bossTime && this.phase === 'prep' && this.enemy?.boss && this.canAuto() && ROLES.every(r => this.storySeen[r]))) {
      clearTimeout(this.bossTimer); this.bossTimer = this.deadline = null; return;
    }
    if (this.deadline) return;
    const extra = this.enemy.turn === 0 ? this.introTime : 0;
    this.deadline = Date.now() + this.bossTime + extra;
    this.bossTimer = setTimeout(() => this.timeUp(), this.bossTime + extra);
  }
  timeUp() {
    this.bossTimer = this.deadline = null;
    if (this.phase !== 'prep' || !this.enemy?.boss || !this.both()) return;
    this.say('⏱ Tempo esgotado! O combate começa.');
    this.resolveTurn();
    this.afterChange();
  }
  resolveTurn() {
    const turn = this.phase === 'prep' ? 0 : 1;
    this.phase = 'resolving';
    this.step = turn;
    this.ready = { sup: false, atk: false };
    this.requests = { sup: null, atk: null };
    this.playTurn(turn);
    this.smokeUsed = false;
    if (this.phase !== 'resolving') return; // vitória, loja ou morte
    const next = () => {
      if (this.phase !== 'resolving') return;
      if (turn === 0) this.phase = 'confirm';
      else { this.endRound(); this.phase = 'prep'; }
    };
    const wait = this.pause ?? Math.max(2200, this.anim.events.length * 650 + 500);
    if (wait) this.timer = setTimeout(() => { next(); this.afterChange(); }, wait); else next();
  }

  // ---------- ações (retornam uma mensagem em caso de erro) ----------
  act(role, a) {
    if (!ROLES.includes(role) || !a) return 'Ação inválida.';
    if (!this.both() && a.type !== 'leave') return 'Aguardando o parceiro entrar na sala.';
    const fn = Object.prototype.hasOwnProperty.call(ACTIONS, a.type) && ACTIONS[a.type];
    if (!fn) return 'Ação inválida.';
    const err = fn.call(this, role, a);
    if (!err) this.afterChange();
    return err || null;
  }
  canArrange(role) {
    if (!['explore', 'prep'].includes(this.phase)) return this.phase === 'confirm' ? 'O 2º slot está travado: apenas confirme.' : 'Agora não dá para mexer.';
    if (this.ready[role]) return 'Cancele o "Pronto" para mexer.';
    return null;
  }
  isAt(ref, side, i) { return !!ref && ref.side === side && ref.index === i; }
  // slot emprestado = tem carta de quem não é o dono do lado
  isCeded(side, i) { const s = this.arena[side][i]; return !!s.by && s.by !== side; }
  setCard(role, side, index, card) {
    for (const s of ROLES) for (const x of this.arena[s]) if (x.card === card) { x.card = null; x.by = null; }
    Object.assign(this.arena[side][index], { card, by: role });
  }
  // cena mostrada na tela (descanso, fonte, prêmios)
  show(kind, extra = {}) { this.scene = { id: ++this.uid, kind, items: { sup: [], atk: [], team: [] }, gold: 0, heal: 0, ...extra }; return this.scene; }
  prize(side, text, card) { if (!this.scene) this.show('reward'); this.scene.items[side].push({ text, card: card || null }); }

  // ---------- andares ----------
  advance() {
    const floor = ++this.team.floor;
    this.record = Math.max(this.record, floor);
    const r = this.rand();
    const type = floor % BOSS_EVERY === 0 ? 'boss' : floor === 1 || r < .56 ? 'monster' : r < .74 ? 'treasure' : r < .84 ? 'event' : r < .94 ? 'rest' : 'empty';
    this.path.push({ floor, type });
    if (this.path.length > 6) this.path.shift();
    this.say(`— Andar ${floor} —`);
    if (type === 'monster' || type === 'boss') return this.startFight(type === 'boss');
    if (type === 'empty') this.say('Um salão silencioso. Nada aqui.');
    if (type === 'rest') { const n = this.heal(Math.ceil(this.team.maxHp * .3)); this.show('sleep', { heal: n }); this.say(`Fogueira: +${n} de vida.`); }
    if (type === 'treasure') this.chest();
    if (type === 'event') this.event();
    if (this.phase !== 'dead') this.finishFloor();
  }
  finishFloor() {
    const f = this.team.floor;
    if (f && f % SHOP_EVERY === 0) this.openShop(false);
    else if (f && f % MINI_SHOP_EVERY === 0) this.openShop(true);
    else this.phase = 'explore';
  }
  heal(n) { const b = this.team.hp; this.team.hp = Math.min(this.team.maxHp, b + n); return this.team.hp - b; }
  tier() { return Math.floor(this.team.floor / 12); }

  addItem(id) {
    if (this.team.bag.length >= BAG_SIZE) { this.team.gold += 5; this.say('Bag cheia: o item virou 5 de ouro.'); return; }
    this.team.bag.push(id);
    this.prize('team', ITEMS[id].name);
    this.say(`A dupla ganhou ${ITEMS[id].name}.`);
  }
  // um item para cada um, na Bag da dupla
  itemBoth() { const id = this.pick(Object.keys(ITEMS).filter(k => k !== 'seal')); this.addItem(id); this.addItem(id); }

  // Baú: um único sorteio, e os DOIS recebem o mesmo tipo de prêmio.
  chest() {
    const r = this.rand();
    if (r < .08 && this.team.level >= 2 && this.giveFxBoth('Baú raro')) return;
    this.show('chest');
    if (r < .3) { const g = 14 + this.tier() * 4; this.team.gold += g; this.scene.gold = g; this.say(`Baú: +${g} de ouro para a dupla.`); }
    else if (r < .55) this.itemBoth();
    else { ROLES.forEach(s => this.giveCard(s, this.tier())); }
  }
  giveCard(side, tier) {
    const c = this.card(this.pick(CLASSES[this.p[side].cls].pool), tier);
    this.p[side].cards.push(c);
    this.prize(side, `${CARDS[c.kind].name} ${c.value}`, c);
    this.say(`${ROLE_NAME[side]} ganhou ${CARDS[c.kind].name} ${c.value}.`);
  }
  missingFx(side) { return Object.keys(FX).filter(f => FX[f].side === side && !this.p[side].fx.includes(f)); }
  giveFxBoth(source) {
    let any = false;
    for (const side of ROLES) {
      const f = this.missingFx(side)[0];
      if (f) { this.p[side].fx.push(f); this.prize(side, `Efeito ${f}`); this.say(`✨ ${source}: efeito ${f} para o ${ROLE_NAME[side]}!`); any = true; }
    }
    return any;
  }
  event() {
    const e = Math.floor(this.rand() * 4);
    if (e === 0) { const n = this.heal(14); this.show('fountain', { heal: n }); this.say(`Fonte da vida: +${n} de vida.`); }
    if (e === 1) { this.team.hp = Math.max(0, this.team.hp - 5); this.say('Armadilha: -5 de vida.'); if (!this.team.hp) this.die(); }
    if (e === 2) { this.team.gold += 18; this.say('Bolsa esquecida: +18 de ouro.'); }
    if (e === 3) { this.p.sup.stats.int++; this.p.atk.stats.luk++; this.say('Altar antigo: +1 Inteligência e +1 Sorte.'); }
  }

  // ---------- loja ----------
  openShop(basic) {
    this.phase = 'shop';
    this.ready = { sup: false, atk: false };
    this.shop = { team: [] };
    this.shopBasic = basic;
    const price = basic ? BASIC_PRICE : PRICE;
    const add = (list, it) => list.push({ id: 'i' + (++this.uid), sold: false, price: price[it.type], ...it });
    for (const side of ROLES) {
      const items = [];
      const pool = [...CLASSES[this.p[side].cls].pool];
      for (let i = 0; i < (basic ? 1 : 2); i++) {
        const kind = pool.splice(Math.floor(this.rand() * pool.length), 1)[0];
        add(items, { type: 'card', kind, value: CARDS[kind].base + this.tier() + (basic ? 0 : 1) });
      }
      if (!basic) { const f = this.missingFx(side)[0]; if (f) add(items, { type: 'effect', fx: f }); }
      this.shop[side] = items;
    }
    const others = Object.keys(ITEMS).filter(k => !['potion', 'seal', 'escape'].includes(k));
    const ids = ['potion', 'potion', 'escape', ...Array.from({ length: basic ? 2 : 3 }, () => others.splice(Math.floor(this.rand() * others.length), 1)[0])];
    if (!basic) ids.push('seal');
    for (const id of ids) add(this.shop.team, { type: 'item', item: id, price: ITEMS[id].price });
    if (!basic) add(this.shop.team, { type: 'vigor' });
    this.say(basic ? '🛒 Uma banca de mercador aparece.' : '🛒 O grande mercador surge entre os andares.');
  }
  sellPrice(c) { return 8 + Math.max(0, c.value - CARDS[c.kind].base) * 4; }

  // ---------- combate ----------
  startFight(boss) {
    const f = this.team.floor;
    const story = this.mode === 'story';
    const scale = 1 + (f - 1) * (story ? STORY_GROWTH : GROWTH);
    const special = boss && story ? (f === SOUL_FLOOR ? SOUL : f === KING_FLOOR ? KING : null) : null;
    let data;
    if (special) data = special;
    else if (boss) data = BOSSES[Math.max(0, Math.floor(f / BOSS_EVERY) - 1) % BOSSES.length];
    else {
      const [noun, fem] = this.pick(NOUNS);
      const adj = this.pick(ADJ);
      data = { ...this.pick(TEMPLATES), name: `${noun} ${fem && adj[1] ? adj[1] : adj[0]}`, sprite: noun };
    }
    const k = special ? 1 : scale;
    const hp = Math.ceil(data.hp * k);
    this.enemy = { boss, name: data.name, sprite: data.sprite, hp, maxHp: hp, floor: f, poison: 0, guard: 0, turn: 0,
      seq: data.seq.map(([n, d, t]) => [n, Math.ceil(d * k), t]), taunt: boss ? data.taunt || this.pick(TAUNTS) : null,
      story: special ? special.story : null, items: special ? [...special.items] : [], sealed: false, smoke: false };
    this.buff = this.itemBlock = 0;
    this.smoke = this.smokeUsed = false;
    this.phase = 'prep';
    this.ready = { sup: false, atk: false };
    if (special) this.playCutscene(special.story + '_in');
    this.say(`${boss ? 'BOSS' : 'Monstro'}: ${data.name} (${hp} HP).`);
  }
  playCutscene(key) { this.cutscene = { id: ++this.uid, key }; this.storySeen = { sup: false, atk: false }; }

  // o chefe da história usa um item antes de atacar; devolve o bônus de ataque
  foeItem(ev) {
    const e = this.enemy;
    let id = null;
    if (e.hp < e.maxHp * .55 && e.items.includes('potion')) id = 'potion';
    else if (e.turn % 2 === 1) id = e.items.find(x => x !== 'potion');
    if (!id) return 0;
    e.items.splice(e.items.indexOf(id), 1);
    let n = 0, bonus = 0;
    if (id === 'potion') { n = Math.min(e.maxHp - e.hp, Math.ceil(e.maxHp * .12)); e.hp += n; }
    if (id === 'bomb') { n = e.story === 'king' ? 12 : 9; this.team.hp = Math.max(0, this.team.hp - n); }
    if (id === 'stone') e.guard += n = e.story === 'king' ? 20 : 14;
    if (id === 'rage') bonus = n = e.story === 'king' ? 12 : 8;
    if (id === 'smoke') e.smoke = true;
    this.say(`${e.name} usou o item ${ITEMS[id].name}!`);
    ev('foeitem', { item: id, n });
    return bonus;
  }

  // parcelas que formam o valor de uma carta (antes de combos e crítico)
  parts(card, fx) {
    const k = card.kind, out = [['carta', card.value]];
    const add = (label, v) => { if (v) out.push([label, v]); };
    if (k === 'berserk') add('vida perdida', Math.floor((1 - this.team.hp / this.team.maxHp) * 12));
    if (k === 'shield' || k === 'thorns') {
      add('defesa', this.p.sup.stats.def); add('Paladino', this.p.sup.cls === 'paladin' ? 1 : 0); add('Barreira', fx === 'Barreira' ? 2 : 0);
    } else if (k === 'heal') {
      add('inteligência', this.p.sup.stats.int); add('Curandeiro', this.p.sup.cls === 'healer' ? 2 : 0);
    } else if (k !== 'fury') {
      const magic = k === 'spark' || k === 'drain';
      add('força', this.p.atk.stats.str); add('Chama', fx === 'Chama' ? 2 : 0); add('fúria', this.buff);
      add(magic ? 'Mago' : 'Guerreiro', this.p.atk.cls === (magic ? 'mage' : 'warrior') ? 1 : 0);
    }
    return out;
  }
  total(card, fx) { return this.parts(card, fx).reduce((n, [, v]) => n + v, 0); }
  preview(card) {
    let fx = null;
    for (const side of ROLES) for (const s of this.arena[side]) if (s.card === card.id) fx = s.fx;
    const n = this.total(card, fx), k = card.kind, crit = Math.min(50, this.p.atk.stats.luk * 10);
    const critText = crit ? ` • ${crit}% de crítico: ${n * 2}` : '';
    const text = k === 'shield' ? `Bloqueio total: ${n}`
      : k === 'thorns' ? `Bloqueio ${n} e devolve ${n - (fx === 'Barreira' ? 2 : 0)} de dano`
      : k === 'heal' ? `Cura total: ${n + (fx === 'Regeneração' ? 2 : 0)} de vida`
      : k === 'fury' ? `Próximo golpe +${n}`
      : k === 'drain' ? `Dano ≈ ${n} e cura ${Math.ceil(n / 2)}${critText}`
      : k === 'execute' ? `Dano ≈ ${n} (${n + 6} se o inimigo estiver na metade)${critText}`
      : `Dano ≈ ${n}${critText}`;
    return { text, parts: this.parts(card, fx).map(([l, v], i) => (i ? `+ ${l} ${v}` : `${l} ${v}`)).join(' ') };
  }

  playTurn(i) {
    const e = this.enemy, team = this.team;
    const events = [];
    const ev = (t, extra = {}) => events.push({ t, ...extra, enemyHp: e.hp, guard: e.guard, teamHp: team.hp });
    this.anim = { id: ++this.uid, events };
    const order = k => (k === 'fury' ? 0 : ['shield', 'thorns', 'heal'].includes(k) ? 1 : 2);
    const plays = [];
    for (const side of ROLES) {
      const slot = this.arena[side][i];
      if (!slot.card) continue;
      const card = this.p[slot.by].cards.find(c => c.id === slot.card);
      plays.push({ card, by: slot.by, fx: slot.fx });
    }
    plays.sort((a, b) => order(a.card.kind) - order(b.card.kind));
    const kinds = plays.map(p => p.card.kind);
    const combos = COMBOS.filter(c => kinds.includes(c.a) && kinds.includes(c.b));
    const has = name => combos.some(c => c.name === name);
    combos.forEach(c => { this.say(`★ COMBO ${c.name}!`); ev('combo', { name: c.name }); });

    let block = this.itemBlock, thorns = 0;
    this.itemBlock = 0;
    const foeSmoke = e.smoke;
    e.smoke = false;
    // dano direto na vida; a guarda absorve primeiro, salvo magia/veneno/espinhos
    const hurt = (dmg, mode) => {
      if (mode === 'break') e.guard = 0;
      let through = dmg;
      if (!mode && e.guard) { const a = Math.min(e.guard, through); e.guard -= a; through -= a; }
      e.hp = Math.max(0, e.hp - through);
      return through;
    };
    this.say(`— Turno ${i + 1} —`);
    for (const { card, by, fx } of plays) {
      const k = card.kind, label = `${CARDS[k].name} ${card.value}`;
      if (k === 'fury') { this.buff += card.value; this.say(`${label}: próximo golpe +${card.value}.`); ev('card', { kind: k, n: card.value }); }
      else if (k === 'heal') {
        const got = this.heal(this.total(card, fx) + (has('Pacto vital') ? 5 : 0));
        this.say(`${label}: +${got} de vida.`); ev('card', { kind: k, n: got });
      } else if (k === 'shield' || k === 'thorns') {
        const b = this.total(card, fx) + (k === 'shield' && has('Escudo arcano') ? 4 : 0);
        block += b;
        if (k === 'thorns') thorns += this.total(card, null) * (has('Muralha furiosa') ? 2 : 1);
        this.say(`${label}: bloqueio ${b}.`); ev('card', { kind: k, n: b });
      } else if (e.hp > 0) {
        let dmg = this.total(card, fx);
        if (k === 'execute' && e.hp <= e.maxHp / 2) dmg += 6;
        if (k === 'attack' && has('Golpe abençoado')) dmg += 4;
        if (k === 'heavy' && has('Contra-ataque')) dmg += Math.ceil(block / 2);
        this.buff = 0;
        const crit = this.rand() < Math.min(.5, this.p.atk.stats.luk * .1);
        if (crit) dmg *= 2;
        if (foeSmoke) dmg = Math.ceil(dmg / 2);
        const done = hurt(dmg, k === 'heavy' ? 'break' : k === 'spark' ? 'ignore' : null);
        this.say(`${label}: ${done} de dano${crit ? ' (CRÍTICO!)' : ''}.`);
        ev('card', { kind: k, n: done, crit });
        if (k === 'drain') { const got = this.heal(Math.ceil(done / 2)); this.say(`Dreno: +${got} de vida.`); ev('heal', { n: got }); }
      }
      if (fx === 'Veneno') { e.poison += 1; this.say('Veneno aplicado.'); }
      if (fx === 'Regeneração') { const got = this.heal(2); this.say(`Regeneração: +${got}.`); ev('heal', { n: got }); }
    }
    e.guard = 0; // a guarda do inimigo dura um turno
    if (e.hp <= 0) return this.win(ev);

    let [move, power, type] = e.seq[e.turn % e.seq.length];
    const bonus = e.items.length ? this.foeItem(ev) : 0;
    if (!this.team.hp) return this.die(ev);
    if (type !== 'guard' && power > 0) power += bonus;
    e.turn++;
    if (type === 'guard') {
      e.guard += power;
      this.say(`${e.name} usou ${move}: guarda ${power}.`); ev('enemy', { kind: type, n: power, name: move });
    } else {
      let got = type === 'pierce' ? power : Math.max(0, power - block);
      if (this.smoke) { got = Math.floor(got / 2); this.smoke = false; this.say('A fumaça atrapalhou o golpe.'); }
      team.hp = Math.max(0, team.hp - got);
      this.say(`${e.name} usou ${move}${type === 'pierce' ? ' (fura o escudo)' : ''}. Vocês receberam ${got}.`);
      ev('enemy', { kind: type, n: got, name: move });
      if (type === 'lock') {
        this.pendingLock = { side: this.pick(ROLES), index: Math.floor(this.rand() * 2) };
        this.say(`🔒 O ${this.pendingLock.index + 1}º slot do ${ROLE_NAME[this.pendingLock.side]} ficará travado na próxima rodada.`);
      }
      if (!team.hp) return this.die(ev);
      if (thorns && power > 0) { const d = hurt(thorns, 'ignore'); this.say(`Espinhos: ${d} de dano.`); ev('thorns', { n: d }); }
    }
    if (e.poison) { const d = hurt(e.poison, 'ignore'); this.say(`Veneno: ${d} de dano.`); ev('poison', { n: d }); }
    if (e.hp <= 0) this.win(ev);
  }

  endRound() {
    for (const side of ROLES) for (const s of this.arena[side]) {
      if (s.by && s.by !== side) { s.card = null; s.by = null; }
    }
    this.requests = { sup: null, atk: null };
    this.locked = this.pendingLock;
    this.pendingLock = null;
    if (this.locked) { const s = this.arena[this.locked.side][this.locked.index]; s.card = null; s.by = null; }
    this.ready = { sup: false, atk: false };
  }

  // encerra a luta sem prêmios (fuga)
  flee() {
    this.enemy = this.pendingLock = null;
    this.endRound();
    this.scene = null;
    this.finishFloor();
  }

  win(ev) {
    const e = this.enemy, xp = e.boss ? 50 : 20, gold = e.boss ? 25 : 10;
    ev('win');
    this.team.xp += xp; this.team.gold += gold;
    this.say(`Vitória! +${xp} XP e +${gold} de ouro.`);
    this.enemy = null;
    this.pendingLock = null;
    this.endRound();
    this.scene = null;
    if (e.story === 'king') { this.phase = 'victory'; this.playCutscene('end'); return; }
    if (e.story === 'soul') this.playCutscene('soul_out');
    if (!e.boss && this.rand() < DROP_CHANCE) ROLES.forEach(s => this.giveCard(s, this.tier()));
    if (!e.boss && this.rand() < .25) this.itemBoth();
    if (e.boss) {
      this.say(`O Boss caiu! +${this.heal(Math.ceil(this.team.maxHp * .4))} de vida.`);
      ROLES.forEach(s => this.giveCard(s, this.tier() + 1));
      this.itemBoth();
      if (this.rand() < .3) this.giveFxBoth('Boss');
    }
    while (this.team.xp >= this.team.level * 60) {
      this.team.xp -= this.team.level * 60;
      this.team.level++;
      this.team.maxHp += 5;
      this.heal(5);
      ROLES.forEach(s => this.p[s].pending++);
      this.say(`Nível ${this.team.level}! Cada um escolhe um atributo.`);
    }
    this.finishFloor();
  }

  die(ev) {
    if (ev) ev('lose');
    this.team.hp = 0;
    this.phase = 'dead';
    this.enemy = null;
    this.pendingLock = null;
    this.endRound();
    this.say(`☠️ O corpo caiu no andar ${this.team.floor}.`);
  }

  // O que cada jogador recebe. Monstro comum: só o próximo golpe é enviado.
  view(role) {
    const e = this.enemy;
    let enemy = null;
    if (e) {
      const { seq, ...pub } = e;
      enemy = { ...pub, next: this.phase === 'resolving' ? null : seq[e.turn % seq.length], book: e.boss && !e.story ? seq : null };
    }
    return {
      you: role, mode: this.mode, scene: this.scene, cutscene: this.cutscene, shopBasic: this.shopBasic, names: this.names, record: this.record, phase: this.phase, team: this.team, journey: this.journey,
      players: this.p, arena: this.arena, requests: this.requests, locked: this.locked, ready: this.ready, enemy,
      auto: this.auto, timeLeft: this.deadline ? Math.max(0, this.deadline - Date.now()) : null,
      buff: this.buff, itemBlock: this.itemBlock, smoke: this.smoke, smokeUsed: this.smokeUsed, step: this.step,
      sell: Object.fromEntries(ROLES.flatMap(r => this.p[r].cards.map(c => [c.id, this.sellPrice(c)]))),
      preview: Object.fromEntries(ROLES.flatMap(r => this.p[r].cards.map(c => [c.id, this.preview(c)]))), path: this.path, log: this.log.slice(0, 40), anim: this.anim,
      shop: this.shop, storySeen: this.storySeen, pings: this.pings,
    };
  }
}

const ACTIONS = {
  class(role, { cls }) {
    if (this.phase !== 'setup') return 'A classe já foi escolhida.';
    const c = Object.prototype.hasOwnProperty.call(CLASSES, cls) && CLASSES[cls];
    if (!c || c.role !== role) return 'Classe inválida.';
    this.p[role].cls = cls;
    if (!ROLES.every(r => this.p[r].cls)) return;
    for (const r of ROLES) this.p[r].cards = CLASSES[this.p[r].cls].start.map(k => this.card(k));
    this.phase = 'explore';
  },
  seen(role) { this.storySeen[role] = true; },
  auto() { this.auto = !this.auto; this.say(this.auto ? 'Subida automática ligada.' : 'Subida pausada.'); },
  advance() {
    if (this.phase !== 'explore') return 'Não dá para avançar agora.';
    if (ROLES.some(r => !this.storySeen[r])) return 'O parceiro ainda está vendo a história.';
    if (ROLES.some(r => this.p[r].pending)) return 'Escolham os atributos do novo nível primeiro.';
    if (Date.now() - this.lastAdvance < this.cooldown) return 'Calma, um andar de cada vez.';
    this.lastAdvance = Date.now();
    this.anim = this.scene = null;
    this.advance();
  },
  place(role, { side, index, card }) {
    const err = this.canArrange(role); if (err) return err;
    if (!ROLES.includes(side) || ![0, 1].includes(index)) return 'Slot inválido.';
    if (this.isAt(this.locked, side, index)) return 'Slot travado pelo inimigo nesta rodada.';
    const slot = this.arena[side][index];
    if (card === null) {
      if (side !== role && slot.by !== role) return 'Essa carta não é sua.';
      slot.card = null; slot.by = null; return;
    }
    if (!this.p[role].cards.some(c => c.id === card)) return 'Essa carta não é sua.';
    // slot do parceiro: precisa da autorização dele
    if (side !== role && slot.by !== role) {
      if (this.phase !== 'prep') return 'Pedir slot só durante o combate.';
      if (this.ready[side]) return 'Seu parceiro já está pronto.';
      this.requests[role] = { card, side, index };
      this.say(`${ROLE_NAME[role]} pediu um slot do parceiro.`);
      return;
    }
    this.setCard(role, side, index, card);
  },
  answer(role, { ok }) {
    const from = other(role), req = this.requests[from];
    if (!req) return 'Não há pedido.';
    if (this.phase !== 'prep') return 'O pedido expirou.';
    this.requests[from] = null;
    if (ok !== true || this.isAt(this.locked, req.side, req.index)) { this.say(`${ROLE_NAME[role]} recusou o pedido.`); return; }
    this.setCard(from, req.side, req.index, req.card);
    this.say(`${ROLE_NAME[role]} liberou o slot ${req.index + 1}.`);
  },
  fx(role, { index, fx }) {
    const err = this.canArrange(role); if (err) return err;
    if (![0, 1].includes(index)) return 'Slot inválido.';
    if (fx !== null && !this.p[role].fx.includes(fx)) return 'Você não tem esse efeito.';
    if (fx !== null) this.arena[role].forEach(s => { if (s.fx === fx) s.fx = null; });
    this.arena[role][index].fx = fx;
  },
  item(role, { index, item }) {
    const bag = this.team.bag;
    const id = Number.isInteger(index) ? bag[index] : undefined;
    if (!id || (item && item !== id)) return 'Esse item não está mais aí.';
    const it = ITEMS[id], e = this.enemy;
    // vale fora de combate, na preparação e no intervalo entre os turnos
    if (!['explore', 'prep', 'confirm'].includes(this.phase)) return 'Agora não dá para usar itens.';
    if (this.phase !== 'explore' && this.ready[role]) return this.phase === 'prep' ? 'Cancele o "Pronto" para usar.' : 'Você já confirmou.';
    if (it.use === 'fight' && this.phase === 'explore') return 'Esse item é só para combate.';
    if (id.endsWith('potion') && this.team.hp >= this.team.maxHp) return 'A vida já está cheia.';
    if (id === 'key' && !this.locked) return 'Não há slot travado.';
    if (id === 'smoke' && (this.smoke || this.smokeUsed)) return 'Só uma fumaça por turno.';
    if (id === 'escape' && e.boss) return 'Não dá para fugir de um Boss.';
    if (id === 'seal' && !e.boss) return 'O selo só funciona contra Boss.';
    if (id === 'seal' && e.sealed) return 'O selo já foi usado nesta luta.';
    bag.splice(index, 1);
    this.say(`${ROLE_NAME[role]} usou ${it.name}.`);
    const events = [];
    const ev = (t, extra = {}) => events.push({ t, ...extra, enemyHp: e ? e.hp : 0, guard: e ? e.guard : 0, teamHp: this.team.hp });
    let n = 0;
    if (id === 'potion') n = this.heal(12);
    if (id === 'bigpotion') n = this.heal(25);
    if (id === 'bomb') { n = Math.min(10, e.hp); e.hp -= n; }
    if (id === 'stone') this.itemBlock += n = 8;
    if (id === 'rage') this.buff += n = 6;
    if (id === 'smoke') this.smoke = this.smokeUsed = true;
    if (id === 'key') this.locked = null;
    if (id === 'seal') { n = Math.floor(e.hp / 2); e.hp -= n; e.sealed = true; }
    this.scene = null;
    this.anim = { id: ++this.uid, events };
    ev('item', { item: id, n });
    if (id === 'escape') this.flee();
    else if (e && e.hp <= 0) this.win(ev);
  },
  ping(role, { key }) {
    if (!Object.prototype.hasOwnProperty.call(PINGS, key)) return 'Aviso inválido.';
    if (this.pings[role] && Date.now() - this.pings[role].at < 1500) return 'Espere um instante.';
    this.pings[role] = { key, at: Date.now(), n: ++this.uid };
  },
  buy(role, { item }) {
    if (this.phase !== 'shop') return 'A loja está fechada.';
    if (this.ready[role]) return 'Você já saiu da loja.';
    const it = [...this.shop[role], ...this.shop.team].find(x => x.id === item);
    if (!it || it.sold) return 'Item indisponível.';
    if (this.team.gold < it.price) return 'Ouro insuficiente.';
    if (it.type === 'item' && this.team.bag.length >= BAG_SIZE) return 'A Bag está cheia.';
    this.team.gold -= it.price;
    it.sold = true;
    const me = this.p[role];
    if (it.type === 'card') me.cards.push({ id: 'c' + (++this.uid), kind: it.kind, value: it.value });
    if (it.type === 'item') this.team.bag.push(it.item);
    if (it.type === 'effect') me.fx.push(it.fx);
    if (it.type === 'vigor') { this.team.maxHp += 5; this.heal(5); }
    this.say(`${ROLE_NAME[role]} fez uma compra.`);
  },
  sell(role, { card }) {
    if (this.phase !== 'shop') return 'Só dá para vender na loja.';
    if (this.ready[role]) return 'Você já saiu da loja.';
    const me = this.p[role], i = me.cards.findIndex(c => c.id === card);
    if (i < 0) return 'Essa carta não é sua.';
    if (me.cards.length <= 2) return 'Fique com pelo menos 2 cartas.';
    const [c] = me.cards.splice(i, 1);
    for (const s of ROLES) for (const x of this.arena[s]) if (x.card === c.id) { x.card = null; x.by = null; }
    this.team.gold += this.sellPrice(c);
    this.say(`${ROLE_NAME[role]} vendeu ${CARDS[c.kind].name} ${c.value}.`);
  },
  ready(role) {
    if (this.phase === 'shop') {
      this.ready[role] = !this.ready[role];
      if (this.ready.sup && this.ready.atk) { this.shop = null; this.ready = { sup: false, atk: false }; this.phase = 'explore'; }
      return;
    }
    if (this.phase !== 'prep' && this.phase !== 'confirm') return 'Nada para confirmar.';
    if (this.requests[other(role)]) return 'Responda o pedido do parceiro primeiro.';
    this.requests[role] = null;
    this.ready[role] = this.phase === 'confirm' ? true : !this.ready[role];
    if (this.ready.sup && this.ready.atk) this.resolveTurn();
  },
  levelup(role, { stat }) {
    const me = this.p[role];
    if (!me.pending) return 'Sem pontos.';
    if (!Object.prototype.hasOwnProperty.call(me.stats, stat)) return 'Atributo inválido.';
    me.stats[stat]++; me.pending--;
  },
  leave(role) {
    this.say(`${this.names[role]} saiu da aventura.`);
    this.names[role] = null;
    this.storySeen[role] = this.mode !== 'story';
    this.requests = { sup: null, atk: null };
    this.ready = { sup: false, atk: false };
    delete this.pings[role];
  },
  restart() {
    if (!['dead', 'victory'].includes(this.phase)) return 'A jornada ainda está em andamento.';
    this.reset();
    this.storySeen = { sup: true, atk: true };
  },
};

const RULES = { CARDS, CLASSES, FX, COMBOS, PINGS, BOSS_EVERY, SHOP_EVERY, MINI_SHOP_EVERY, ITEMS, BAG_SIZE, SOUL_FLOOR, KING_FLOOR };

module.exports = { Game, ROLES, CARDS, CLASSES, RULES };
