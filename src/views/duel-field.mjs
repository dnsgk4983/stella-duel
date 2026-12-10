import { ai, apply, attackPower, cards, currentActor, defaults, kinds, legal, newDuel, phases, provisional, validate } from "../game/core/oshi-rules.mjs";
import { play_impact, clear_impact } from "./duel-impact.mjs";

const oshi_ids = Object.keys(cards).filter((id) => cards[id].type === "oshi");

export function new_show({ first, deck = defaults, oshi, rng = Math.random }) {
    const rivals = oshi_ids.filter((id) => id !== oshi);
    return newDuel({ first, decks: [deck, defaults], oshis: [oshi, rivals[Math.floor(rng() * rivals.length)]], rng });
}

export function show_plan(state, pick) {
    const moves = legal(state, 0);
    const attacks = pick?.side === 0 && pick.zone === "field" ? moves.filter((move) => move.key === "attack" && move.u === pick.uid) : [];
    const options = moves.filter((move) => {
        if (move.key === "next" || move.key === "pass" || move.key === "attack") return false;
        if (state.pending?.kind === "discard") return pick?.zone === "hand" && pick.side === 0 ? move.u === pick.uid : true;
        if (state.pending) return true;
        if (pick?.side !== 0) return false;
        return pick.zone === "oshi" ? ["skill", "ult"].includes(move.key) : move.u === pick.uid;
    });
    return { moves, attacks, options, phase: moves.find((move) => move.key === "next" || move.key === "pass") };
}

export function target_move(state, pick, target) {
    if (target?.side !== 1 || !["oshi", "field"].includes(target.zone)) return null;
    return show_plan(state, pick).attacks.find((move) => move.v === (target.zone === "oshi" ? undefined : target.uid)) || null;
}

export function present_result(doc, state) {
    const dialog = doc.getElementById("end-show");
    const won = state.winner === 0;
    const player = state.players[state.winner];
    const oshi = cards[player.oshi.id];
    dialog.dataset.outcome = won ? "win" : "loss";
    doc.getElementById("ending-title").textContent = won ? "듀얼 승리" : "듀얼 패배";
    doc.getElementById("ending-line").textContent = `${oshi.name} · ${state.turn}막에 결투 종료`;
    const art = doc.getElementById("ending-art");
    art.replaceChildren();
    if (oshi.art) {
        const portrait = doc.createElement("img");
        portrait.src = `art/${oshi.art}.webp`;
        portrait.alt = "";
        art.append(portrait);
    }
    for (const [index, id] of ["ending-mine", "ending-rival"].entries()) {
        const { hp, cap } = state.players[index];
        doc.getElementById(id).textContent = `${hp} / ${cap}`;
    }
    dialog.showModal();
}


export function mount_field(doc) {
    const $ = (id) => doc.getElementById(id);
    const collections = { ...defaults };
    const empty_nodes = Object.fromEntries(["rival-lanes", "my-lanes","rival-emblem","my-emblem","steps","stage-call","hand","hand-count","inspect","cue"].map(id => [id, [...$(id).childNodes].map(node => node.cloneNode(true))]));
    let state = null;
    let first = null;
    let selection = null;
    let timer = 0;
    let result_timer = 0;
    let hand_page = 0;
    const hand_compact = doc.defaultView.matchMedia("(max-width: 520px) and (orientation: portrait)");
    const hand_regular = doc.defaultView.matchMedia("(max-width: 940px)");
    const hand_limit = () => hand_compact.matches ? 4 : hand_regular.matches ? 6 : 8;
    let last_focus = null;
    const phase_help = [
        "덱에서 카드를 뽑고 콜 페이즈로 넘어가요.",
        "손패에서 낼 카드를 고르세요. 오시 스킬과 응원 효과도 이 단계에 쓸 수 있어요.",
        "스테이지에서 내 스텔라를 고르면 공격 가능한 상대와 예상 결과가 표시돼요.",
        "콜처럼 카드를 내고 효과를 쓸 수 있는 마지막 단계예요.",
        "이번 턴을 마치고 상대에게 차례를 넘겨요."
    ];
    const el = (tag, class_name, content) => {
        const node = doc.createElement(tag);
        if (class_name) node.className = class_name;
        if (content != null) node.textContent = content;
        return node;
    };
    const make_button = (label, listener, class_name) => {
        const button = el("button", class_name, label);
        button.type = "button";
        button.addEventListener("click", listener);
        return button;
    };
    const image = (card) => {
        if (!card.art) return null;
        const node = el("img");
        node.src = `art/${card.art}.webp`;
        node.alt = "";
        node.draggable = false;
        return node;
    };

    function setup() {
        const former = $("oshi-choice").querySelector("input:checked")?.value;
        const choices = oshi_ids.filter((id) => collections[id] > 0);
        const active = choices.includes(former) ? former : choices[0];
        $("oshi-choice").replaceChildren(...oshi_ids.map((id) => {
            const label = el("label");
            const radio = el("input");
            radio.type = "radio";
            radio.name = "oshi";
            radio.value = id;
            radio.checked = active === id;
            radio.disabled = !choices.includes(id);
            const text = el("span", "", cards[id].name);
            text.append(el("small", "", `HP ${cards[id].hp}`));
            label.append(radio);
            const art = image(cards[id]);
            if (art) label.append(art);
            label.append(text);
            return label;
        }));
        $("deck-count").textContent = `${Object.values(collections).reduce((sum, n) => sum + n, 0)}장`;
        $("editor-deck-count").textContent = $("deck-count").textContent;
        try {
            validate(collections);
            $("open-curtain").disabled = first === null || !active;
            $("setup-error").textContent = "";
            $("deck-validity").textContent = "이 덱으로 결투할 수 있어요.";
            $("deck-validity").dataset.valid = "true";
        } catch (error) {
            $("open-curtain").disabled = true;
            $("setup-error").textContent = error.message;
            $("deck-validity").textContent = error.message;
            $("deck-validity").dataset.valid = "false";
        }
    }

    function picked_card() {
        if (!selection || !state) return null;
        const player = state.players[selection.side];
        return selection.zone === "oshi" ? player.oshi : player[selection.zone]?.find((item) => item.uid === selection.uid);
    }

    function select(target) {
        const hit = target_move(state, selection, target);
        if (hit) {
            perform(hit);
            return;
        }
        const repeat = selection?.uid === target.uid && selection.zone === target.zone && selection.side === target.side;
        selection = repeat ? null : target;
        last_focus = target;
        render(true);
    }

    function card_button(item, target, class_name, plan) {
        const definition = cards[item.id];
        const alternate = target_move(state, selection, target);
        const focused = selection?.uid === target.uid && selection.side === target.side && selection.zone === target.zone;
        const ready = target.side === 0 && (plan.moves.some((move) => move.u === item.uid) ||
            (target.zone === "oshi" && plan.moves.some((move) => move.key === "skill" || move.key === "ult")));
        const button = make_button("", () => select(target), class_name);
        if (ready) {
            button.classList.add("is-ready");
            button.append(el("span", "playable-mark", "가능"));
        }
        if (alternate) button.classList.add("is-target");
        const label = target.zone === "oshi" ? `${target.side ? "상대" : "내"} 오시 · ${definition.name}` : definition.name;
        if (alternate?.preview) {
            const { attacking, defending, damage } = alternate.preview;
            const score = defending === null ? "오시 " + damage + " 피해" : attacking + " 대 " + defending;
            button.append(el("span", "target-preview", score));
            button.setAttribute("aria-label", "공격 대상 · " + label + " · " + score);
        } else {
            button.setAttribute("aria-label", alternate ? "공격 대상 · " + label : label);
        }
        button.setAttribute("aria-pressed", String(focused));
        button.dataset.focusKey = `${target.side}-${target.zone}-${item.uid}`;
        return button;
    }

    function render_side(side, plan) {
        const player = state.players[side];
        const definition = cards[player.oshi.id];
        const name = side ? "rival" : "my";
        const oshi = card_button(player.oshi, { side, zone: "oshi", uid: player.oshi.uid }, "heart", plan);
        const art = image(definition);
        if (art) oshi.append(art);
        oshi.toggleAttribute("data-active-turn", state.active === side && state.winner === null);
        oshi.append(el("small", "", side ? "상대 오시" : "내 오시"), el("strong", "", definition.name));
        const vital = el("span", "oshi-vital");
        vital.append(el("b", "", String(player.hp)), el("small", "", "/ " + player.cap + " HP"));
        if (player.layers.length) vital.append(el("small", "", player.layers.length + "겹"));
        oshi.append(vital);
        const meter = el("span", "health-bar");
        const fill = el("i");
        fill.style.setProperty("--health-current", 100 * player.hp / player.cap + "%");
        meter.setAttribute("role", "meter");
        meter.setAttribute("aria-label", "오시 체력");
        meter.setAttribute("aria-valuemin", "0");
        meter.setAttribute("aria-valuemax", String(player.cap));
        meter.setAttribute("aria-valuenow", String(player.hp));
        meter.append(fill);
        oshi.append(meter);
        const stats = el("p", "resources");
        stats.append("덱 ", el("b", "", player.deck.length), " · 묘지 ", el("b", "", player.grave.length));
        if (side) stats.append(" · 손패 ", el("b", "", player.hand.length));
        $(name + "-emblem").replaceChildren(oshi, stats);

        const lineup = el("div", "lineup");
        for (const [zone, title] of [["field", "스테이지"], ["support", "응원석"]]) {
            const lane = el("div", zone === "field" ? "field-zone" : "support-zone");
            lane.append(el("h3", "", title));
            const slots = el("div", "slots");
            for (let index = 0; index < 3; index++) {
                const item = player[zone][index];
                if (!item) {
                    const absent = el("span", "slot empty");
                    absent.setAttribute("aria-label", "빈 자리");
                    slots.append(absent);
                    continue;
                }
                const def = cards[item.id];
                const button = card_button(item, { side, zone, uid: item.uid }, "slot", plan);
                const art = zone === "field" ? image(def) : null;
                if (art) button.append(art);
                button.append(el("b", "", def.name));
                if (zone === "field") button.append(el("strong", "", `ATK ${attackPower(player, item)}`));
                slots.append(button);
            }
            lane.append(slots);
            lineup.append(lane);
        }
        $(name + "-lanes").replaceChildren(lineup);
    }

    function render(restore_focus = false) {
        if (!state) return;
        if (selection && !picked_card()) selection = null;
        const plan = show_plan(state, selection);
        const acting = currentActor(state) === 0;
        const active_side = state.active === 0 ? "내 턴" : "상대 턴";
        $("theater").dataset.turnSide = state.active === 0 ? "self" : "rival";
        $("phase-brief").hidden = false;
        $("phase-brief-title").textContent = phases[state.phase] + " 페이즈";
        $("phase-brief-copy").textContent = state.pending ? "대응이 끝나면 결투를 이어갑니다." : phase_help[state.phase];
        $("phase-brief-latest").textContent = state.log[0] || "";
        $("phase-title").textContent = `${String(state.turn).padStart(2, "0")}막 · ${active_side}`;
        $("steps").replaceChildren(...phases.map((name, index) => {
            const item = el("li", "", name);
            if (index === state.phase) item.setAttribute("aria-current", "step");
            return item;
        }));
        $("table").toggleAttribute("data-aiming", plan.attacks.length > 0);
        $("stage-call").textContent = state.winner !== null ? "결투 종료" :
            plan.attacks.length ? "공격 대상을 고르세요 · 표시는 대응 전 기준" : state.pending?.kind === "discard" ? (acting ? "뽑은 카드를 포함해 손패 1장을 묘지로 보내세요" : "상대가 버릴 카드를 고르는 중") : state.pending ? (acting ? "상대 공격 · 대응 또는 통과" : "상대가 대응 중") :
                !acting ? "별그림자의 행동을 기다리는 중" : state.phase === 2 ? (state.turn === 1 ? "첫 턴은 공격할 수 없어요" : "공격할 스텔라를 선택하세요") : `${phases[state.phase]} 페이즈`;
        render_side(1, plan);
        render_side(0, plan);
        const hand = state.players[0].hand;
        const limit = hand_limit();
        const selected_hand_index = selection?.zone === "hand" && selection.side === 0 ? hand.findIndex((card) => card.uid === selection.uid) : -1;
        if (selected_hand_index >= 0) {
            hand_page = Math.floor(selected_hand_index / limit);
        }
        const page_count = Math.max(1, Math.ceil(hand.length / limit));
        hand_page = Math.min(hand_page, page_count - 1);
        $("hand-count").textContent = "손패 " + hand.length + "장";
        $("hand-page").textContent = (hand_page + 1) + " / " + page_count;
        $("hand-pages").hidden = page_count === 1;
        $("hand-prev").disabled = hand_page === 0;
        $("hand-next").disabled = hand_page + 1 === page_count;
        const visible_hand = hand.slice(hand_page * limit, (hand_page + 1) * limit).map((item) => {
            const def = cards[item.id];
            const button = card_button(item, { side: 0, zone: "hand", uid: item.uid }, "hand-card", plan);
            const art = image(def);
            if (art) button.append(art);
            const meta = el("div", "hand-card-meta");
            meta.append(el("small", "", kinds[def.type]));
            const attack = Number.isFinite(def.atk) ? "ATK " + def.atk : "";
            if (attack) meta.append(el("span", "hand-attack", attack));
            const name = el("div", "hand-card-name");
            name.append(el("strong", "", def.name));
            button.append(meta, name);
            button.dataset.cardType = def.type;
            button.title = def.name;
            button.setAttribute("aria-description", [
                kinds[def.type],
                attack,
                button.classList.contains("is-ready") ? "사용 가능" : ""
            ].filter(Boolean).join(" · "));
            return button;
        });
        $("hand").replaceChildren(...(visible_hand.length ? visible_hand : [
            el("p", "hand-empty", "손패가 없어요.")
        ]));
        const picked = picked_card();
        const readout = el("div", "card-copy");
        $("table").toggleAttribute("data-inspecting", Boolean(picked));
        if (picked) {
            const def = cards[picked.id];
            const art = image(def);
            if (art) readout.append(art);
            const meta = el("div", "card-meta");
            meta.append(el("span", "", kinds[def.type]));
            if (Number.isFinite(def.atk)) {
                const value = selection.zone === "field" ? attackPower(state.players[selection.side], picked) : def.atk;
                meta.append(el("span", "", "ATK " + value));
            }
            if (Number.isFinite(def.hp)) {
                const player = state.players[selection.side];
                meta.append(el("span", "", selection.zone === "oshi" ? "HP " + player.hp + " / " + player.cap : "HP " + def.hp));
            }
            const description = el("div", "card-effects");
            for (const line of def.text.split(/\s+(?=(?:일반|얼티밋|지속|발동):)/)) {
                description.append(el("p", "", line));
            }
            readout.append(el("strong", "", def.name), meta, description);
        } else {
            readout.append(el("small", "", acting ? "카드를 선택하면 효과와 가능한 행동을 볼 수 있어요." : ""));
        }
        const commands = el("div", "cue-moves");
        if (plan.options.length === 1) {
            const move = plan.options[0];
            commands.append(make_button(move.label, () => perform(move), "card-action"));
        } else if (plan.options.length > 1) {
            commands.append(make_button("행동 선택 · " + plan.options.length + "개", () => {
                const dialog = $("move-picker");
                $("move-title").textContent = picked ? cards[picked.id].name + " · 행동 선택" : state.pending?.kind === "discard" ? "묘지로 보낼 카드 선택" : "대응할 카드 선택";
                $("move-options").replaceChildren(...plan.options.map((move) => make_button(move.label, () => {
                    dialog.close();
                    perform(move);
                }, "card-action")));
                dialog.showModal();
            }, "card-action"));
        }
        if (plan.phase) {
            const phase_button = make_button(plan.phase.label, () => perform(plan.phase));
            phase_button.dataset.primary = "";
            commands.append(phase_button);
        }
        $("inspect").replaceChildren(readout);
        $("inspect").hidden = !picked;
        $("cue").replaceChildren(commands);
        $("cue").hidden = !commands.childElementCount;
        $("theater").toggleAttribute("data-has-card", Boolean(picked));
        $("show-log").replaceChildren(...state.log.map((line) => el("li", "", line)));
        if (restore_focus && last_focus) {
            const { side, zone, uid } = last_focus;
            $("theater").querySelector(`[data-focus-key="${side}-${zone}-${uid}"]`)?.focus({ preventScroll: true });
        }
        if (state.winner !== null) {
            if (!result_timer && !$("end-show").open) present_result(doc, state);
        } else if (!acting && !timer) {
            timer = setTimeout(() => {
                timer = 0;
                if (state && currentActor(state) === 1) {
                    const next = ai(state);
                    if (next) perform(next, 1);
                }
            }, 340);
        }
    }

    const impact_moves = {
        attack: ["attack", "공격 선언"],
        pass: ["hit", "공격 적중"],
        react: ["react", "공격 취소"],
        summon: ["summon", "스텔라 출연"],
        special: ["summon", "특별 출연"],
        fusion: ["fusion", "융합 출연"],
        skill: ["skill", "오시 스킬"],
        ult: ["ult", "얼티밋"],
        support: ["support", "응원석 배치"],
        supportSkill: ["support", "응원 효과"],
        event: ["event", "이벤트 발동"],
        overlay: ["fusion", "오시 겹치기"]
    };

    function os_rect(side) {
        const id = side === 0 ? "my-emblem" : "rival-emblem";
        return $(id).querySelector(".heart")?.getBoundingClientRect();
    }

    function zone_rect(side, zone, uid) {
        return $("table").querySelector('[data-focus-key="' + side + '-' + zone + '-' + uid + '"]')?.getBoundingClientRect();
    }

    function perform(move, actor = 0) {
        if (!state) return;
        try {
            const before = state;
            const next = apply(before, actor, move);
            const [kind, label] = impact_moves[move.key] || [];
            const combat = move.key === "attack" ? { source: actor, defender: 1 - actor, u: move.u, v: move.v } : before.pending;
            const is_battle = ["attack", "pass", "react"].includes(move.key);
            const side = is_battle && combat?.defender != null ? combat.defender : actor;
            const source = is_battle && combat?.source != null
                ? zone_rect(combat.source, "field", combat.u)
                : zone_rect(actor, "hand", move.u) || os_rect(actor);
            const old_target = is_battle && combat?.v != null
                ? zone_rect(side, "field", combat.v)
                : os_rect(side);
            state = next;
            const hp_side = !["next", "overlay"].includes(move.key)
                ? [0, 1].find((index) => before.players[index].hp !== next.players[index].hp)
                : undefined;
            const hp_delta = hp_side === undefined ? 0 : next.players[hp_side].hp - before.players[hp_side].hp;
            const final_hit = next.winner !== null && Boolean(kind);
            if (final_hit) {
                clearTimeout(result_timer);
                result_timer = setTimeout(() => {
                    result_timer = 0;
                    if (state === next && state.winner !== null) render();
                }, doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches ? 170 : 620);
            }
            selection = null;
            last_focus = null;
            render();

            if (kind) {
                const arrived = ["summon", "fusion"].includes(kind)
                    ? zone_rect(actor, "field", move.u)
                    : move.key === "support" ? zone_rect(actor, "support", move.u) : null;
                const impact_side = hp_side ?? side;
                const target = hp_side !== undefined ? os_rect(hp_side) : arrived || old_target;
                play_impact($("table"), { kind, side: impact_side, hp_delta, source, target, label });
                if (hp_side !== undefined && !doc.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                    const id = hp_side === 0 ? "my-emblem" : "rival-emblem";
                    const previous = before.players[hp_side];
                    const current = next.players[hp_side];
                    $(id).querySelector(".health-bar i")?.animate([
                        { width: 100 * previous.hp / previous.cap + "%" },
                        { width: 100 * current.hp / current.cap + "%" }
                    ], { duration: 360, easing: "cubic-bezier(.2,.7,.3,1)" });
                }
            }
            if (actor === 0 && state.winner === null) $("phase-title").focus({ preventScroll: true });
        } catch (error) {
            $("stage-call").textContent = error.message;
        }
    }

    function restart() {
        clearTimeout(timer);
        clearTimeout(result_timer);
        result_timer = 0;
        clear_impact($("table"));
        timer = 0;
        state = null;
        hand_page = 0;
        $("theater").removeAttribute("data-has-card");
        $("theater").removeAttribute("data-turn-side");
        $("phase-brief").hidden = true;
        $("hand-pages").hidden = true;
        $("inspect").hidden = true;
        $("cue").hidden = true;
        first = null;
        selection = null;
        last_focus = null;
        $("end-show").close();
        $("theater").dataset.state = "setup";
        $("phase-title").textContent = "스텔라 듀얼";
        $("stage-call").textContent = "카드 결투 대기";
        $("table").removeAttribute("data-aiming");
        for (const [id, source] of Object.entries(empty_nodes)) $(id).replaceChildren(...source.map(node => node.cloneNode(true)));
        $("battle-menu").hidden = true;
        show_lobby();
    }

    function show_lobby() {
        first = null;
        $("casting").hidden = true;
        $("duel-lobby").hidden = false;
        setup();
        $("roll").focus({ preventScroll: true });
    }

    $("back-lobby").addEventListener("click", show_lobby);
    $("open-deck").addEventListener("click", () => $("deck-editor").showModal());
    $("deck-editor").addEventListener("close", () => $("open-deck").focus({ preventScroll: true }));

    $("guide-provisional").textContent = provisional;
    for (const id of ["open-rules", "open-rules-battle"]) {
        $(id).addEventListener("click", () => $("rules-guide").showModal());
    }
    for (const [id, step] of [["hand-prev", -1], ["hand-next", 1]]) {
        $(id).addEventListener("click", () => {
            hand_page += step;
            selection = null;
            render();
        });
    }
    for (const query of [hand_compact, hand_regular]) {
        query.addEventListener("change", () => render());
    }
    $("deck-grid").replaceChildren(...Object.keys(cards).map((id) => {
        const label = el("label");
        const copy = el("span", "deck-card-copy");
        copy.append(el("small", "", kinds[cards[id].type]), el("strong", "", cards[id].name));
        label.append(copy);
        const input = el("input");
        input.type = "number";
        input.min = 0;
        input.max = 3;
        input.step = 1;
        input.value = collections[id];
        input.setAttribute("aria-label", `${cards[id].name} 카드 수`);
        input.addEventListener("input", () => { collections[id] = input.value === "" ? 0 : Number(input.value); setup(); });
        label.append(input);
        return label;
    }));
    $("roll").addEventListener("click", () => {
        first = Math.random() < .5 ? 0 : 1;
        $("roll-result").textContent = first === 0 ? "내가 먼저 시작해요." : "별그림자가 먼저 시작해요.";
        $("duel-lobby").hidden = true;
        $("casting").hidden = false;
        setup();
        $("oshi-choice").querySelector("input:checked")?.focus({ preventScroll: true });
    });
    $("cast-form").addEventListener("submit", (event) => {
        event.preventDefault();
        if (first === null) return;
        try {
            const selected = new FormData(event.currentTarget).get("oshi");
            state = new_show({ first, deck: collections, oshi: selected });
            $("casting").hidden = true;
            $("theater").dataset.state = "playing"; $("battle-menu").hidden = false;
            render();
            $("phase-title").focus({ preventScroll: true });
        } catch (error) {
            $("setup-error").textContent = error.message;
        }
    });
    $("restart").addEventListener("click", restart);
    $("again").addEventListener("click", restart);
    $("end-show").addEventListener("cancel", (event) => event.preventDefault());
    setup();
}

if (typeof document !== "undefined") mount_field(document);