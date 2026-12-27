# Previsión AEMET (horaria)

Tarjeta de Lovelace para Home Assistant que muestra la **previsión horaria
de la integración AEMET nativa** en una tira horizontal deslizable.

[![HACS Default](https://img.shields.io/badge/HACS-Custom-41BDF5.svg?style=for-the-badge)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Tarrerator&repository=ha-aemet-card&category=plugin)
[![Version](https://img.shields.io/github/v/release/Tarrerator/ha-aemet-card?style=for-the-badge&color=brightgreen)](https://github.com/Tarrerator/ha-aemet-card/releases)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)
[![Home Assistant](https://img.shields.io/badge/Home%20Assistant-2024.1%2B-41BDF5.svg?style=for-the-badge&logo=homeassistant)](https://www.home-assistant.io/)

[![Open your Home Assistant instance and open a repository inside the Home Assistant Community Store.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Tarrerator&repository=ha-aemet-card&category=plugin)

![Tarjeta Previsión AEMET: tira horizontal con una celda por hora, iconos coloreados y chips de métricas](images/aemet-horaria-card.png)

## Qué hace

- **Tira horizontal deslizable** con una celda por hora: icono meteorológico,
  temperatura, probabilidad de lluvia y viento.
- **Etiquetas de día** (Hoy, Mañana, Pasado mañana) sobre la primera celda de
  cada día.
- **Hora actual resaltada** con fondo y borde del color primario.
- **Cabecera** con la condición actual, temperatura y chips de humedad,
  viento, presión y sensación térmica.
- **Iconos coloreados** por condición meteorológica y con tono de intensidad
  para lluvia, viento y humedad.
- **Sin clave API ni peticiones externas**: se suscribe al flujo websocket
  `weather/subscribe_forecast` de la integración AEMET nativa de Home
  Assistant.

## Requisitos

- Home Assistant **2024.1 o superior**.
- Integración **[AEMET](https://www.home-assistant.io/integrations/aemet/)**
  instalada y configurada (crea la entidad `weather.aemet` o similar).

La tarjeta lee la previsión horaria directamente de la integración AEMET
nativa; no necesita clave API ni consultas externas.

## Instalación

### HACS (recomendado)

1. HACS → **Panel de control** → menú ⋮ →
   **Repositorios personalizados**.
2. Añade `https://github.com/Tarrerator/ha-aemet-card` con categoría
   *Panel de control* (plugin).
3. Instala **Previsión AEMET (horaria)**. HACS registra el recurso
   automáticamente, no hace falta añadirlo a mano.
4. Añade la tarjeta a tu dashboard con el editor visual o en YAML:

```yaml
type: custom:aemet-horaria-card
entity: weather.aemet
hours: 24
```

### Manual

1. Descarga `dist/aemet-horaria-card.js` de la
   [última release](https://github.com/Tarrerator/ha-aemet-card/releases).
2. Cópialo a `<config>/www/community/ha-aemet-card/aemet-horaria-card.js`.
3. Regístralo como recurso en **Ajustes → Dashboards → Recursos de
   Lovelace**:
   - URL: `/local/community/ha-aemet-card/aemet-horaria-card.js`
   - Tipo: *Módulo de JavaScript*.

## Configuración

| Opción  | Tipo   | Defecto          | Descripción                          |
|---------|--------|------------------|--------------------------------------|
| `entity`| string | `weather.aemet`  | Entidad meteorológica de AEMET       |
| `hours` | number | `24`             | Horas de previsión a mostrar (máx. 48) |
| `title` | string | —                | Título opcional de la tarjeta        |

## Enlaces

- [Integración AEMET en Home Assistant](https://www.home-assistant.io/integrations/aemet/)
- [AEMET OpenData](https://opendata.aemet.es/)
- [ha-pvpc-card](https://github.com/Tarrerator/ha-pvpc-card) — tarjeta
  hermana para el precio PVPC de la electricidad.

## Licencia

MIT. Ver [LICENSE](LICENSE).
