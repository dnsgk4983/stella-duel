import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ai, apply, attackPower, cards, currentActor, defaults, kinds, legal, newDuel, phases, validate } from '../src/game/core/oshi-rules.mjs';

const random = (seed) => () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
};
const fresh = (oshi = 'yuni', phase = 1) => {
    const s = newDuel({ first: 0, oshis: [oshi, 'shibuki'], rng: random(934) });
    s.phase = phase;
    s.turn = 3;
    for (const p of s.players) {
        p.hand = [];
        p.field = [];
        p.support = [];
        p.grave = [];
    }
    return s;
};
function put(s, side, zone, id, extra) {
    const c = { id, uid: ++s.seq, ...extra };
    s.players[side][zone].push(c);
    return c.uid;
}
function has(s, side, key, pred = () => true) {
    return legal(s, side).some((m) => m.key === key && pred(m));
}
function act(s, side, key, pred = () => true) {
    const m = legal(s, side).find((m) => m.key === key && pred(m));
    assert.ok(m, 'Missing move ' + key + ' for player ' + side);
    return apply(s, side, m);
}

test('40–60 inclusive, a maximum of 3 copies of each card, 1–3 Oshis total', () => {
    assert.deepEqual(Object.keys(kinds), ['oshi', 'stella', 'fandom', 'event']);
    assert.equal(validate(defaults), 42);
    const forty = { ...defaults, hina: 1 };
    assert.equal(validate(forty), 40);
    assert.throws(() => validate({ ...forty, hina: 0 }), /40~60/);
    const max = Object.fromEntries(Object.keys(cards).map((id) => [id, cards[id].type === 'oshi' ? 1 : 3]));
    assert.equal(validate(max), 60);
    assert.doesNotThrow(() => newDuel({ decks: [max, max] }));
    assert.throws(() => validate({ ...defaults, hina: 4 }), /0~3/);
    assert.throws(() => validate({ ...defaults, mary: 2 }), /최대 3/);
    assert.throws(() => validate({ ...defaults, yuni: 0, mary: 0, shibuki: 0, rookie: 1 }), /오시 카드/);
    assert.throws(() => validate({ ...defaults, __test_unknown: 1 }), /0~3/);
    assert.throws(() => newDuel({ decks: [{ ...defaults, yuni: 0 }, defaults] }), /들어 있는 오시/);
});

test('each player selects one Oshi from deck, receives 5 cards and follows all five phases', () => {
    let s = newDuel({ first: 1, rng: random(13) });
    assert.equal(s.active, 1);
    for (const [index, p] of s.players.entries()) {
        assert.equal(p.hand.length, 5);
        assert.equal(p.deck.length, 36);
        assert.equal(p.oshi.id, ['yuni', 'mary'][index]);
        assert.equal(p.hp, cards[p.oshi.id].hp);
        assert.ok(![...p.hand, ...p.deck].some((c) => c.id === p.oshi.id));
    }
    assert.deepEqual(phases, ['드로우', '콜', '액션', '앵콜', '엔드']);
    assert.deepEqual(legal(s, 0), []);
    for (let phase = 0; phase < 5; phase += 1) {
        assert.equal(s.phase, phase);
        assert.equal(has(s, 1, 'attack'), false);
        s = act(s, 1, 'next');
    }
    assert.equal(s.players[1].hand.length, 5);
    assert.equal(s.active, 0);
    assert.equal(s.turn, 2);
    s = act(s, 0, 'next');
    assert.equal(s.players[0].hand.length, 6);
    assert.equal(s.phase, 1);
});

test('ordinary Stella and Fandom each have separate once-per-phase placements and a three-slot cap', () => {
    let s = fresh();
    const hina = put(s, 0, 'hand', 'hina');
    const mashiro = put(s, 0, 'hand', 'mashiro');
    const banner = put(s, 0, 'hand', 'banner');
    const chorus = put(s, 0, 'hand', 'chorus');
    s = act(s, 0, 'summon', (m) => m.u === hina);
    s = act(s, 0, 'support', (m) => m.u === banner);
    assert.equal(attackPower(s.players[0], s.players[0].field[0]), 4);
    assert.equal(has(s, 0, 'summon'), false);
    assert.equal(has(s, 0, 'support'), false);
    s = act(s, 0, 'next');
    assert.equal(has(s, 0, 'summon'), false);
    s = act(s, 0, 'next');
    s = act(s, 0, 'summon', (m) => m.u === mashiro);
    s = act(s, 0, 'support', (m) => m.u === chorus);
    s.players[0].hp -= 4;
    s = act(s, 0, 'supportSkill', (m) => m.u === chorus);
    assert.equal(s.players[0].hp, s.players[0].cap - 2);
    assert.equal(has(s, 0, 'supportSkill'), false);
    s.players[0].used = [];
    put(s, 0, 'field', 'nana');
    put(s, 0, 'support', 'banner');
    put(s, 0, 'hand', 'hina');
    put(s, 0, 'hand', 'banner');
    assert.equal(has(s, 0, 'summon'), false);
    assert.equal(has(s, 0, 'support'), false);
    assert.equal(attackPower(s.players[0], s.players[0].field[0]), 4);
});

test('sacrifice, conditional special appearance, fusion with distinct materials and unrestricted revival', () => {
    let s = fresh();
    const tribute = put(s, 0, 'hand', 'lize');
    const first = put(s, 0, 'hand', 'rin');
    const second = put(s, 0, 'hand', 'rin');
    const fusion = put(s, 0, 'hand', 'duet');
    const recall = put(s, 0, 'hand', 'recall');
    assert.equal(has(s, 0, 'summon', (m) => m.u === tribute), false);
    s = act(s, 0, 'special', (m) => m.u === first);
    assert.equal(has(s, 0, 'special'), false);
    s = act(s, 0, 'summon', (m) => m.u === tribute && m.v === first);
    assert.ok(s.players[0].grave.some((c) => c.uid === first));
    assert.equal(has(s, 0, 'fusion'), false);
    const material = put(s, 0, 'field', 'lize');
    assert.equal(has(s, 0, 'fusion'), false);
    const different = put(s, 0, 'field', 'hina');
    s = act(s, 0, 'fusion', (m) => m.u === fusion && m.v === material && m.w === different);
    const unplayed_fusion = put(s, 0, 'grave', 'duet');
    s = act(s, 0, 'event', (m) => m.u === recall && m.v === unplayed_fusion);
    assert.ok(s.players[0].field.some((c) => c.uid === unplayed_fusion));
    const recall_duplicate = put(s, 0, 'hand', 'recall');
    assert.equal(has(s, 0, 'event', (m) => m.u === recall_duplicate), false);
    assert.ok(s.players[0].hand.some((c) => c.uid === second));
});

test('events can target a full stage; reaction only when an attack is declared', () => {
    let s = fresh();
    const striker = put(s, 0, 'field', 'hina');
    put(s, 0, 'field', 'hina');
    put(s, 0, 'field', 'hina');
    put(s, 0, 'support', 'banner');
    const lights = put(s, 0, 'hand', 'lights');
    const shield = put(s, 1, 'hand', 'shield');
    put(s, 1, 'hand', 'shield');
    assert.equal(has(s, 1, 'react'), false);
    s = act(s, 0, 'event', (m) => m.u === lights && m.v === striker);
    assert.equal(attackPower(s.players[0], s.players[0].field[0]), 6);
    s = act(s, 0, 'next');
    s = act(s, 0, 'attack', (m) => m.u === striker);
    assert.equal(s.pending.kind, 'attack');
    assert.equal(currentActor(s), 1);
    assert.deepEqual(legal(s, 0), []);
    const hp = s.players[1].hp;
    s = act(s, 1, 'react', (m) => m.u === shield);
    assert.equal(s.players[1].hp, hp);
    assert.equal(s.pending, null);
    assert.equal(has(s, 0, 'attack', (m) => m.u === striker), false);
    s = act(s, 0, 'attack');
    assert.equal(s.pending, null);
    assert.equal(s.players[1].hp, hp - 4);
});

test('Mary draws before the discard choice, including the drawn card; skill is consumed for the full turn', () => {
    let s = fresh('mary');
    const old = put(s, 0, 'hand', 'hina');
    const drawn = put(s, 0, 'deck', 'banner');
    s = act(s, 0, 'skill');
    assert.deepEqual(s.pending, { kind: 'discard', actor: 0 });
    assert.equal(currentActor(s), 0);
    assert.deepEqual(legal(s, 0).map((m) => m.u), [old, drawn]);
    const untouched = structuredClone(s);
    assert.throws(() => apply(s, 0, { key: 'next' }), /사용할 수 없는/);
    assert.deepEqual(s, untouched);
    s = act(s, 0, 'discard', (m) => m.u === drawn);
    assert.equal(s.pending, null);
    assert.ok(s.players[0].grave.some((c) => c.uid === drawn));
    s = act(act(s, 0, 'next'), 0, 'next');
    assert.equal(has(s, 0, 'skill'), false);
});

test('Oshi layers carry damage and use counts; upgrades do not reset ultimate', () => {
    let s = fresh();
    const yuni = s.players[0].oshi.uid;
    s.players[0].hp -= 8;
    s = act(s, 0, 'skill');
    s = act(s, 0, 'ult');
    const mary = put(s, 0, 'hand', 'mary');
    const shibuki = put(s, 0, 'hand', 'shibuki');
    s = act(s, 0, 'overlay', (m) => m.u === mary);
    assert.equal(s.players[0].hp, 21);
    assert.equal(s.players[0].layers[0].uid, yuni);
    s = act(s, 0, 'overlay', (m) => m.u === shibuki);
    assert.equal(s.players[0].hp, 23);
    put(s, 0, 'field', 'hina');
    assert.equal(has(s, 0, 'skill'), false);
    assert.equal(has(s, 0, 'ult'), false);
    s.phase = 4;
    s = act(s, 0, 'next');
    s.phase = 4;
    s = act(s, 1, 'next');
    s = act(s, 0, 'next');
    assert.equal(has(s, 0, 'skill'), true);
    assert.equal(has(s, 0, 'ult'), false);
});

test('ATK compares with buffs; battle ties discard both without Oshi damage; direct or event reaches HP 0', () => {
    let s = fresh('yuni', 2);
    const striker = put(s, 0, 'field', 'hina');
    const rival = put(s, 1, 'field', 'nana', { buff: 1 });
    assert.equal(has(s, 0, 'attack', (m) => m.v === undefined), false);
    const combat = legal(s, 0).find((m) => m.key === 'attack');
    assert.deepEqual(combat.preview, { attacking: 3, defending: 3, damage: 0 });
    s = apply(s, 0, combat);
    assert.equal(s.players[0].grave[0].uid, striker);
    assert.equal(s.players[1].grave[0].uid, rival);
    assert.equal(s.players[1].hp, 25);
    assert.match(s.log[0], /ATK 3 대 3/);
    put(s, 0, 'field', 'hina');
    const direct = legal(s, 0).find((m) => m.key === 'attack');
    assert.deepEqual(direct.preview, { attacking: 3, defending: null, damage: 3 });
    const attack_finish = structuredClone(s);
    attack_finish.players[1].hp = 3;
    const won = apply(attack_finish, 0, direct);
    assert.equal(won.winner, 0);
    assert.equal(won.players[1].hp, 0);
    s.phase = 3;
    s.players[1].hp = 2;
    put(s, 1, 'field', 'hina');
    put(s, 0, 'hand', 'flare');
    s = act(s, 0, 'event');
    assert.equal(s.winner, 0);
    assert.equal(s.players[1].hp, 0);
    assert.deepEqual(legal(s, 0), []);
});

test('reaction pass resolves the stored attack; a mandatory empty deck ends the duel', () => {
    let s = fresh('yuni', 2);
    put(s, 0, 'field', 'hina');
    put(s, 1, 'hand', 'shield');
    s = act(s, 0, 'attack');
    s = act(s, 1, 'pass');
    assert.equal(s.players[1].hp, 22);
    assert.equal(s.players[1].hand[0].id, 'shield');
    s.phase = 0;
    s.players[0].deck = [];
    s = act(s, 0, 'next');
    assert.equal(s.winner, 1);
});

test('240 seeded AI duels terminate without loops, keep every unique card, and cannot end on turn 1', () => {
    const deck_max = Object.fromEntries(Object.keys(cards).map((id) => [id, cards[id].type === 'oshi' ? 1 : 3]));
    const roster = ['yuni', 'mary', 'shibuki'];
    const wins = Object.fromEntries(roster.map((id) => [id, 0]));
    let longest = 0;
    for (let seed = 0; seed < 240; seed += 1) {
        const counts = seed % 2 ? defaults : deck_max;
        const size = validate(counts);
        const pair = [roster[seed % 3], roster[(seed + 1 + Math.floor(seed / 3) % 2) % 3]];
        let s = newDuel({ first: Math.floor(seed / 6) % 2, rng: random(seed + 1), decks: [counts, counts], oshis: pair });
        let steps = 0;
        while (s.winner === null && steps < 2500) {
            const move = ai(s);
            assert.ok(move, 'No legal AI move');
            s = apply(s, currentActor(s), move);
            for (const p of s.players) {
                const instances = [p.oshi, ...p.layers, ...p.hand, ...p.deck, ...p.field, ...p.grave, ...p.support];
                assert.equal(instances.length, size);
                assert.equal(new Set(instances.map((c) => c.uid)).size, size);
                assert.ok(p.field.length <= 3 && p.support.length <= 3);
                assert.ok(p.hp >= 0 && p.hp <= p.cap);
            }
            steps += 1;
        }
        assert.ok(s.winner === 0 || s.winner === 1, 'Non-terminating duel seed ' + seed);
        assert.ok(s.turn > 1, 'Turn 1 win seed ' + seed);
        longest = Math.max(longest, steps);
        wins[pair[s.winner]] += 1;
    }
    console.log('Simulations: 240, longest action count:', longest, ', wins by starting Oshi:', wins);
});

