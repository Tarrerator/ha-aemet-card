/* aemet-horaria-card v2.1 — panel "Dani beta"
   Previsión horaria de la integración AEMET nativa de Home Assistant.
   Datos: suscripción websocket "weather/subscribe_forecast" (forecast_type: hourly),
   sin clave API ni peticiones externas. La tarjeta se suscribe/desuscribe sola.
   v2.0: tira horizontal deslizable (una celda por hora), etiqueta de día sobre la
   primera hora de cada día, hora actual resaltada, cabecera con chips.
   v2.1: tamaño real de iconos vía --mdc-icon-size (ha-icon no redimensiona su
   glifo con width/height; el svg interno usa --mdc-icon-size, 24px por defecto),
   iconos coloreados por condición y con tono de intensidad para lluvia, viento
   y humedad; más espacio entre icono y texto en chips y celdas. */

const CONDITION_ES = {
  "clear-night": "Despejado",
  "cloudy": "Nublado",
  "exceptional": "Excepcional",
  "fog": "Niebla",
  "hail": "Granizo",
  "lightning": "Tormenta",
  "lightning-rainy": "Tormenta con lluvia",
  "partlycloudy": "Parcialmente nublado",
  "pouring": "Lluvia intensa",
  "rainy": "Lluvia",
  "snowy": "Nieve",
  "snowy-rainy": "Lluvia con nieve",
  "sunny": "Soleado",
  "windy": "Ventoso",
  "windy-variant": "Ventoso",
};

const CONDITION_ICON = {
  "clear-night": "mdi:weather-night",
  "cloudy": "mdi:weather-cloudy",
  "exceptional": "mdi:alert-circle-outline",
  "fog": "mdi:weather-fog",
  "hail": "mdi:weather-hail",
  "lightning": "mdi:weather-lightning",
  "lightning-rainy": "mdi:weather-lightning-rainy",
  "partlycloudy": "mdi:weather-partly-cloudy",
  "pouring": "mdi:weather-pouring",
  "rainy": "mdi:weather-rainy",
  "snowy": "mdi:weather-snowy",
  "snowy-rainy": "mdi:weather-snowy-rainy",
  "sunny": "mdi:weather-sunny",
  "windy": "mdi:weather-windy",
  "windy-variant": "mdi:weather-windy-variant",
};

const CONDITION_COLOR = {
  "clear-night": "#7986cb",
  "cloudy": "#90a4ae",
  "exceptional": "#ef5350",
  "fog": "#b0bec5",
  "hail": "#7e57c2",
  "lightning": "#ffb300",
  "lightning-rainy": "#29b6f6",
  "partlycloudy": "#fbc02d",
  "pouring": "#0288d1",
  "rainy": "#4fc3f7",
  "snowy": "#81d4fa",
  "snowy-rainy": "#81d4fa",
  "sunny": "#fdd835",
  "windy": "#78909c",
  "windy-variant": "#78909c",
};

// Tono de intensidad (0..null) para iconos de métricas.
function rainColor(p) {
  if (p == null || p <= 0) return null;
  if (p < 25) return "#81d4fa";
  if (p < 50) return "#4fc3f7";
  if (p < 75) return "#29b6f6";
  return "#0288d1";
}

function windColor(v) {
  if (v == null) return null;
  if (v < 10) return "#66bb6a";
  if (v < 20) return "#ffca28";
  if (v < 30) return "#ffa726";
  return "#ef5350";
}

function humidityColor(h) {
  if (h == null) return null;
  if (h < 30) return "#81d4fa";
  if (h < 60) return "#4fc3f7";
  if (h < 80) return "#29b6f6";
  return "#0288d1";
}

function colorAttr(c) {
  return c ? ` style="color:${c}"` : "";
}

class AemetHorariaCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = { hours: 24 };
    this._hass = null;
    this._forecast = null;
    this._fetchedAt = null;
    this._error = null;
    this._unsub = null;
    this._subscribedEntity = null;
    this._lastKey = "";
  }

  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error("aemet-horaria-card: falta la entidad (entity)");
    }
    this._config = Object.assign({ hours: 24 }, config);
    this._forecast = null;
    this._fetchedAt = null;
    this._error = null;
    this._lastKey = "";
    this._maybeSubscribe();
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._maybeSubscribe();
    this._render();
  }

  connectedCallback() {
    this._maybeSubscribe();
    this._render();
  }

  disconnectedCallback() {
    if (this._unsub) {
      try { this._unsub(); } catch (e) { /* ya cerrada */ }
      this._unsub = null;
    }
    this._subscribedEntity = null;
  }

  _maybeSubscribe() {
    if (!this._hass || !this._hass.connection || !this._hass.states) return;
    const entityId = this._config.entity;
    const stateObj = this._hass.states[entityId];
    if (!stateObj) return; // la entidad aún no está cargada; se reintentará en el próximo set hass

    if (this._subscribedEntity === entityId) return; // ya suscrita a esta entidad

    if (this._subscribedEntity) {
      // cambio de entidad: cerrar la suscripción anterior
      try { if (this._unsub) this._unsub(); } catch (e) { /* ignora */ }
      this._unsub = null;
      this._subscribedEntity = null;
      this._forecast = null;
    }

    const features = stateObj.attributes.supported_features || 0;
    if (!(features & 2)) { // 2 = WeatherEntityFeature.FORECAST_HOURLY
      this._error = "La entidad no admite previsión horaria";
      this._render();
      return;
    }

    this._error = null;
    this._subscribedEntity = entityId;
    Promise.resolve(
      this._hass.connection.subscribeMessage(
        (event) => {
          if (event && Array.isArray(event.forecast)) {
            this._forecast = event.forecast;
            this._fetchedAt = new Date();
            this._error = null;
          } else if (event && event.forecast === null) {
            this._error = "AEMET no devolvió previsión horaria";
          }
          this._render();
        },
        { type: "weather/subscribe_forecast", forecast_type: "hourly", entity_id: entityId }
      )
    ).then(
      (unsub) => {
        if (this._subscribedEntity === entityId) this._unsub = unsub;
        else { try { if (unsub) unsub(); } catch (e) { /* ignora */ } }
      },
      (err) => {
        this._error = "No se pudo suscribir a la previsión";
        this._subscribedEntity = null;
        this._render();
      }
    );
  }

  getCardSize() {
    return 5;
  }

  static getConfigElement() {
    // Devuelve un elemento con la interfaz que HA espera: setConfig(), hass setter, etc.
    // El editor visual de HA clona este elemento y llama a setConfig con la config actual.
    const el = document.createElement("div");
    el.setConfig = function (config) {
      this._config = config;
      this._updateInputs();
    };
    Object.defineProperty(el, "hass", {
      set(hass) {
        this._hass = hass;
        this._updateEntityPicker();
      },
      get() {
        return this._hass;
      },
    });
    el._config = {};
    el._hass = null;

    el.innerHTML = `
      <div style="display: flex; flex-direction: column; gap: 12px; padding: 16px;">
        <div>
          <label style="display: block; margin-bottom: 4px; font-weight: 500;">Entidad de clima</label>
          <select class="entity-select" style="width: 100%; padding: 8px; border: 1px solid var(--divider-color); border-radius: 4px; background: var(--card-background-color, #fff); color: var(--primary-text-color, #212121);">
            <option value="">Cargando entidades…</option>
          </select>
        </div>
        <div>
          <label style="display: block; margin-bottom: 4px; font-weight: 500;">Horas a mostrar</label>
          <input type="number" class="hours-input" min="1" max="48" style="width: 100%; padding: 8px; border: 1px solid var(--divider-color); border-radius: 4px; background: var(--card-background-color, #fff); color: var(--primary-text-color, #212121); box-sizing: border-box;">
        </div>
        <div>
          <label style="display: block; margin-bottom: 4px; font-weight: 500;">Título personalizado (opcional)</label>
          <input type="text" class="title-input" placeholder="Previsión del tiempo" style="width: 100%; padding: 8px; border: 1px solid var(--divider-color); border-radius: 4px; background: var(--card-background-color, #fff); color: var(--primary-text-color, #212121); box-sizing: border-box;">
        </div>
        <div>
          <label style="display: block; margin-bottom: 4px; font-weight: 500;">Localidad (opcional)</label>
          <input type="text" class="location-input" list="location-list" placeholder="Madrid" autocomplete="off" style="width: 100%; padding: 8px; border: 1px solid var(--divider-color); border-radius: 4px; background: var(--card-background-color, #fff); color: var(--primary-text-color, #212121); box-sizing: border-box;">
          <datalist id="location-list"></datalist>
          <div style="font-size: 11px; color: var(--secondary-text-color, #6b6b6b); margin-top: 4px;">
            Escribe para ver sugerencias. Si la entidad es weather.aemet_*, se suggested automatically.
          </div>
        </div>
      </div>
    `;

    el._updateInputs = function () {
      const cfg = this._config || {};
      const sel = this.querySelector(".entity-select");
      const hours = this.querySelector(".hours-input");
      const title = this.querySelector(".title-input");
      const location = this.querySelector(".location-input");
      if (sel) sel.value = cfg.entity || "";
      if (hours) hours.value = cfg.hours || 24;
      if (title) title.value = cfg.title || "";
      if (location) location.value = cfg.location || "";
      // Actualizar sugerencias de localidad basadas en la entidad seleccionada
      this._updateLocationSuggestions();
    };

    el._updateEntityPicker = function () {
      const sel = this.querySelector(".entity-select");
      if (!sel || !this._hass) return;
      const weatherEntities = Object.keys(this._hass.states)
        .filter((id) => id.startsWith("weather."))
        .sort();
      sel.innerHTML =
        '<option value="">Selecciona una entidad…</option>' +
        weatherEntities
          .map((id) => `<option value="${id}">${id}</option>`)
          .join("");
      if (this._config && this._config.entity) sel.value = this._config.entity;
      // Actualizar sugerencias cuando cambia la entidad
      this._updateLocationSuggestions();
    };

    el._updateLocationSuggestions = function () {
      const datalist = this.querySelector("#location-list");
      const sel = this.querySelector(".entity-select");
      if (!datalist || !sel || !this._hass) return;

      const entityId = sel.value;
      let suggestions = [];

      // Si la entidad es weather.aemet_*, extraer el nombre de la localidad
      if (entityId && entityId.startsWith("weather.aemet_")) {
        const parts = entityId.split("_");
        if (parts.length > 2) {
          // weather.aemet_madrid -> Madrid
          const locationName = parts.slice(2).join(" ");
          suggestions.push(this._cap(locationName));
        }
      }

      // Siempre sugerir algunas localidades comunes de España
      const commonLocations = [
        "Madrid", "Barcelona", "Valencia", "Sevilla", "Zaragoza",
        "Málaga", "Murcia", "Palma", "Bilbao", "Alicante",
        "Córdoba", "Valladolid", "Vigo", "Gijón", "L'Hospitalet",
        "Granada", "Elche", "Ourense", "A Coruña", "Almería"
      ];
      suggestions = [...new Set([...suggestions, ...commonLocations])];

      datalist.innerHTML = suggestions
        .map((loc) => `<option value="${loc}">`)
        .join("");
    };

    // Sync inputs -> config
    const syncToConfig = (input, key, parse) => {
      input.addEventListener("input", () => {
        if (!this._config) this._config = {};
        this._config[key] = parse ? parse(input.value) : input.value;
        // Notificar a HA que la config cambió (si el editor lo soporta)
        if (this._hass && this._hass.connection) {
          // HA no expone un evento estándar para esto; el editor visual
          // normalmente escucha cambios en los elementos con .value
        }
      });
    };

    const sel = el.querySelector(".entity-select");
    const hours = el.querySelector(".hours-input");
    const title = el.querySelector(".title-input");
    const location = el.querySelector(".location-input");

    if (sel) {
      sel.addEventListener("change", () => {
        if (!el._config) el._config = {};
        el._config.entity = sel.value;
        el._updateLocationSuggestions();
      });
    }
    if (hours) syncToConfig(hours, "hours", parseInt);
    if (title) syncToConfig(title, "title", null);
    if (location) syncToConfig(location, "location", null);

    return el;
  }

  _cap(s) {
    return s.charAt(0).toLocaleUpperCase("es-ES") + s.slice(1);
  }

  static getStubConfig() {
    return { type: "custom:aemet-horaria-card", entity: "weather.aemet", hours: 24 };
  }

  _fmtHour(d) {
    return d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  }

  _tempUnit(cfg, stateObj) {
    // Si la config fuerza una unidad, úsala; si no, usa la de la entidad o °C por defecto
    if (cfg.temp_unit === "F") return "°F";
    if (cfg.temp_unit === "C") return "°C";
    return (stateObj && stateObj.attributes && stateObj.attributes.temperature_unit) || "°C";
  }

  _convertTemp(celsius, unit) {
    if (unit === "°F") {
      return Math.round(celsius * 9 / 5 + 32);
    }
    return Math.round(celsius);
  }

  _cap(s) {
    return s.charAt(0).toLocaleUpperCase("es-ES") + s.slice(1);
  }

  _dayLabel(date, now) {
    const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    const dn = new Date(date); dn.setHours(0, 0, 0, 0);
    const diff = Math.round((dn.getTime() - d0.getTime()) / 86400000);
    if (diff === 0) return "Hoy";
    if (diff === 1) return "Mañana";
    if (diff === 2) return "Pasado mañana";
    return this._cap(date.toLocaleDateString("es-ES", { weekday: "short", day: "numeric" }));
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) return;
    const hass = this._hass;
    if (!hass) return; // aún no hay hass; se pintará en el próximo set hass
    const cfg = this._config;
    const stateObj = hass && hass.states ? hass.states[cfg.entity] : null;

    // Clave de render: evita reconstruir el DOM en cada set hass sin cambios.
    // Incluye una huella del dato (1ª hora) y el bucket horario para que el
    // resaltado de "ahora" y los datos refrescados se repinten a su tiempo.
    const fp =
      this._forecast && this._forecast.length
        ? this._forecast[0].datetime + "/" + this._forecast[0].temperature
        : "0";
    const key = [
      cfg.entity,
      stateObj ? stateObj.state : "-",
      stateObj ? stateObj.attributes.temperature : "-",
      this._forecast ? this._forecast.length : 0,
      fp,
      Math.floor(Date.now() / 3600000),
      this._error || "",
      cfg.title || "",
      cfg.location || "",
    ].join("|");
    if (key === this._lastKey) return;
    this._lastKey = key;

    // Conserva el desplazamiento horizontal entre repintados.
    const oldStrip = root.querySelector(".strip");
    const scrollLeft = oldStrip ? oldStrip.scrollLeft : 0;

    let html = "";

    if (!stateObj) {
      html = `<div class="card"><div class="err">Entidad <code>${cfg.entity}</code> no disponible</div></div>`;
    } else if (this._error) {
      html = `<div class="card"><div class="err">${this._error}</div></div>`;
    } else {
      const attrs = stateObj.attributes || {};
      const unit = this._tempUnit(cfg, stateObj);
      const cond = CONDITION_ES[stateObj.state] || stateObj.state;
      const condIcon = CONDITION_ICON[stateObj.state] || "mdi:weather-partly-cloudy";
      const condColor = CONDITION_COLOR[stateObj.state] || null;
      const title = cfg.title
        ? `<div class="title">${cfg.title}${cfg.location ? ` · ${cfg.location}` : ""}</div>`
        : cfg.location
        ? `<div class="title">Previsión del tiempo · ${cfg.location}</div>`
        : `<div class="title">Previsión del tiempo</div>`;

      // Cabecera: condición actual + chips de métricas con icono coloreado
      let chips = "";
      if (attrs.humidity != null) {
        chips += `<span class="chip" title="Humedad"><ha-icon icon="mdi:water-percent"${colorAttr(humidityColor(attrs.humidity))}></ha-icon>${Math.round(attrs.humidity)}%</span>`;
      }
      if (attrs.wind_speed != null) {
        chips += `<span class="chip" title="Viento"><ha-icon icon="mdi:weather-windy"${colorAttr(windColor(attrs.wind_speed))}></ha-icon>${Math.round(attrs.wind_speed)} km/h</span>`;
      }
      if (attrs.pressure != null) {
        chips += `<span class="chip" title="Presión"><ha-icon icon="mdi:gauge" style="color:#26a69a"></ha-icon>${Math.round(attrs.pressure)} hPa</span>`;
      }
      if (attrs.apparent_temperature != null) {
        const apparent = this._convertTemp(attrs.apparent_temperature, unit);
        chips += `<span class="chip" title="Sensación térmica"><ha-icon icon="mdi:thermometer" style="color:#ff8a65"></ha-icon>sens. ${apparent}${unit}</span>`;
      }

      let body = "";
      if (!this._forecast || !this._forecast.length) {
        body = `<div class="err">Esperando datos de previsión…</div>`;
      } else {
        const now = Date.now();
        const hours = Math.max(1, parseInt(cfg.hours, 10) || 24);
        const entries = this._forecast
          .map((f) => Object.assign({}, f, { dt: new Date(f.datetime) }))
          .filter((f) => !isNaN(f.dt) && f.dt.getTime() >= now - 3600000)
          .slice(0, hours);

        // Agrupar por día local
        const groups = [];
        for (const e of entries) {
          const k = e.dt.toDateString();
          let g = groups[groups.length - 1];
          if (!g || g.key !== k) {
            g = { key: k, date: e.dt, rows: [] };
            groups.push(g);
          }
          g.rows.push(e);
        }

        let firstGroup = true;
        for (const g of groups) {
          if (!firstGroup) body += `<div class="day-gap"></div>`;
          firstGroup = false;
          const label = this._dayLabel(g.date, new Date());
          for (let i = 0; i < g.rows.length; i++) {
            const e = g.rows[i];
            const isNow = e.dt.getTime() <= now && now < e.dt.getTime() + 3600000;
            const icon = CONDITION_ICON[e.condition] || "mdi:weather-partly-cloudy";
            const iconColor = CONDITION_COLOR[e.condition] || null;
            const temp = e.temperature != null ? `${Math.round(e.temperature)}°` : "–";
            const hour = String(e.dt.getHours()).padStart(2, "0");

            let rain;
            if (e.precipitation_probability != null) {
              const p = Math.round(e.precipitation_probability);
              rain = `<span class="rain${p === 0 ? " zero" : ""}" title="Probabilidad de lluvia"><ha-icon icon="mdi:water"${colorAttr(rainColor(p))}></ha-icon>${p}%</span>`;
            } else if (e.precipitation != null) {
              const mm = Math.round(e.precipitation * 10) / 10;
              rain = `<span class="rain${mm > 0 ? "" : " zero"}" title="Precipitación"><ha-icon icon="mdi:weather-rainy"${colorAttr(mm > 0 ? "#29b6f6" : null)}></ha-icon>${mm} mm</span>`;
            } else {
              rain = `<span class="rain zero" title="Sin dato de lluvia"><ha-icon icon="mdi:water"></ha-icon>–</span>`;
            }

            const wind = e.wind_speed != null
              ? `<span class="wind" title="Viento (km/h)"><ha-icon icon="mdi:weather-windy"${colorAttr(windColor(e.wind_speed))}></ha-icon>${Math.round(e.wind_speed)}</span>`
              : `<span class="wind zero" title="Sin dato de viento"><ha-icon icon="mdi:weather-windy"></ha-icon>–</span>`;

            // La primera celda de cada día lleva la etiqueta de día (Hoy, Mañana, etc.)
            // Solo la primera celda de TODO el strip lleva la clase sticky-cap para que
            // la etiqueta se quede fija a la izquierda al hacer scroll.
            const capClass = i === 0 && body.length === 0 ? "cap sticky-cap" : "cap";
            const cellTemp = e.temperature != null ? `${this._convertTemp(e.temperature, unit)}${unit}` : "–";
            body += `<div class="cell${isNow ? " now" : ""}">` +
              `<span class="${capClass}">${i === 0 ? label : ""}</span>` +
              `<span class="t">${hour}</span>` +
              `<ha-icon class="wx" icon="${icon}" title="${CONDITION_ES[e.condition] || e.condition}"${colorAttr(iconColor)}></ha-icon>` +
              `<span class="temp">${cellTemp}</span>` +
              rain + wind +
              `</div>`;
          }
        }
      }

      const updated = this._fetchedAt
        ? `<div class="foot">Datos: AEMET OpenData · actualizado ${this._fmtHour(this._fetchedAt)}</div>`
        : "";

      html =
        `<div class="card">` + title +
        `<div class="head">` +
          `<ha-icon class="head-icon" icon="${condIcon}"${colorAttr(condColor)}></ha-icon>` +
          `<div class="head-text">` +
            `<div class="temp-big">${this._convertTemp(attrs.temperature, unit)}${unit} <span class="cond">${cond}</span></div>` +
            `<div class="stats">${chips}</div>` +
          `</div>` +
        `</div>` +
        `<div class="strip-wrap">` +
          `<div class="strip">${body}</div>` +
        `</div>` +
        updated +
        `</div>`;
    }

    root.innerHTML =
      `<style>` + CSS + `</style>` + html;

    const newStrip = root.querySelector(".strip");
    if (newStrip && scrollLeft) newStrip.scrollLeft = scrollLeft;

    // Drag-to-scroll en la tira horaria
    this._setupDragScroll(newStrip);
  }

  _setupDragScroll(strip) {
    if (!strip || strip._dragSetup) return;
    strip._dragSetup = true;

    let isDown = false;
    let startX;
    let scrollLeft;

    strip.addEventListener("mousedown", (e) => {
      isDown = true;
      strip.classList.add("dragging");
      startX = e.pageX - strip.offsetLeft;
      scrollLeft = strip.scrollLeft;
    });

    strip.addEventListener("mouseleave", () => {
      isDown = false;
      strip.classList.remove("dragging");
    });

    strip.addEventListener("mouseup", () => {
      isDown = false;
      strip.classList.remove("dragging");
    });

    strip.addEventListener("mousemove", (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - strip.offsetLeft;
      const walk = (x - startX) * 1.5;
      strip.scrollLeft = scrollLeft - walk;
    });

    // Touch support for mobile
    let touchStartX;
    let touchScrollLeft;

    strip.addEventListener("touchstart", (e) => {
      touchStartX = e.touches[0].pageX;
      touchScrollLeft = strip.scrollLeft;
    });

    strip.addEventListener("touchmove", (e) => {
      if (!touchStartX) return;
      const x = e.touches[0].pageX;
      const walk = (x - touchStartX) * 1.2;
      strip.scrollLeft = touchScrollLeft - walk;
    });

    strip.addEventListener("touchend", () => {
      touchStartX = null;
    });
  }
}

const CSS = `
:host { display: block; }
.card {
  background: var(--card-background-color, #ffffff);
  color: var(--primary-text-color, #212121);
  border-radius: 16px;
  padding: 16px 14px 12px;
  font-family: inherit;
  box-sizing: border-box;
}
.title {
  font-size: 15px;
  font-weight: 600;
  margin: 0 2px 10px;
  color: var(--primary-text-color, #212121);
}
.head {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 2px 4px 12px;
}
/* El glifo de ha-icon lo dimensiona ha-svg-icon con --mdc-icon-size (24px por
   defecto). Sin esta variable, width/height en el host NO reducen el svg y este
   desborda la caja y se solapa con el texto. */
.head-icon { --mdc-icon-size: 52px; width: 52px; height: 52px; flex: none; }
.head-text { min-width: 0; }
.temp-big { font-size: 34px; font-weight: 700; line-height: 1.1; display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.cond { font-size: 15px; font-weight: 500; color: var(--secondary-text-color, #6b6b6b); }
.stats { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.chip {
  --mdc-icon-size: 16px;
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 11px; border-radius: 999px;
  background: var(--secondary-background-color, rgba(0, 0, 0, 0.05));
  font-size: 13px; line-height: 1.2; color: var(--secondary-text-color, #6b6b6b);
  white-space: nowrap;
}
.chip ha-icon { width: 16px; height: 16px; flex: none; }
.strip-wrap { position: relative; }
.strip-wrap::after {
  content: ""; position: absolute; top: 0; right: 0; bottom: 10px; width: 26px;
  pointer-events: none; border-radius: 0 12px 12px 0;
  background: linear-gradient(to right, transparent, var(--card-background-color, #ffffff));
}
.scroll-hint {
  position: absolute; top: 50%; right: 4px; transform: translateY(-50%);
  display: flex; align-items: center; gap: 1px;
  color: var(--secondary-text-color, #6b6b6b);
  opacity: 0.6; pointer-events: none; animation: pulse 2s ease-in-out infinite;
}
.scroll-hint .arrow { font-size: 14px; font-weight: bold; }
.scroll-hint .hand { font-size: 14px; }
@keyframes pulse {
  0%, 100% { opacity: 0.4; }
  50% { opacity: 0.8; }
}
.strip {
  display: flex; align-items: stretch; gap: 2px;
  overflow-x: auto; padding: 4px 2px 10px;
  scroll-snap-type: x proximity; -webkit-overflow-scrolling: touch;
  scrollbar-width: thin;
  cursor: grab;
  user-select: none;
}
.strip.dragging {
  cursor: grabbing;
  scroll-snap-type: none;
}
.strip.dragging * {
  pointer-events: none;
}
.cell {
  flex: none; width: 68px; scroll-snap-align: start;
  display: flex; flex-direction: column; align-items: center; gap: 4px;
  padding: 8px 4px 10px; border-radius: 12px;
}
.cell.now {
  background: color-mix(in srgb, var(--primary-color, #03a9f4) 14%, transparent);
  box-shadow: inset 0 0 0 1.5px var(--primary-color, #03a9f4);
}
.cap {
  height: 22px; font-size: 10px; font-weight: 700; letter-spacing: 0.03em;
  text-transform: uppercase; text-align: center; line-height: 1.1;
  color: var(--primary-color, #03a9f4);
}
.cap.sticky-cap {
  position: sticky;
  left: 0;
  background: var(--card-background-color, #ffffff);
  padding: 0 8px;
  z-index: 10;
  border-radius: 0 4px 4px 0;
  box-shadow: 2px 0 4px rgba(0, 0, 0, 0.1);
}
.cell .t { font-size: 12px; color: var(--secondary-text-color, #6b6b6b); font-variant-numeric: tabular-nums; }
.cell ha-icon.wx { --mdc-icon-size: 30px; width: 30px; height: 30px; flex: none; }
.cell .temp { font-size: 16px; font-weight: 700; }
.cell .rain, .cell .wind {
  --mdc-icon-size: 14px;
  display: inline-flex; align-items: center; gap: 4px; min-height: 16px;
  font-size: 11px; color: var(--secondary-text-color, #6b6b6b);
}
.cell .rain ha-icon, .cell .wind ha-icon { width: 14px; height: 14px; flex: none; }
.cell .rain.zero, .cell .wind.zero { opacity: 0.35; }
.day-gap { flex: none; width: 12px; }
.err { padding: 24px 12px; text-align: center; color: var(--secondary-text-color, #6b6b6b); font-size: 14px; }
.foot { margin-top: 4px; padding-top: 8px; border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12)); font-size: 11px; color: var(--secondary-text-color, #6b6b6b); text-align: right; }
`;

customElements.define("aemet-horaria-card", AemetHorariaCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "aemet-horaria-card",
  name: "Previsión AEMET (horaria)",
  description: "Previsión horaria de la integración AEMET nativa, en tira horizontal deslizable",
});