import test from 'node:test';
import assert from 'node:assert/strict';
import { stellaEffects } from '../src/game/effects/starter-stella-effects.mjs';

test('STL-056 draws exactly one card per ordinary or signalled special appearance', () => {
    const effect = stellaEffects['STL-056'];
    for (const resolve of [effect.summon.resolve, effect.onSpecial]) {
        const draws = [];
        resolve({ actor: 1, draw: (...args) => draws.push(args) });
        assert.deepEqual(draws, [[1, 1]]);
    }
});
