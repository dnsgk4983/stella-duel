import {test} from 'node:test';
import assert from 'node:assert/strict';
import {apply, attackPreview, cardStats, currentActor, legal, newDuel, starterDeck, validateDeck} from '../src/game/core/starter-duel-core.mjs';

const catalog = Object.fromEntries([
    {id: 'O', name: 'Oshi', type: 'oshi', hp: 30, hpBonus: 5},
    ...Array.from({length: 14}, (_, i) => ({id: 'S' + i, name: 'Stella', type: 'stella', atk: i === 0 ? 6 : 3, def: 3})),
    {id: 'G', name: 'Guard', type: 'stella', atk: 0, def: 6},
    {id: 'F', name: 'Fandom', type: 'fandom', text: 'Column boost'},
    {id: 'E', name: 'Event', type: 'event', text: 'Never implicit'}
].map(card => [card.id, card]));

const start = (opts = {}) => newDuel({catalog, oshis: ['O', 'O'], seed: 123, ...opts});
const next = (state, effects) => apply(state, currentActor(state), {key: 'next'}, effects);
const go = (state, count, effects) => Array.from({length: count}).reduce(s => next(s, effects), state);
const add = (state, side, zone, id, column) => {
    const card = {id, owner: side, uid: (state.fixtureUid = (state.fixtureUid ?? 200) + 1), placedTurn: state.turn, attacks: 0};
    if (column === undefined) state.players[side][zone].push(card);
    else state.players[side][zone][column] = card;
    return card;
};

test('deck construction is reproducible, each player draws five and unfinished +5 does not inflate HP', () => {
    const a = start();
    const b = start();
    assert.deepEqual(a, b);
    assert.deepEqual(a.players.map(p => [p.hp, p.cap, p.hand.length, p.deck.length, p.stage.length, p.support.length]), [[30, 30, 5, 34, 5, 5], [30, 30, 5, 34, 5, 5]]);
    assert.notEqual(a.players[0].waiting, a.players[0].lobby);
    assert.throws(() => validateDeck(catalog, {...starterDeck(catalog, 'O'), O: 4}, 'O'));
});

test('five phases, initiative, first draw and immutable legal selection', () => {
    const a = start({first: 1});
    const call = next(a);
    assert.equal(call.phase, 1);
    assert.equal(call.players[1].hand.length, 5);
    assert.equal(a.phase, 0);
    assert.equal(legal(a, 0).length, 0);
    assert.throws(() => apply(a, 1, {key: 'summon', u: 2, column: 2, costs: []}));
    const nextPlayer = go(call, 4);
    assert.deepEqual([nextPlayer.active, nextPlayer.phase, nextPlayer.turn], [0, 0, 2]);
    assert.equal(next(nextPlayer).players[0].hand.length, 6);
});

test('positioned support affects a card in the same column, unsupported event cannot be used', () => {
    const effects = {F: {stats: ctx => ctx.targetColumn === ctx.column && ctx.actor === ctx.targetSide ? {atk: 1} : {}}};
    let s = next(start());
    const support = add(s, 0, 'hand', 'F');
    add(s, 0, 'hand', 'E');
    const card = s.players[0].hand[0];
    const play = legal(s, 0, effects).find(m => m.key === 'summon' && m.u === card.uid && m.column === 4);
    s = apply(s, 0, play, effects);
    const reinforce = legal(s, 0, effects).find(m => m.key === 'support' && m.u === support.uid && m.column === 4);
    assert.ok(reinforce);
    assert.equal(legal(s, 0, effects).some(m => m.key === 'event'), false);
    s = apply(s, 0, reinforce, effects);
    assert.equal(cardStats(s, 0, s.players[0].stage[4], effects).atk, catalog[card.id].atk + 1);
});

test('ties defend, battle destroys to waiting, direct attacks end a duel at 0 HP', () => {
    let s = go(start({rules: {firstTurnAttack: true}}), 2);
    const attacker = add(s, 0, 'stage', 'S0', 0);
    const guard = add(s, 1, 'stage', 'G', 0);
    assert.equal(attackPreview(s, 0, attacker, guard).destroys, false);
    assert.equal(legal(s).some(m => m.key === 'attack' && m.v === null), false);
    s.players[1].stage[0].defBonus = -1;
    s = apply(s, 0, {key: 'attack', u: attacker.uid, v: guard.uid});
    assert.equal(s.players[1].waiting[0].uid, guard.uid);
    assert.equal(s.players[1].hp, 30);
    assert.throws(() => apply(s, 0, {key: 'attack', u: attacker.uid, v: null}));
    s.players[0].stage[0].attacks = 0;
    s.players[1].hp = 6;
    s = apply(s, 0, {key: 'attack', u: attacker.uid, v: null});
    assert.deepEqual([s.players[1].hp, s.winner, legal(s)], [0, 0, []]);
});

test('movement destinations remain distinct; reaction cancellation consumes attack without damage', () => {
    const effects = {
        O: {skill: {options: ctx => ctx.mine.hand.slice(0, 1).map(card => ({target: card.uid})), resolve: (ctx, move) => ctx.moveCard(move.target, 'lobby')}},
        E: {reaction: {options: ctx => ctx.pending.kind === 'attack' ? [{}] : [], resolve: ctx => { ctx.pending.cancelled = true; }}}
    };
    let s = next(start({rules: {firstTurnAttack: true}}), effects);
    const skill = legal(s, 0, effects).find(m => m.key === 'skill');
    s = apply(s, 0, skill, effects);
    assert.equal(s.players[0].lobby[0].uid, skill.target);
    assert.equal(s.players[0].waiting.length, 0);
    assert.equal(legal(s, 0, effects).some(m => m.key === 'skill'), false);
    s = next(s, effects);
    const a = add(s, 0, 'stage', 'S0', 0);
    const e = add(s, 1, 'hand', 'E');
    s = apply(s, 0, {key: 'attack', u: a.uid, v: null}, effects);
    assert.equal(currentActor(s), 1);
    s = apply(s, 1, {key: 'react', u: e.uid}, effects);
    assert.equal(s.players[1].hp, 30);
    assert.equal(s.players[1].waiting[0].uid, e.uid);
    assert.equal(s.players[0].stage[0].attacks, 1);
    assert.equal(currentActor(s), 0);
});

test('hidden choices are only enumerated after activation and can continue to another player', () => {
    const effects = {E: {
        event: {resolve: ctx => {
            ctx.defer(ctx.actor, {step: 'drawn', private: true, prompted: ctx.draw(ctx.actor)[0].uid});
        }},
        choices: {
            drawn: {
                options: ctx => ctx.mine.hand.filter(c => c.uid === ctx.choice.prompted).map(c => ({picked: c.uid})),
                resolve: (ctx, move) => {
                    ctx.moveCard(move.picked, 'lobby');
                    ctx.defer(ctx.enemy, {step: 'opponent'});
                }
            },
            opponent: {
                options: ctx => ctx.mine.hand.map(c => ({picked: c.uid})),
                resolve: (ctx, move) => ctx.moveCard(move.picked, 'waiting')
            }
        }
    }};
    let s = next(start(), effects);
    const source = add(s, 0, 'hand', 'E');
    const play = legal(s, 0, effects).find(m => m.key === 'event');
    assert.deepEqual(play, {key: 'event', u: source.uid});
    s = apply(s, 0, play, effects);
    assert.equal(s.pending.private, true);
    assert.equal(legal(s, 1, effects).length, 0);
    s = apply(s, 0, legal(s, 0, effects)[0], effects);
    assert.equal(s.players[0].lobby.length, 1);
    assert.equal(legal(s, 0, effects).length, 0);
    s = apply(s, 1, legal(s, 1, effects)[0], effects);
    assert.equal(s.players[1].waiting.length, 1);
    assert.equal(currentActor(s), 0);
});

test('a skill reaction cancels the skill once without starting a counter-reaction', () => {
    const effects = {O: {skill: {resolve: ctx => ctx.damage(ctx.enemy, 6)}},
        E: {reaction: {options: ctx => ctx.pending.kind === 'skill' ? [{}] : [],
            resolve: ctx => { ctx.pending.cancelled = true; }}}};
    let s = next(start(), effects);
    const event = add(s, 1, 'hand', 'E');
    s = apply(s, 0, legal(s, 0, effects).find(m => m.key === 'skill'), effects);
    assert.equal(s.pending.kind, 'skill');
    s = apply(s, 1, {key: 'react', u: event.uid}, effects);
    assert.equal(s.players[1].hp, 30);
    assert.equal(legal(s, 0, effects).some(m => m.key === 'skill'), false);
    assert.equal(s.players[1].waiting[0].uid, event.uid);
});

test('single special appearance exposes its target to the rival, preserving or cancelling arrival correctly', () => {
    const effects = {
        O: {skill: {
            options: ctx => ctx.mine.hand.slice(0, 1).map(c => ({target: c.uid})),
            resolve: (ctx, move) => ctx.specialSummon(move.target, 2)
        }},
        E: {reaction: {
            options: ctx => ctx.pending.kind === 'special' ? [{}] : [],
            resolve: ctx => ctx.moveCard(ctx.pending.sourceUid, 'hand')
        }}
    };
    let initial = next(start(), effects);
    const target = initial.players[0].hand[0];
    effects[target.id] = {onSpecial: ctx => ctx.draw(ctx.actor)};
    const reaction = add(initial, 1, 'hand', 'E');
    const startSpecial = legal(initial, 0, effects).find(m => m.key === 'skill');
    let played = apply(initial, 0, startSpecial, effects);
    assert.equal(played.pending.kind, 'special');
    assert.equal(played.pending.sourceUid, target.uid);
    assert.equal(played.players[0].hand.length, 4);
    const passed = apply(played, 1, {key: 'pass'}, effects);
    assert.equal(passed.players[0].stage[2].uid, target.uid);
    assert.equal(passed.players[0].hand.length, 5);
    const countered = apply(played, 1, {key: 'react', u: reaction.uid}, effects);
    assert.equal(countered.players[0].stage[2], null);
    assert.equal(countered.players[0].hand.length, 5);
    assert.equal(countered.players[1].waiting[0].uid, reaction.uid);
    assert.equal(currentActor(countered), 0);
});
