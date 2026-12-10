import assert from 'node:assert/strict';
import test from 'node:test';
import { cards, cardIds, starterSource } from '../src/game/data/starter-cards-v07.mjs';

test('transcribes exactly the 80 workbook identities and four card kinds', () => {
    assert.equal(starterSource.sheet, '카드 정리');
    assert.equal(starterSource.version, '0.7');
    assert.deepEqual(cardIds, Array.from({ length: 80 }, (_, index) => 'STL-' + String(index + 1).padStart(3, '0')));
    assert.deepEqual(
        Object.values(cards).reduce((types, card) => ({ ...types, [card.type]: (types[card.type] ?? 0) + 1 }), {}),
        { oshi: 15, fandom: 15, stella: 30, event: 20 },
    );
    assert.ok(Object.values(cards).every((card, index) => card.sourceRow === index + 8));
});

test('keeps oshi skills and paired fandom references separate', () => {
    const yuni = cards['STL-001'];
    assert.deepEqual([yuni.name, yuni.hp, yuni.hpBonus, yuni.atk, yuni.def], ['아야츠노 유니', 30, 5, null, null]);
    assert.equal(yuni.skillText, '패 또는 대기실에서 내 응원석에 없는 팬덤 카드 1장을 골라 내 응원석에 배치한다.');
    assert.match(yuni.ultimateText, /^내 응원석의 팬덤 카드 3장/);
    assert.equal(yuni.raw.J, '(팬덤 카드 효과)');
    assert.equal(yuni.text, null);
    assert.equal(yuni.relatedFandomText, cards['STL-016'].text);
    assert.match(cards['STL-016'].text, /\nⓑ/);
});

test('preserves both a real zero attack and distinct same-name cards', () => {
    assert.deepEqual([cards['STL-039'].name, cards['STL-039'].atk, cards['STL-039'].def], ['마시로', 2, 2]);
    assert.deepEqual([cards['STL-040'].name, cards['STL-040'].atk, cards['STL-040'].def], ['마시로', 0, 6]);
    assert.equal(cards['STL-039'].text, null);
    assert.match(cards['STL-040'].text, /데미지를 1 받는다/);
});

test('distinguishes event attribution, missing titles, and printed conditions', () => {
    assert.equal(cards['STL-061'].name, '별의 소집');
    assert.equal(cards['STL-061'].memberAttribution, '유니, 후야');
    assert.equal(cards['STL-062'].name, 'STL-062');
    assert.equal(cards['STL-062'].memberAttribution, '후야');
    assert.equal(cards['STL-062'].effectName, null);
    assert.equal(cards['STL-078'].memberAttribution, null);
    assert.equal(cards['STL-079'].effectName, '예고된 휴방');
    assert.match(cards['STL-080'].text, /^\(조건 : 상대가 내 스텔라/);
});
