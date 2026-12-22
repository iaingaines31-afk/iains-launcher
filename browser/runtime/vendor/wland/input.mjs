





import { ROLE_POPUP, ROLE_TOPLEVEL } from "./engine.mjs";

function clipboardChord(ev, apple) {
	if (ev.altKey) return null;
	const mod = apple ? ev.metaKey && !ev.ctrlKey : ev.ctrlKey && !ev.metaKey;
	if (mod && ev.code === "KeyV") return "paste";
	if (mod && !ev.shiftKey && (ev.code === "KeyC" || ev.code === "KeyX")) return "copy";
	if (apple) return null;
	if (ev.shiftKey && !ev.ctrlKey && !ev.metaKey && ev.code === "Insert") return "paste";
	if (mod && !ev.shiftKey && ev.code === "Insert") return "copy";
	return null;
}

function applePlatform() {
	if (typeof navigator === "undefined") return false;
	const nav = navigator;
	const p = nav.userAgentData?.platform || nav.platform || "";
	return /^(macOS|Mac|iPhone|iPad|iPod)/i.test(p);
}

const EVDEV = {
	Escape: 1,
	Digit1: 2,
	Digit2: 3,
	Digit3: 4,
	Digit4: 5,
	Digit5: 6,
	Digit6: 7,
	Digit7: 8,
	Digit8: 9,
	Digit9: 10,
	Digit0: 11,
	Minus: 12,
	Equal: 13,
	Backspace: 14,
	Tab: 15,
	KeyQ: 16,
	KeyW: 17,
	KeyE: 18,
	KeyR: 19,
	KeyT: 20,
	KeyY: 21,
	KeyU: 22,
	KeyI: 23,
	KeyO: 24,
	KeyP: 25,
	BracketLeft: 26,
	BracketRight: 27,
	Enter: 28,
	ControlLeft: 29,
	KeyA: 30,
	KeyS: 31,
	KeyD: 32,
	KeyF: 33,
	KeyG: 34,
	KeyH: 35,
	KeyJ: 36,
	KeyK: 37,
	KeyL: 38,
	Semicolon: 39,
	Quote: 40,
	Backquote: 41,
	ShiftLeft: 42,
	Backslash: 43,
	KeyZ: 44,
	KeyX: 45,
	KeyC: 46,
	KeyV: 47,
	KeyB: 48,
	KeyN: 49,
	KeyM: 50,
	Comma: 51,
	Period: 52,
	Slash: 53,
	ShiftRight: 54,
	NumpadMultiply: 55,
	AltLeft: 56,
	Space: 57,
	CapsLock: 58,
	F1: 59,
	F2: 60,
	F3: 61,
	F4: 62,
	F5: 63,
	F6: 64,
	F7: 65,
	F8: 66,
	F9: 67,
	F10: 68,
	F11: 87,
	F12: 88,
	ControlRight: 97,
	AltRight: 100,
	Home: 102,
	ArrowUp: 103,
	PageUp: 104,
	ArrowLeft: 105,
	ArrowRight: 106,
	End: 107,
	ArrowDown: 108,
	PageDown: 109,
	Insert: 110,
	Delete: 111,
	MetaLeft: 125,
	MetaRight: 126,
	
	NumLock: 69,
	ScrollLock: 70,
	Numpad7: 71,
	Numpad8: 72,
	Numpad9: 73,
	NumpadSubtract: 74,
	Numpad4: 75,
	Numpad5: 76,
	Numpad6: 77,
	NumpadAdd: 78,
	Numpad1: 79,
	Numpad2: 80,
	Numpad3: 81,
	Numpad0: 82,
	NumpadDecimal: 83,
	IntlBackslash: 86,
	NumpadEnter: 96,
	NumpadDivide: 98,
	PrintScreen: 99,
	NumpadEqual: 117,
	Pause: 119,
	ContextMenu: 127
};
const BTN = {
	0: 272,
	1: 274,
	2: 273
};

const NUMLOCK_KEYS = new Set([
	"Numpad0",
	"Numpad1",
	"Numpad2",
	"Numpad3",
	"Numpad4",
	"Numpad5",
	"Numpad6",
	"Numpad7",
	"Numpad8",
	"Numpad9",
	"NumpadDecimal"
]);

function browserLocks(ev, was) {
	if (typeof ev.getModifierState !== "function" || ev.code === "CapsLock" || ev.code === "NumLock") return was;
	let numLock = was.numLock;
	if (ev.code && NUMLOCK_KEYS.has(ev.code) && typeof ev.key === "string" && !ev.shiftKey) {
		numLock = /^[0-9.,]$/.test(ev.key);
	} else if (ev.getModifierState("NumLock")) {
		numLock = true;
	}
	return {
		capsLock: ev.getModifierState("CapsLock"),
		numLock
	};
}

const PASTE_WAIT_MS = 300;
const KEY_CTRL = 29, KEY_META_LEFT = 125, KEY_META_RIGHT = 126;
const isMeta = (code) => code === KEY_META_LEFT || code === KEY_META_RIGHT;

const MODIFIERS = new Set([
	42,
	54,
	29,
	97,
	56,
	100,
	125,
	126,
	58,
	69
]);
const now = () => performance.now() >>> 0;
export function createInput(options) {
	const { engine, view, container, clipboard } = options;
	const onFocusChange = options.onFocusChange || (() => {});
	const apple = applePlatform();
	const autoFocus = options.autoFocus !== false;
	let active = null;
	const isActive = (conn, surface) => !!active && active.conn === conn && active.surface === surface;
	
	const listening = [];
	const on = (type, fn, opts) => {
		document.addEventListener(type, fn, opts);
		listening.push([
			type,
			fn,
			opts
		]);
	};
	
	const activation = () => navigator.userActivation;
	
	
	
	
	
	
	
	
	
	
	
	const sink = document.createElement("div");
	sink.contentEditable = "true";
	sink.inputMode = "none";
	sink.setAttribute("aria-hidden", "true");
	Object.assign(sink.style, {
		position: "fixed",
		left: "0px",
		top: "0px",
		width: "1px",
		height: "1em",
		opacity: "0",
		outline: "none",
		border: "none",
		padding: "0",
		margin: "0",
		background: "transparent",
		color: "transparent",
		caretColor: "transparent",
		whiteSpace: "pre",
		overflow: "hidden",
		pointerEvents: "none",
		zIndex: "40",
		
		
		userSelect: "text",
		webkitUserSelect: "text"
	});
	container.appendChild(sink);
	
	
	let locks = {
		capsLock: false,
		numLock: true
	};
	let locksSeen = false;
	const readLocks = (ev) => {
		if (typeof ev.getModifierState !== "function") return;
		locks = browserLocks(ev, locks);
		locksSeen = true;
	};
	
	
	
	const syncLocks = (ev) => {
		if (ev && (ev.code === "CapsLock" || ev.code === "NumLock")) {
			if (ev.type === "keydown") {
				locks = ev.code === "CapsLock" ? {
					...locks,
					capsLock: !locks.capsLock
				} : {
					...locks,
					numLock: !locks.numLock
				};
			}
			return;
		}
		if (!locksSeen) return;
		const { capsLock, numLock } = locks;
		later(() => engine.keyboardLocks(capsLock, numLock));
	};
	
	const textInput = new Set();
	
	
	
	
	
	
	
	let keyboardOwed = false;
	const refocus = () => {
		
		
		sink.blur();
		sink.focus({ preventScroll: true });
	};
	function updateInputMode() {
		const mode = active && textInput.has(active.conn) ? "text" : "none";
		if (sink.inputMode === mode) return;
		sink.inputMode = mode;
		keyboardOwed = false;
		if (document.activeElement === sink) {
			refocus();
			keyboardOwed = mode === "text" && !activation()?.isActive;
		}
	}
	on("pointerup", (ev) => {
		if (!keyboardOwed || ev.pointerType === "mouse") return;
		keyboardOwed = false;
		if (document.activeElement === sink && sink.inputMode === "text") refocus();
	}, true);
	function focus(conn, surface) {
		if (view.window(conn, surface)?.minimized) return;
		if (!isActive(conn, surface)) {
			releasePaste();
			if (active) {
				if (active.conn !== conn) releaseHeld();
				engine.keyboardLeave(active.conn);
			}
			active = {
				conn,
				surface
			};
			syncLocks();
			engine.keyboardEnter(conn, surface);
			onFocusChange();
		}
		updateInputMode();
		if (document.activeElement !== sink) sink.focus({ preventScroll: true });
	}
	
	
	
	function blur() {
		if (active) {
			releasePaste();
			releaseHeld();
			engine.keyboardLeave(active.conn);
			active = null;
			onFocusChange();
		}
		if (document.activeElement === sink) sink.blur();
		updateInputMode();
	}
	
	
	
	
	
	
	function forget(matches, leave = false) {
		if (!active || !matches(active)) return;
		releasePaste();
		if (leave) {
			releaseHeld();
			engine.keyboardLeave(active.conn);
		}
		active = null;
		const next = autoFocus ? topWindow() : null;
		if (next) return focus(next.conn, next.surface);
		onFocusChange();
		updateInputMode();
	}
	
	
	
	function topWindow() {
		let top = null, topZ = -Infinity;
		for (const w of view.windows()) {
			if (w.minimized) continue;
			const z = Number(w.element.style.zIndex) || 0;
			if (z >= topZ) {
				top = w;
				topZ = z;
			}
		}
		return top;
	}
	
	
	
	
	on("focusin", (ev) => {
		const s = view.surfaceOf(ev.target);
		if (!s || s.role !== ROLE_TOPLEVEL) return;
		if (autoFocus) focus(s.conn, s.surface);
		else if (active) sink.focus({ preventScroll: true });
	});
	
	
	
	sink.addEventListener("blur", () => {
		queueMicrotask(() => {
			const ae = document.activeElement;
			if (ae === sink || view.surfaceOf(ae)) return;
			forgetBrowserKeys();
			if (active) {
				releasePaste();
				releaseHeld();
				engine.keyboardLeave(active.conn);
				active = null;
				onFocusChange();
				updateInputMode();
			}
		});
	});
	
	
	
	
	
	
	
	let pasteQueue = null;
	let pasteTimer;
	const releasePaste = () => {
		const q = pasteQueue;
		if (!q) return;
		pasteQueue = null;
		clearTimeout(pasteTimer);
		for (const fn of q) fn();
	};
	const later = (fn) => {
		if (pasteQueue) pasteQueue.push(fn);
		else fn();
	};
	const sendKey = (conn, code, pressed) => later(() => engine.key(conn, now(), code, pressed));
	
	
	
	
	
	
	
	
	const pressed = new Set();
	const press = (conn, code) => {
		pressed.add(code);
		sendKey(conn, code, true);
	};
	const unpress = (conn, code) => {
		if (pressed.delete(code)) sendKey(conn, code, false);
	};
	function releaseHeld() {
		const conn = active?.conn;
		if (conn !== undefined) for (const code of pressed) sendKey(conn, code, false);
		pressed.clear();
		cmdKeys.clear();
	}
	
	function forgetBrowserKeys() {
		metaHeld.clear();
		cmdKeys.clear();
	}
	
	
	
	
	
	
	
	
	const metaHeld = new Set(), cmdKeys = new Set();
	function appleChord(conn, code) {
		const metas = [...pressed].filter(isMeta);
		for (const m of metas) unpress(conn, m);
		sendKey(conn, KEY_CTRL, true);
		sendKey(conn, code, true);
		sendKey(conn, code, false);
		sendKey(conn, KEY_CTRL, false);
		for (const m of metas) if (metaHeld.has(m)) press(conn, m);
	}
	sink.addEventListener("keydown", (ev) => {
		readLocks(ev);
		if (!active || ev.isComposing || ev.keyCode === 229) return;
		clipboard?.gesture();
		const code = EVDEV[ev.code];
		if (code !== undefined) {
			const conn = active.conn;
			syncLocks(ev);
			const clip = clipboard && (!clipboard.active || clipboard.active()) ? clipboard : null;
			const chord = clip ? clipboardChord(ev, apple) : null;
			if (chord === "paste" && !pasteQueue) {
				pasteQueue = [];
				pasteTimer = setTimeout(releasePaste, PASTE_WAIT_MS);
			}
			if (isMeta(code)) metaHeld.add(code);
			if (chord && apple) appleChord(conn, code);
			else {
				press(conn, code);
				if (apple && ev.metaKey && !MODIFIERS.has(code)) cmdKeys.add(code);
			}
			
			
			
			if (!(chord === "paste" || chord === "copy" && clip.wantsCopy())) ev.preventDefault();
		}
	});
	sink.addEventListener("keyup", (ev) => {
		readLocks(ev);
		if (!active || ev.isComposing) return;
		const code = EVDEV[ev.code];
		if (code === undefined) return;
		ev.preventDefault();
		syncLocks(ev);
		const conn = active.conn;
		if (isMeta(code)) {
			metaHeld.delete(code);
			if (apple && !ev.metaKey) {
				for (const c of cmdKeys) unpress(conn, c);
				cmdKeys.clear();
			}
		}
		unpress(conn, code);
		cmdKeys.delete(code);
	});
	
	
	
	const onWindowBlur = () => {
		releaseHeld();
		forgetBrowserKeys();
		down.clear();
		for (const g of [...grabs]) endGrab(g, "blur");
	};
	window.addEventListener("blur", onWindowBlur);
	
	
	
	if (clipboard) {
		const hooks = clipboard;
		on("paste", (ev) => {
			if (document.activeElement !== sink) return;
			ev.preventDefault();
			hooks.paste(ev.clipboardData);
			releasePaste();
		});
		
		
		
		const copy = (ev) => {
			if (document.activeElement !== sink) return;
			ev.preventDefault();
			hooks.copy(ev.clipboardData);
		};
		on("copy", copy);
		on("cut", copy);
	}
	
	
	
	sink.addEventListener("compositionupdate", (ev) => {
		if (!active) return;
		const conn = active.conn, text = ev.data || "";
		later(() => engine.textInputPreedit(conn, text));
	});
	sink.addEventListener("compositionend", (ev) => {
		if (active) {
			const conn = active.conn, text = ev.data;
			later(() => {
				if (text) engine.textInputCommit(conn, text);
				else engine.textInputPreedit(conn, "");
			});
		}
		sink.textContent = "";
	});
	
	const target = (ev) => grabs.size ? null : view.surfaceOf(ev.target);
	
	
	
	
	
	
	
	
	
	
	let captured = null;
	
	
	const letGo = new WeakSet();
	function release() {
		const c = captured;
		captured = null;
		if (!c) return;
		try {
			if (c.el.hasPointerCapture(c.id)) {
				letGo.add(c.el);
				c.el.releasePointerCapture(c.id);
			}
		} catch {}
	}
	const down = new Map();
	const grabs = new Set();
	const swallow = new WeakSet();
	let lastPressed = -1;
	let lastAt = {
		x: 0,
		y: 0
	};
	let hovered = 0;
	function startGrab(pointerId, options = {}) {
		const at = pointerId < 0 ? lastAt : down.get(pointerId);
		const g = {
			pointerId,
			active: !!at,
			x: at ? at.x : 0,
			y: at ? at.y : 0,
			onEnd: options.onEnd
		};
		const handle = {
			pointerId,
			get active() {
				return g.active;
			},
			end: () => endGrab(g, "end")
		};
		if (!g.active) return handle;
		
		
		const left = new Set([captured?.conn, hovered]);
		g.ignore = captured?.el;
		release();
		for (const conn of left) if (conn) engine.pointerLeave(conn);
		hovered = 0;
		grabs.add(g);
		return handle;
	}
	function endGrab(g, reason, ev) {
		if (!g.active) return;
		g.active = false;
		grabs.delete(g);
		if (ev) {
			g.x = ev.clientX;
			g.y = ev.clientY;
		}
		try {
			g.onEnd?.(reason, ev);
		} finally {
			
			
			if (!grabs.size && !locked) {
				const t = view.surfaceAt(g.x, g.y);
				if (t) {
					engine.pointerEnter(t.conn, t.surface, t.x, t.y);
					hovered = t.conn;
				}
			}
		}
	}
	const grabsOf = (id) => [...grabs].filter((g) => g.pointerId === id);
	on("pointerdown", (ev) => {
		down.set(ev.pointerId, {
			x: ev.clientX,
			y: ev.clientY
		});
		lastPressed = ev.pointerId;
		lastAt = {
			x: ev.clientX,
			y: ev.clientY
		};
	}, true);
	on("pointermove", (ev) => {
		lastAt = {
			x: ev.clientX,
			y: ev.clientY
		};
		for (const g of grabs) if (g.pointerId === ev.pointerId || g.pointerId < 0) {
			g.x = ev.clientX;
			g.y = ev.clientY;
		}
		if (ev.buttons !== 0) {
			if (down.has(ev.pointerId)) down.set(ev.pointerId, {
				x: ev.clientX,
				y: ev.clientY
			});
			return;
		}
		
		down.delete(ev.pointerId);
		for (const g of grabsOf(ev.pointerId)) endGrab(g, "release", ev);
	}, true);
	on("pointerup", (ev) => {
		down.delete(ev.pointerId);
		const ending = grabsOf(ev.pointerId);
		if (ending.length) swallow.add(ev);
		for (const g of ending) endGrab(g, "release", ev);
	}, true);
	on("pointercancel", (ev) => {
		down.delete(ev.pointerId);
		for (const g of grabsOf(ev.pointerId)) endGrab(g, "cancel", ev);
	}, true);
	on("lostpointercapture", (ev) => {
		const el = ev.target;
		if (letGo.has(el)) {
			letGo.delete(el);
			return;
		}
		for (const g of grabsOf(ev.pointerId)) {
			if (g.ignore === el) g.ignore = undefined;
			else endGrab(g, "capture", ev);
		}
	}, true);
	
	let suppressing = null;
	function suppress(on) {
		if (!on) {
			suppressing?.end();
			suppressing = null;
		} else if (!suppressing?.active) {
			suppressing = startGrab(down.has(lastPressed) ? lastPressed : -1);
		}
	}
	const local = (ev) => {
		const r = ev.target.getBoundingClientRect();
		return [ev.clientX - r.left, ev.clientY - r.top];
	};
	
	
	
	
	
	
	
	
	
	
	
	
	let lockWant = null;
	let locked = null;
	let rawMovement = true;
	function requestLock() {
		const want = lockWant;
		const el = want && view.hitTarget(want.conn, want.surface);
		if (!want || !el || typeof el.requestPointerLock !== "function") return;
		let p;
		try {
			p = el.requestPointerLock(...rawMovement ? [{ unadjustedMovement: true }] : []);
		} catch {
			return;
		}
		if (p && typeof p.then === "function") {
			p.catch((e) => {
				
				
				if (e && e.name === "NotSupportedError" && rawMovement) {
					rawMovement = false;
					if (lockWant === want) requestLock();
				}
			});
		}
	}
	
	function releaseLock() {
		const ours = view.surfaceOf(document.pointerLockElement);
		locked = null;
		if (ours) document.exitPointerLock();
	}
	on("pointerlockchange", () => {
		const s = view.surfaceOf(document.pointerLockElement);
		const want = lockWant;
		if (s && want && s.conn === want.conn && s.surface === want.surface) {
			if (!locked) {
				locked = want;
				engine.pointerLockGranted(want.conn, want.surface);
			}
			return;
		}
		if (locked) {
			const lost = locked;
			locked = null;
			engine.pointerLockLost(lost.conn);
		}
		
		if (s) document.exitPointerLock();
	});
	
	on("pointerover", (ev) => {
		const s = locked ? null : target(ev);
		if (!s) return;
		const [x, y] = local(ev);
		engine.pointerEnter(s.conn, s.surface, x, y);
		hovered = s.conn;
	});
	on("pointerout", (ev) => {
		const s = locked ? null : target(ev);
		if (!s) return;
		engine.pointerLeave(s.conn);
		if (hovered === s.conn) hovered = 0;
	});
	
	
	
	on("pointermove", (ev) => {
		const s = target(ev);
		if (!s) return;
		const [x, y] = local(ev);
		engine.pointerMotion(s.conn, now(), x, y, {
			dx: ev.movementX || 0,
			dy: ev.movementY || 0,
			time: ev.timeStamp * 1e3
		});
	});
	on("pointerdown", (ev) => {
		readLocks(ev);
		if (clipboard && !container.contains(ev.target) && !view.surfaceOf(ev.target)) clipboard.outside();
		
		
		const s = target(ev);
		if (!s) return;
		
		
		
		const root = view.surfaceOf(view.canvas(s.conn, s.root));
		if (autoFocus && root && root.role === ROLE_TOPLEVEL) focus(s.conn, s.root);
		clipboard?.gesture();
		const btn = BTN[ev.button];
		if (btn !== undefined) engine.pointerButton(s.conn, now(), btn, true);
		ev.preventDefault();
		const el = ev.target;
		if (captured && !captured.el.isConnected) captured = null;
		if (!captured && typeof el.setPointerCapture === "function") {
			try {
				el.setPointerCapture(ev.pointerId);
				captured = {
					el,
					id: ev.pointerId,
					conn: s.conn,
					surface: s.surface
				};
			} catch {}
		}
		
		
		if (lockWant && !locked && lockWant.conn === s.conn && lockWant.surface === s.surface) requestLock();
	});
	
	
	on("lostpointercapture", (ev) => {
		if (captured && ev.pointerId === captured.id) captured = null;
	});
	on("pointerup", (ev) => {
		const s = swallow.has(ev) ? null : target(ev);
		if (!s) return;
		const btn = BTN[ev.button];
		if (btn !== undefined) engine.pointerButton(s.conn, now(), btn, false);
		ev.preventDefault();
	});
	on("contextmenu", (ev) => {
		if (view.surfaceOf(ev.target)) ev.preventDefault();
	});
	on("wheel", (ev) => {
		const s = target(ev);
		if (!s) return;
		
		
		
		
		const mult = ev.deltaMode === 1 ? 40 : ev.deltaMode === 2 ? 120 : 1;
		const t = now();
		const axis = (n, delta) => {
			let v120 = Math.round(delta * mult);
			if (v120 === 0) v120 = delta > 0 ? 1 : -1;
			engine.pointerAxis(s.conn, t, n, v120 / 12, v120);
		};
		if (ev.deltaY) axis(0, ev.deltaY);
		if (ev.deltaX) axis(1, ev.deltaX);
		ev.preventDefault();
	}, { passive: false });
	function handle(ev) {
		switch (ev.type) {
			case "pointer-lock":
				if (ev.surface) {
					if (locked && (locked.conn !== ev.conn || locked.surface !== ev.surface)) releaseLock();
					lockWant = {
						conn: ev.conn,
						surface: ev.surface
					};
					if (!locked && activation()?.isActive !== false) requestLock();
				} else if (lockWant && lockWant.conn === ev.conn) {
					lockWant = null;
					releaseLock();
				}
				break;
			case "commit":
				
				if (ev.role === ROLE_POPUP && captured && captured.conn === ev.conn && captured.surface !== ev.surface) release();
				break;
			case "destroy":
				forget((a) => a.conn === ev.conn && a.surface === ev.surface);
				break;
			
			
			
			case "minimize":
				if (!ev.minimized) break;
				if (captured && captured.conn === ev.conn && view.surfaceOf(captured.el)?.root === ev.surface) release();
				forget((a) => a.conn === ev.conn && a.surface === ev.surface, true);
				break;
			
			
			case "surface":
				if (ev.role !== ROLE_TOPLEVEL) forget((a) => a.conn === ev.conn && a.surface === ev.surface, true);
				break;
			case "disconnect":
				textInput.delete(ev.conn);
				if (hovered === ev.conn) hovered = 0;
				forget((a) => a.conn === ev.conn);
				if (lockWant && lockWant.conn === ev.conn) {
					lockWant = null;
					releaseLock();
				}
				break;
			case "text-input": {
				if (ev.active) textInput.add(ev.conn);
				else textInput.delete(ev.conn);
				updateInputMode();
				
				
				if (!ev.active || !active || active.conn !== ev.conn) break;
				const canvas = view.canvas(active.conn, active.surface);
				if (canvas && (ev.width > 0 || ev.height > 0)) {
					const r = canvas.getBoundingClientRect();
					sink.style.left = `${r.left + ev.x}px`;
					sink.style.top = `${r.top + ev.y}px`;
					sink.style.height = `${Math.max(1, ev.height)}px`;
				}
				break;
			}
		}
	}
	return {
		handle,
		autoFocus,
		focus,
		blur,
		focused: isActive,
		
		
		
		grab: startGrab,
		suppress: (on) => suppress(!!on),
		
		
		dispose() {
			for (const [type, fn, opts] of listening.splice(0)) document.removeEventListener(type, fn, opts);
			window.removeEventListener("blur", onWindowBlur);
			pressed.clear();
			forgetBrowserKeys();
			for (const g of grabs) g.active = false;
			grabs.clear();
			down.clear();
			release();
			lockWant = null;
			if (locked) releaseLock();
			clearTimeout(pasteTimer);
			pasteQueue = null;
			active = null;
			sink.remove();
		}
	};
}
