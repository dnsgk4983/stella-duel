import test from 'node:test';
import assert from 'node:assert/strict';
import { cards } from '../src/game/data/starter-cards-v07.mjs';
import { newDuel, cardStats, legal, apply } from '../src/game/core/starter-duel-core.mjs';
import { fandomEffects, fandomDamage, fandomTributeWeight, markFandomEntrance } from '../src/game/effects/starter-fandom-effects.mjs';

const state = () => newDuel({ catalog: cards, oshis: ['STL-006', 'STL-001'], seed: 12 });
const card = (id, uid, owner = 0) => ({ id, uid, owner, attacks: 0 });
test('workbook auras apply in their own column only; opposing Arnyang nullifies them', () => {
    const s = state();
    const stella = card('STL-031', 101);
    s.players[0].stage[1] = stella;
    s.players[0].support[1] = card('STL-021', 102);
    s.players[0].support[0] = card('STL-021', 103);
    assert.equal(cardStats(s, 0, stella, fandomEffects).atk, cards[stella.id].atk + 1);
    s.players[1].support[1] = card('STL-016', 104, 1);
    assert.equal(cardStats(s, 0, stella, fandomEffects).atk, cards[stella.id].atk);
});

test('PiEnna legal effect only with Lize and pays its cost while healing 3', () => {
    const s = state();
    s.phase = 1;
    s.players[0].hp = 20;
    s.players[0].support[3] = card('STL-021', 101);
    const move = legal(s, 0, fandomEffects).find((m) => m.key === 'active' && m.u === 101);
    assert.ok(move);
    const result = apply(s, 0, move, fandomEffects);
    assert.equal(result.players[0].hp, 23);
    assert.equal(result.players[0].support[3], null);
    assert.equal(result.players[0].waiting.at(-1).uid, 101);
    assert.equal(s.players[0].hp, 20);
});

test('entrance snapshot, damage floor, and sacrifice weight are independently testable', () => {
    const s = state();
    const stella = card('STL-031', 101);
    s.players[0].stage[1] = stella;
    s.players[1].support[1] = card('STL-023', 102, 1);
    const printed = cards[stella.id].atk;
    assert.equal(cardStats(s, 0, stella, fandomEffects).atk, printed);
    markFandomEntrance(s, stella, 1);
    assert.equal(cardStats(s, 0, stella, fandomEffects).atk, Math.max(0, printed - 2));
    s.players[0].support[0] = card('STL-029', 103);
    assert.equal(fandomDamage(s, 0, 1, false), 1);
    assert.equal(fandomDamage(s, 0, 3, false), 2);
    s.players[0].support[4] = card('STL-028', 104);
    assert.equal(fandomTributeWeight(s, 0, 4), 1);
    s.players[0].oshi = card('STL-013', 105);
    assert.equal(fandomTributeWeight(s, 0, 4), 2);
});


test('Haedoongi can move once in Call, not twice or in Encore', () => {
    const s = state();
    s.players[0].oshi = card('STL-004', 99);
    s.players[0].support[0] = card('STL-019', 101);
    s.phase = 3;
    assert.ok(!legal(s, 0, fandomEffects).some((m) => m.key === 'active' && m.u === 101));
    s.phase = 1;
    const move = legal(s, 0, fandomEffects).find((m) => m.key === 'active' && m.u === 101 && m.column === 2);
    assert.ok(move);
    const after = apply(s, 0, move, fandomEffects);
    assert.equal(after.players[0].support[0], null);
    assert.equal(after.players[0].support[2].uid, 101);
    assert.ok(!legal(after, 0, fandomEffects).some((m) => m.key === 'active' && m.u === 101));
});

test('placing multiple fandom cards uses distinct targets and slots, including vacated source slot', () => {
    const s = state();
    s.phase = 1;
    s.players[0].oshi = card('STL-012', 99);
    s.players[0].support[2] = card('STL-027', 101);
    s.players[0].hand.push(card('STL-021', 102));
    s.players[0].waiting.push(card('STL-023', 103), card('STL-025', 104), card('STL-027', 105));
    const move = legal(s, 0, fandomEffects).find((m) => m.key === 'active' && m.u === 101 &&
        m.placements.length === 3 && m.placements.some((p) => p.column === 2));
    assert.ok(move);
    assert.deepEqual(move.placements.map((p) => p.target).sort(), [102, 103, 104]);
    const after = apply(s, 0, move, fandomEffects);
    assert.equal(after.players[0].lobby.at(-1).uid, 101);
    assert.equal(after.players[0].support.filter(Boolean).length, 3);
});