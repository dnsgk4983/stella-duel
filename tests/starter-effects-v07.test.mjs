import test from "node:test";
import assert from "node:assert/strict";
import { cards } from "../src/game/data/starter-cards-v07.mjs";
import { effects, verifiedCardIds, unsupportedCardIds } from "../src/game/effects/starter-effects-v07.mjs";

test("all 80 workbook cards are grouped once and incomplete effects never enter playable registry", () => {
    assert.equal(verifiedCardIds.length + unsupportedCardIds.length, 80);
    assert.equal(new Set([...verifiedCardIds, ...unsupportedCardIds]).size, 80);
    assert.ok(Object.keys(effects).every((id) => verifiedCardIds.includes(id)));
    assert.ok(unsupportedCardIds.every((id) => !Object.hasOwn(effects, id)));
});

test("effectless workbook Stella stays playable with exact printed attack and defense", () => {
    assert.ok(verifiedCardIds.includes("STL-031"));
    assert.equal(cards["STL-031"].atk, 3);
    assert.equal(cards["STL-031"].def, 3);
});

test("selected Oshi health stays 30; raw plus five remains separate", () => {
    for (const card of Object.values(cards).filter((card) => card.type === "oshi")) {
        assert.equal(card.hp, 30);
        assert.equal(card.hpBonus, 5);
    }
});


import { validateDeck, newDuel, legal, apply, currentActor } from "../src/game/core/starter-duel-core.mjs";

test("complete seeded matches can use only cards validated for the 0.7 test decks", () => {
    const pool = verifiedCardIds.filter((id) => cards[id].type !== "oshi");
    const leaders = verifiedCardIds.filter((id) => cards[id].type === "oshi");
    assert.ok(pool.length >= 13);
    assert.ok(leaders.length > 1);
    let seed = 792247;
    const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

    for (let run = 0; run < 8; run++) {
        const oshis = [leaders[run % leaders.length], leaders[(run + 3) % leaders.length]];
        const decks = oshis.map((id, side) => {
            const start = (run * 7 + side * 11) % pool.length;
            const matching = [...pool.slice(start), ...pool.slice(0, start)].slice(0, 13);
            const deck = { [id]: 1, ...Object.fromEntries(matching.map((id) => [id, 3])) };
            validateDeck(cards, deck, id);
            return deck;
        });
        let state = newDuel({ catalog: cards, decks, oshis, first: run % 2, seed: run + 1 });
        assert.deepEqual(state.players.map((player) => player.hp), [30, 30]);
        for (let step = 0; step < 1000 && state.winner === null; step++) {
            const actor = currentActor(state);
            const legal_moves = legal(state, actor, effects);
            assert.ok(legal_moves.length, "at least one legal action must be offered to the active chooser");
            const proactive = legal_moves.filter((move) => move.key !== "next" && move.key !== "pass");
            const candidates = proactive.length && random() < 0.73 ? proactive : legal_moves;
            state = apply(state, actor, candidates[Math.floor(random() * candidates.length)], effects);
            assert.ok(state.players.every((player) => Number.isInteger(player.hp) && player.hp >= 0 && player.hp <= player.cap));
        }
        assert.ok([0, 1].includes(state.winner), "each seeded match reaches a terminal result");
    }
});

