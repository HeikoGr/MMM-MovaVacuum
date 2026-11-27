/* MMM-MovaVacuum – node_helper
 * Holt Status und Kartenbild eines Dreame/Mova-Saugroboters aus Home Assistant.
 * Der Abruf laeuft serverseitig, damit das Kartenbild (camera_proxy) mit dem
 * Long-Lived-Token geladen werden kann und der Browser keine HA-Sitzung braucht.
 */
const NodeHelper = require("node_helper");
const Log = require("logger");

const ACTIVE_FLAGS = ["started", "running", "returning", "washing", "drying", "mapping", "cruising", "returning_to_wash", "returning_to_empty"];

module.exports = NodeHelper.create({
  start () {
    this.instances = {};
  },

  socketNotificationReceived (notification, payload) {
    if (notification !== "MOVA_INIT") {
      return;
    }
    const known = this.instances[payload.identifier];
    if (known) {
      // Browser-Reload: vorhandene Daten sofort erneut ausliefern.
      known.config = payload.config;
      if (known.state) {
        this.sendSocketNotification("MOVA_STATE", { identifier: payload.identifier, state: known.state });
      }
      if (known.map) {
        this.sendSocketNotification("MOVA_MAP", { identifier: payload.identifier, map: known.map });
      }
      return;
    }
    this.instances[payload.identifier] = { config: payload.config, state: null, map: null, mapVersion: null, timer: null };
    this.poll(payload.identifier);
  },

  async api (config, path) {
    const response = await fetch(`${config.url.replace(/\/+$/, "")}${path}`, {
      headers: { Authorization: `Bearer ${config.token}` },
      signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) {
      throw new Error(`${path}: HTTP ${response.status}`);
    }
    return response;
  },

  async poll (identifier) {
    const instance = this.instances[identifier];
    const { config } = instance;
    let active = false;

    try {
      const [vacuum, camera, history] = await Promise.all([
        this.api(config, `/api/states/${config.vacuumEntity}`).then((r) => r.json()),
        this.api(config, `/api/states/${config.mapEntity}`).then((r) => r.json()),
        config.historyEntity
          ? this.api(config, `/api/states/${config.historyEntity}`).then((r) => r.json()).catch(() => null)
          : null
      ]);

      const a = vacuum.attributes || {};
      active = ACTIVE_FLAGS.some((flag) => a[flag] === true);

      const rooms = (a.rooms && a.rooms[a.selected_map]) || [];
      const room = rooms.find((r) => r.id === a.current_segment);

      instance.state = {
        available: vacuum.state !== "unavailable",
        state: vacuum.state,
        status: a.status,
        active,
        docked: a.docked,
        charging: a.charging,
        battery: a.battery,
        hasError: a.has_error,
        error: a.error,
        lowWater: a.low_water,
        room: room ? room.name : null,
        mapName: a.selected_map,
        cleaningMode: a.cleaning_mode,
        cleaningProgress: a.cleaning_progress,
        cleaningTime: a.cleaning_time,
        cleanedArea: a.cleaned_area,
        dryingLeft: a.drying_left,
        lastCleaning: history && !["unavailable", "unknown"].includes(history.state) ? history.state : null,
        consumables: Object.fromEntries(config.consumables.map((c) => [c.key, a[c.key]])),
        station: Object.fromEntries(config.station.map((s) => [s.key, a[s.key]]))
      };
      this.sendSocketNotification("MOVA_STATE", { identifier, state: instance.state });

      // Der State der Kartenkamera ist der Zeitstempel der letzten Aenderung:
      // Bild nur neu laden, wenn sich die Karte wirklich geaendert hat.
      if (camera.state !== instance.mapVersion || !instance.map) {
        const image = await this.api(config, `/api/camera_proxy/${config.mapEntity}`);
        const type = image.headers.get("content-type") || "image/png";
        const data = Buffer.from(await image.arrayBuffer()).toString("base64");
        instance.map = `data:${type};base64,${data}`;
        instance.mapVersion = camera.state;
        this.sendSocketNotification("MOVA_MAP", { identifier, map: instance.map });
      }
    } catch (error) {
      Log.error(`[MMM-MovaVacuum] Abruf fehlgeschlagen: ${error.message}`);
      this.sendSocketNotification("MOVA_ERROR", { identifier, message: error.message });
    }

    const delay = active ? config.activeUpdateInterval : config.updateInterval;
    instance.timer = setTimeout(() => this.poll(identifier), delay);
  }
});
