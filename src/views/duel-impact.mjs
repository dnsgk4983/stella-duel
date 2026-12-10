const active_effects = new WeakMap();

const styles = {
    summon: ['일반 출연', 'gold', 'summon'],
    special: ['특별 출연', 'teal', 'summon'],
    fusion: ['융합 출연', 'violet', 'fusion'],
    overlay: ['오시 겹치기', 'gold', 'fusion'],
    attack: ['공격', 'coral', 'attack'],
    hit: ['명중', 'coral', 'hit'],
    react: ['방어 성공', 'teal', 'shield'],
    skill: ['오시 스킬', 'teal', 'skill'],
    ult: ['얼티밋', 'violet', 'fusion'],
    event: ['이벤트', 'blue', 'skill'],
    support: ['응원 발동', 'teal', 'skill'],
    supportSkill: ['응원 효과', 'teal', 'skill'],
    heal: ['HP 회복', 'teal', 'skill'],
};

function center(rect, origin) {
    if (!rect || ![rect.left, rect.top, rect.width, rect.height].every(Number.isFinite)) {
        return null;
    }
    return {
        x: rect.left - origin.left + rect.width / 2,
        y: rect.top - origin.top + rect.height / 2,
    };
}

function bounded(value, size, margin) {
    const pad = Math.min(margin, size / 2);
    return Math.min(Math.max(value, pad), size - pad);
}

function make(doc, class_name, parent) {
    const node = doc.createElement('span');
    node.className = class_name;
    parent.append(node);
    return node;
}

export function clear_impact(board) {
    const previous = active_effects.get(board);
    if (previous) {
        previous.window.clearTimeout(previous.timeout);
        previous.root.remove();
        active_effects.delete(board);
    }
}

export function play_impact(board, { kind, side, hp_delta = 0, source, target, label } = {}) {
    if (!board || !Object.hasOwn(styles, kind)) {
        return null;
    }
    clear_impact(board);
    const doc = board.ownerDocument;
    const window = doc.defaultView;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bounds = board.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
        return null;
    }
    const [fallback, color, shape] = styles[kind];
    const origin = center(source, bounds);
    const target_center = center(target, bounds);
    const preferred = target_center || origin || {
        x: bounds.width / 2,
        y: bounds.height * (side === 1 ? .29 : .71),
    };
    const x = bounded(preferred.x, bounds.width, 62);
    const y = bounded(preferred.y, bounds.height, 31);
    const root = make(doc, 'duel_impact', board);
    root.dataset.impactKind = kind;
    root.dataset.impactShape = shape;
    root.dataset.impactColor = hp_delta > 0 ? 'teal' : color;
    root.dataset.reducedMotion = String(reduced);
    root.setAttribute('aria-hidden', 'true');
    root.style.setProperty('--impact_x', x + 'px');
    root.style.setProperty('--impact_y', y + 'px');
    if (origin && target_center && (kind === 'attack' || kind === 'hit')) {
        const dx = target_center.x - origin.x;
        const dy = target_center.y - origin.y;
        const beam = make(doc, 'duel_impact_beam', root);
        beam.style.left = origin.x + 'px';
        beam.style.top = origin.y + 'px';
        beam.style.width = Math.hypot(dx, dy) + 'px';
        beam.style.setProperty('--impact_angle', Math.atan2(dy, dx) + 'rad');
    }
    const mark = make(doc, 'duel_impact_mark', root);
    make(doc, 'duel_impact_halo', mark);
    make(doc, 'duel_impact_core', mark);
    if (shape !== 'shield') {
        for (let i = 0; i < 8; i += 1) {
            const spark = make(doc, 'duel_impact_spark', mark);
            spark.style.setProperty('--spark_angle', i * 45 + (shape === 'fusion' ? 0 : 22) + 'deg');
            spark.style.setProperty('--spark_distance', 29 + (i % 3) * 8 + 'px');
        }
    }
    const readout = make(doc, 'duel_impact_caption', root);
    if (Number.isFinite(hp_delta) && hp_delta !== 0) {
        const amount = make(doc, 'duel_impact_amount', readout);
        amount.textContent = (hp_delta > 0 ? '+' : '−') + Math.abs(hp_delta);
        make(doc, 'duel_impact_tag', readout).textContent = 'HP';
    } else {
        make(doc, 'duel_impact_tag', readout).textContent = label || fallback;
    }

    const timeout = window.setTimeout(() => {
        if (active_effects.get(board)?.root === root) {
            root.remove();
            active_effects.delete(board);
        }
    }, reduced ? 520 : 620);
    active_effects.set(board, { root, timeout, window });
    return root;
}

