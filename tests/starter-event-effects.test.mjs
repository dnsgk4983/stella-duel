import test from 'node:test';
import assert from 'node:assert/strict';
import { cards } from '../src/game/data/starter-cards-v07.mjs';
import { newDuel, legal, apply, attackPreview } from '../src/game/core/starter-duel-core.mjs';
import { eventEffects } from '../src/game/effects/starter-event-effects.mjs';

function setup(id) {
    const state = newDuel({ catalog: cards, oshis: ['STL-001', 'STL-002'], seed: 3 });
    state.phase = 1;
    const source = add(id);
    state.players[0].hand.push(source);
    return { state, source };
}

let uid = 1010;
function add(id, owner = 0) {
    return { id, owner, uid: uid++, placedTurn: 1, attacks: 0 };
}

function activate(state, source, predicate = () => true) {
    const move = legal(state, 0, eventEffects).find((option) => option.key === 'event' && option.u === source.uid && predicate(option));
    assert.ok(move, source.id + ' expected legal move');
    return apply(state, 0, move, eventEffects);
}

test('STL-061 only reveals selected Oshi/Stella and mills other inspected cards', () => {
    const { state, source } = setup('STL-061');
    const cards = [add('STL-003'), add('STL-016'), add('STL-038')];
    state.players[0].deck.unshift(...cards);
    const pending = activate(state, source);
    assert.deepEqual(legal(pending, 1, eventEffects), []);
    assert.equal(pending.players[0].deck[0].uid, cards[0].uid);
    const next = choose(pending, (move) => move.targetUid === cards[0].uid);
    assert.ok(next.players[0].hand.some((card) => card.uid === cards[0].uid));
    assert.deepEqual(next.players[0].waiting.slice(-2).map((card) => card.uid), cards.slice(1).map((card) => card.uid));
    assert.ok(next.log.some((line) => line.includes('공개: 아이리 칸나')));
});

test('STL-064 adds current-turn attack and piercing; goes to waiting', () => {
    const { state, source } = setup('STL-064');
    state.players[0].stage[2] = add('STL-031');
    state.players[1].stage[2] = add('STL-039', 1);
    const next = activate(state, source);
    assert.equal(attackPreview(next, 0, next.players[0].stage[2], next.players[1].stage[2]).damage, 2);
    assert.equal(next.players[0].stage[2].buffExpiresTurn, 1);
    assert.ok(next.players[0].waiting.some((card) => card.uid === source.uid));
});

test('STL-065 moves exactly two different Event costs to lobby and burns 3', () => {
    const { state, source } = setup('STL-065');
    state.players[0].waiting.push(add('STL-067'), add('STL-068'), add('STL-031'));
    const next = activate(state, source);
    assert.equal(next.players[1].hp, state.players[1].hp - 3);
    assert.deepEqual(next.players[0].lobby.map((card) => card.id), ['STL-067', 'STL-068']);
    assert.ok(next.players[0].waiting.some((card) => card.id === 'STL-031'));
});

test('STL-068 collects every Oshi and honors exact remainder order at deck bottom', () => {
    const { state, source } = setup('STL-068');
    const cards = [add('STL-003'), add('STL-016'), add('STL-038'), add('STL-004'), add('STL-043')];
    state.players[0].deck.unshift(...cards);
    const ordered = [cards[4], cards[2], cards[1]].map((card) => card.uid);
    const pending = activate(state, source);
    const next = choose(pending, (move) => JSON.stringify(move.orderedUids) === JSON.stringify(ordered));
    assert.deepEqual(next.players[0].deck.slice(-3).map((card) => card.uid), ordered);
    assert.deepEqual(next.players[0].hand.slice(-2).map((card) => card.uid), [cards[0].uid, cards[3].uid]);
});

test('STL-070 Petto crosses to opposing support and STL-069 returns it to owner', () => {
    const { state, source } = setup('STL-070');
    const pet = add('STL-025');
    const cost = add('STL-031');
    state.players[0].waiting.push(pet);
    state.players[0].hand.push(cost);
    const next = activate(state, source, (move) => move.column === 2 && move.paymentUids[0] === cost.uid);
    assert.equal(next.players[1].support[2].owner, 0);
    const bounce = add('STL-069');
    next.players[0].hand.push(bounce);
    const back = activate(next, bounce);
    assert.equal(back.players[1].support[2], null);
    assert.ok(back.players[0].hand.some((card) => card.uid === pet.uid));
});

test('STL-071 counts all copies together this turn', () => {
    const { state, source } = setup('STL-071');
    state.players[0].hand.push(add('STL-071'));
    state.players[0].waiting.push(add('STL-069'));
    const next = activate(state, source);
    assert.equal(next.players[0].deck.length, state.players[0].deck.length - 2);
    const moves = legal(next, 0, eventEffects);
    const nextCopy = next.players[0].hand.find((card) => card.id === 'STL-071');
    assert.ok(!moves.some((move) => move.key === 'event' && move.u === nextCopy.uid));
});

function choose(state, predicate) {
    const move = legal(state, 0, eventEffects).find((option) => option.key === 'choose' && predicate(option));
    assert.ok(move);
    return apply(state, 0, move, eventEffects);
}

test('unwired conditional Events never appear as freely playable', () => {
    for (let n = 76; n <= 80; n++) {
        const { state, source } = setup(`STL-0${n}`);
        assert.ok(!legal(state, 0, eventEffects).some((move) => move.key === 'event' && move.u === source.uid));
    }
});
test('STL-063 prevents only enemy effect destruction for this turn', () => {
    const { state, source } = setup('STL-063');
    const defender = add('STL-031');
    state.players[0].stage[0] = defender;
    state.players[0].support[0] = add('STL-016');
    const protectedState = activate(state, source);
    assert.equal(protectedState.players[0].stage[0].effectProtected, true);
    protectedState.active = 1;
    const strike = add('STL-062', 1);
    protectedState.players[1].hand.push(strike);
    const move = legal(protectedState, 1, eventEffects).find((option) => option.key === 'event' && option.u === strike.uid);
    const next = apply(protectedState, 1, move, eventEffects);
    assert.equal(next.players[0].stage[0].uid, defender.uid);
});

test('STL-066 mirrors only HP paid, not damage', () => {
    const { state, source } = setup('STL-066');
    const next = activate(state, source);
    const combined = { ...eventEffects, 'STL-001': { skill: {
        resolve: (ctx) => {
            ctx.payHP(ctx.actor, 2);
            ctx.damage(ctx.actor, 1);
        },
    } } };
    const move = legal(next, 0, combined).find((option) => option.key === 'skill');
    const final = apply(next, 0, move, combined);
    assert.equal(final.players[0].hp, 27);
    assert.equal(final.players[1].hp, 28);
});

test('STL-078 responds to opposing normal skill, pays another hand card and stops its effect', () => {
    const { state } = setup('STL-062');
    const reactor = add('STL-078', 1);
    const payment = add('STL-032', 1);
    state.players[1].hand.push(reactor, payment);
    const combined = { ...eventEffects, 'STL-001': { skill: { resolve: (ctx) => ctx.damage(ctx.enemy, 5) } } };
    const skill = legal(state, 0, combined).find((option) => option.key === 'skill');
    const pending = apply(state, 0, skill, combined);
    assert.equal(pending.pending.kind, 'skill');
    assert.equal(pending.players[1].hp, 30);
    const reaction = legal(pending, 1, combined).find((option) => option.key === 'react' && option.paymentUids[0] === payment.uid);
    assert.ok(reaction);
    const final = apply(pending, 1, reaction, combined);
    assert.equal(final.players[1].hp, 30);
    assert.ok(final.players[0].normalUsed);
    assert.ok(final.players[1].lobby.some((card) => card.uid === payment.uid));
    assert.ok(final.players[1].waiting.some((card) => card.uid === reactor.uid));
});