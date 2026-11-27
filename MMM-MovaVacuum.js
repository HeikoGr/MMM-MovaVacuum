/* MMM-MovaVacuum
 * Zeigt Karte und Status eines Dreame/Mova-Saugroboters aus Home Assistant
 * (Integration "dreame_vacuum"), angelehnt an die dreame-vacuum-map-card.
 */
Module.register("MMM-MovaVacuum", {
  defaults: {
    title: "Saugroboter",
    url: "", // z. B. "https://ha.example.org"
    token: "", // Long-Lived Access Token
    vacuumEntity: "",
    mapEntity: "",
    historyEntity: "", // optional: sensor.<name>_cleaning_history (Zeitpunkt der letzten Reinigung)
    updateInterval: 30 * 1000,
    activeUpdateInterval: 5 * 1000, // waehrend der Roboter arbeitet
    mapHeight: "900px",
    warnBelow: 20, // Verbrauchsmaterial in Prozent
    alertBelow: 10,
    consumables: [
      { key: "main_brush_left", label: "Hauptbürste" },
      { key: "side_brush_left", label: "Seitenbürste" },
      { key: "filter_left", label: "Filter" },
      { key: "roller_mop_filter_dirty_left", label: "Walzenmopp-Filter" },
      { key: "fluffing_roller_dirty_left", label: "Flusenwalze" },
      { key: "sensor_dirty_left", label: "Sensoren" },
      { key: "wheel_dirty_left", label: "Räder" },
      { key: "onboard_dirty_water_tank_left", label: "Interner Schmutzwassertank" },
      { key: "scale_inhibitor_left", label: "Kalkschutz" }
    ],
    station: [
      { key: "clean_water_tank_status", label: "Frischwasser", icon: "fa-droplet" },
      { key: "dirty_water_tank_status", label: "Schmutzwasser", icon: "fa-droplet-slash" },
      { key: "dust_bag_status", label: "Staubbeutel", icon: "fa-trash-can" },
      { key: "detergent_status", label: "Reinigungsmittel", icon: "fa-pump-soap" }
    ]
  },

  STATUS: {
    idle: "Bereit",
    standby: "Bereit",
    sleeping: "Schläft",
    paused: "Pausiert",
    cleaning: "Reinigt",
    sweeping: "Saugt",
    mopping: "Wischt",
    sweeping_and_mopping: "Saugt und wischt",
    room_cleaning: "Raumreinigung",
    segment_cleaning: "Raumreinigung",
    zone_cleaning: "Zonenreinigung",
    spot_cleaning: "Punktreinigung",
    part_cleaning: "Teilreinigung",
    follow_wall: "Kantenreinigung",
    returning: "Fährt zur Station",
    back_home: "Fährt zur Station",
    returning_to_wash: "Fährt zur Moppwäsche",
    returning_washing: "Fährt zur Moppwäsche",
    returning_auto_empty: "Fährt zur Staubabsaugung",
    charging: "Lädt",
    charging_completed: "Geladen",
    washing: "Wäscht den Mopp",
    drying: "Trocknet den Mopp",
    auto_emptying: "Staubabsaugung",
    cleaning_auto_empty: "Staubabsaugung",
    fast_mapping: "Kartiert",
    building: "Kartiert",
    remote_control: "Fernsteuerung",
    cruising_path: "Patrouille",
    cruising_point: "Patrouille",
    water_check: "Prüft Wasser",
    upgrading: "Firmware-Update",
    power_off: "Ausgeschaltet",
    error: "Fehler",
    unavailable: "Nicht erreichbar"
  },

  STATION_VALUE: {
    installed: "OK",
    available: "OK",
    enabled: "OK",
    idle: "OK",
    not_installed: "fehlt",
    low_water: "fast leer",
    empty: "leer",
    full: "voll",
    disabled: "aus"
  },

  getStyles () {
    return ["font-awesome.css", "MMM-MovaVacuum.css"];
  },

  start () {
    this.state = null;
    this.map = null;
    this.error = null;
    this.sendSocketNotification("MOVA_INIT", { identifier: this.identifier, config: this.config });
  },

  socketNotificationReceived (notification, payload) {
    if (payload.identifier !== this.identifier) {
      return;
    }
    if (notification === "MOVA_STATE") {
      this.state = payload.state;
      this.error = null;
    } else if (notification === "MOVA_MAP") {
      this.map = payload.map;
    } else if (notification === "MOVA_ERROR") {
      this.error = payload.message;
    } else {
      return;
    }
    this.updateDom(0);
  },

  key (value) {
    return String(value ?? "").trim().toLowerCase().replace(/[\s-]+/gu, "_");
  },

  el (tag, className, text) {
    const node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    if (text !== undefined && text !== null) {
      node.textContent = text;
    }
    return node;
  },

  icon (name) {
    return this.el("i", `fa-solid ${name} fa-fw`);
  },

  statusText (s) {
    if (!s.available) {
      return this.STATUS.unavailable;
    }
    const key = this.key(s.status || s.state);
    return this.STATUS[key] || String(s.status || s.state).replace(/_/gu, " ");
  },

  batteryIcon (s) {
    if (s.charging) {
      return "fa-bolt";
    }
    const steps = ["fa-battery-empty", "fa-battery-quarter", "fa-battery-half", "fa-battery-three-quarters", "fa-battery-full"];
    return steps[Math.min(4, Math.max(0, Math.round((s.battery ?? 0) / 25)))];
  },

  lastCleaningText (iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      return null;
    }
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((startOfDay(new Date()) - startOfDay(date)) / 86400000);
    const time = date.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
    if (days === 0) {
      return `heute, ${time} Uhr`;
    }
    if (days === 1) {
      return `gestern, ${time} Uhr`;
    }
    return `${date.toLocaleDateString("de-DE", { weekday: "short", day: "2-digit", month: "2-digit" })}, ${time} Uhr`;
  },

  fact (iconName, label, value) {
    const row = this.el("div", "mova-fact");
    row.append(this.icon(iconName), this.el("span", "mova-fact-label", label), this.el("span", "mova-fact-value bright", value));
    return row;
  },

  getDom () {
    const wrapper = this.el("div", "mova");
    const s = this.state;

    if (!s) {
      wrapper.append(this.el("div", "dimmed light small", this.error ? `Home Assistant: ${this.error}` : "Lade Saugroboter …"));
      return wrapper;
    }

    // --- Karte -------------------------------------------------------
    const mapBox = this.el("div", "mova-map");
    if (this.map) {
      const img = this.el("img");
      img.src = this.map;
      img.alt = "Karte";
      img.style.maxHeight = this.config.mapHeight;
      mapBox.append(img);
    }
    wrapper.append(mapBox);

    // --- Infospalte --------------------------------------------------
    const info = this.el("div", "mova-info");
    wrapper.append(info);

    info.append(this.el("div", "mova-title", this.config.title));

    const problem = !s.available || s.hasError;
    const status = this.el("div", `mova-status bright${s.active ? " mova-active" : ""}${problem ? " mova-err" : ""}`, this.statusText(s));
    info.append(status);

    if (s.hasError && s.error) {
      const err = this.el("div", "mova-alert mova-err");
      err.append(this.icon("fa-triangle-exclamation"), this.el("span", "", s.error));
      info.append(err);
    }
    if (s.lowWater) {
      const warn = this.el("div", "mova-alert mova-warn");
      warn.append(this.icon("fa-droplet"), this.el("span", "", "Wasserstand niedrig"));
      info.append(warn);
    }

    const facts = this.el("div", "mova-facts");
    if (s.battery !== undefined) {
      facts.append(this.fact(this.batteryIcon(s), "Akku", `${s.battery} %`));
    }
    if (s.room) {
      facts.append(this.fact("fa-location-dot", s.docked ? "Station" : "Raum", s.room));
    }
    if (s.active) {
      if (typeof s.cleaningProgress === "number" && !s.docked) {
        facts.append(this.fact("fa-chart-simple", "Fortschritt", `${s.cleaningProgress} %`));
      }
      if (s.cleaningMode && !s.docked) {
        const modes = { sweeping: "Saugen", mopping: "Wischen", sweeping_and_mopping: "Saugen und Wischen", mopping_after_sweeping: "Erst saugen, dann wischen" };
        facts.append(this.fact("fa-broom", "Modus", modes[this.key(s.cleaningMode)] || s.cleaningMode));
      }
      if (s.dryingLeft > 0) {
        facts.append(this.fact("fa-wind", "Trocknung", `noch ${s.dryingLeft} min`));
      }
    }
    if (s.cleanedArea !== undefined && s.cleaningTime !== undefined) {
      facts.append(this.fact("fa-ruler-combined", s.active && !s.docked ? "Bisher" : "Letzte Reinigung", `${s.cleanedArea} m² in ${s.cleaningTime} min`));
    }
    const last = s.lastCleaning && !(s.active && !s.docked) ? this.lastCleaningText(s.lastCleaning) : null;
    if (last) {
      facts.append(this.fact("fa-clock", "Zuletzt", last));
    }
    info.append(facts);

    // --- Station -----------------------------------------------------
    const station = this.config.station.filter((item) => s.station[item.key] !== undefined && s.station[item.key] !== null);
    if (station.length) {
      info.append(this.el("div", "mova-section", "Station"));
      const grid = this.el("div", "mova-station");
      for (const item of station) {
        const valueKey = this.key(s.station[item.key]);
        const text = this.STATION_VALUE[valueKey] || String(s.station[item.key]);
        const chip = this.el("div", `mova-chip${text === "OK" ? "" : " mova-warn"}`);
        chip.append(this.icon(item.icon), this.el("span", "mova-chip-label", item.label), this.el("span", "mova-chip-value", text));
        grid.append(chip);
      }
      info.append(grid);
    }

    // --- Verbrauchsmaterial -----------------------------------------
    const consumables = this.config.consumables.filter((item) => typeof s.consumables[item.key] === "number");
    if (consumables.length) {
      info.append(this.el("div", "mova-section", "Wartung"));
      const list = this.el("div", "mova-consumables");
      for (const item of consumables) {
        const value = s.consumables[item.key];
        const level = value < this.config.alertBelow ? " mova-err" : value < this.config.warnBelow ? " mova-warn" : "";
        const bar = this.el("div", "mova-bar");
        const fill = this.el("div", "mova-bar-fill");
        fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
        bar.append(fill);
        const row = this.el("div", `mova-consumable${level}`);
        row.append(this.el("span", "mova-consumable-label", item.label), bar, this.el("span", "mova-consumable-value", `${value} %`));
        list.append(row);
      }
      info.append(list);
    }

    if (this.error) {
      info.append(this.el("div", "mova-stale dimmed xsmall", `Keine Verbindung zu Home Assistant (${this.error})`));
    }

    return wrapper;
  }
});
