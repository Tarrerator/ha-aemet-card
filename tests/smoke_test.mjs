// Smoke test de la lógica pura de aemet-horaria-card (sin navegador).
// node tests/smoke_test.mjs
import fs from "node:fs";
import assert from "node:assert";

const src = fs.readFileSync(new URL("../src/aemet-horaria-card.js", import.meta.url), "utf8");

// Stub mínimo de DOM/HA para instanciar la tarjeta.
globalThis.customElements = { define() {}, get: () => undefined };
globalThis.window = { customCards: [], location: { pathname: "/" } };
globalThis.HTMLElement = class {
  constructor() {
    this._els = {};
    this.shadowRoot = {
      innerHTML: "",
      querySelector: () => null,
      getElementById: (id) => {
        if (!this._els[id]) {
          this._els[id] = {
            value: "", textContent: "", innerHTML: "", style: {},
            classList: { toggle() {}, add() {}, remove() {} },
            setAttribute() {}, addEventListener() {}, appendChild() {},
          };
        }
        return this._els[id];
      },
    };
  }
  attachShadow() { return this.shadowRoot; }
};

let Card;
eval(src + "\nglobalThis.__Card = AemetHorariaCard;");
Card = globalThis.__Card;

let fails = 0;
const check = (name, fn) => {
  try { fn(); console.log("ok  ", name); }
  catch (e) { fails++; console.log("FAIL", name, "-", e.message); }
};

const el = new Card();

// setConfig exige entity
check("setConfig sin entity lanza error", () => {
  assert.throws(() => el.setConfig({}), /falta la entidad/);
});

// Config válida no lanza y guarda entity/hours
check("setConfig válido acepta entity y hours", () => {
  const e2 = new Card();
  e2.setConfig({ type: "custom:aemet-horaria-card", entity: "weather.aemet", hours: 48 });
  assert.strictEqual(e2._config.entity, "weather.aemet");
  assert.strictEqual(e2._config.hours, 48);
});

// Stub por defecto
check("getStubConfig devuelve la forma esperada", () => {
  const stub = Card.getStubConfig();
  assert.strictEqual(stub.type, "custom:aemet-horaria-card");
  assert.strictEqual(stub.entity, "weather.aemet");
  assert.strictEqual(stub.hours, 24);
});

// getCardSize
check("getCardSize devuelve 5", () => {
  assert.strictEqual(el.getCardSize(), 5);
});

// set hass con entidad inexistente no peta
check("set hass con entidad inexistente no lanza", () => {
  const e2 = new Card();
  e2.setConfig({ entity: "weather.inexistente" });
  e2.hass = { states: {}, connection: null };
  e2.connectedCallback();
});

// Suscripción: features sin bit 2 -> error visible
check("entidad sin FORECAST_HOURLY marca error", () => {
  const e2 = new Card();
  e2.setConfig({ entity: "weather.aemet" });
  e2.hass = {
    states: { "weather.aemet": { state: "cloudy", attributes: { supported_features: 1 } } },
    connection: { subscribeMessage: () => Promise.resolve(() => {}) },
  };
  e2._maybeSubscribe();
  assert.strictEqual(typeof e2._error, "string");
  assert.match(e2._error, /no admite previsión horaria/);
});

// _dayLabel
check("_dayLabel: Hoy / Mañana / weekday", () => {
  const now = new Date("2026-12-27T12:00:00");
  const same = new Date("2026-12-27T15:00:00");
  const next = new Date("2026-12-28T09:00:00");
  const plus2 = new Date("2026-12-29T09:00:00");
  assert.strictEqual(el._dayLabel(same, now), "Hoy");
  assert.strictEqual(el._dayLabel(next, now), "Mañana");
  assert.strictEqual(el._dayLabel(plus2, now), "Pasado mañana");
});

// disconnectedCallback con suscripción pendiente no lanza
check("disconnectedCallback sin suscripción no lanza", () => {
  const e2 = new Card();
  e2.disconnectedCallback();
});

console.log(fails ? `\n${fails} fallo(s)` : "\nTodos los checks pasaron");
process.exit(fails ? 1 : 0);
