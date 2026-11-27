# MMM-MovaVacuum

A [MagicMirror²](https://magicmirror.builders/) module that shows the map and status of a Dreame or Mova robot vacuum from Home Assistant. It is a read-only display, roughly what the [dreame-vacuum-map-card](https://github.com/Tasshack/dreame-vacuum) shows on a Home Assistant dashboard.

The module shows:

- **Map:** the live map image from the camera entity, with rooms, robot position and cleaning path.
- **Status:** the current state in German (for example "Saugt und wischt" or "Lädt"), battery, current room, and the area and time of the last run.
- **Station:** whether the clean water tank, dirty water tank, dust bag and detergent are in place.
- **Maintenance:** remaining life of brushes, filters and other consumables as bars. A bar turns yellow below 20 % and red below 10 %.

While the robot is working, the module refreshes every 5 seconds; otherwise every 30 seconds. The map image is only downloaded again when it has changed.

## Requirements

- Home Assistant with the [Dreame Vacuum integration](https://github.com/Tasshack/dreame-vacuum) (`dreame_vacuum`), which also covers Mova robots.
- A Home Assistant long-lived access token (Profile → Security → Long-lived access tokens).
- MagicMirror² with Node.js 22.22.2 or newer. The module has no npm dependencies.

All requests to Home Assistant are made by the node helper on the MagicMirror server. The browser showing the mirror never needs a Home Assistant login, and the token is not sent to it.

## Installation

```sh
cd ~/MagicMirror/modules
git clone https://github.com/HeikoGr/MMM-MovaVacuum.git
```

## Configuration

Add the module to `config/config.js`:

```js
{
  module: "MMM-MovaVacuum",
  position: "top_bar",
  config: {
    title: "Mova Z70",
    url: "https://homeassistant.example.org",
    token: "YOUR_LONG_LIVED_ACCESS_TOKEN",
    vacuumEntity: "vacuum.z70_ultra_roller_complete",
    mapEntity: "camera.z70_ultra_roller_complete_map",
    historyEntity: "sensor.z70_ultra_roller_complete_cleaning_history",
  },
},
```

The entity IDs depend on your robot's name in Home Assistant. Look for the `vacuum.` entity and the camera entity whose name ends in `_map`.

| Option | Default | Description |
| --- | --- | --- |
| `url` | `""` | Base URL of Home Assistant, without a trailing path. Required. |
| `token` | `""` | Long-lived access token. Required. |
| `vacuumEntity` | `""` | The `vacuum.` entity of the robot. Required. |
| `mapEntity` | `""` | The camera entity with the current map. Required. |
| `historyEntity` | `""` | Optional `sensor.<name>_cleaning_history`, used for "Zuletzt" (time of the last run). |
| `title` | `"Saugroboter"` | Small heading above the status. |
| `updateInterval` | `30000` | Refresh interval in milliseconds while the robot is idle. |
| `activeUpdateInterval` | `5000` | Refresh interval in milliseconds while the robot is working. |
| `mapHeight` | `"900px"` | Maximum height of the map image. |
| `warnBelow` | `20` | Consumables below this percentage are shown in yellow. |
| `alertBelow` | `10` | Consumables below this percentage are shown in red. |
| `consumables` | see `MMM-MovaVacuum.js` | List of `{ key, label }` pairs. `key` is an attribute of the vacuum entity; entries the robot does not report are hidden. |
| `station` | see `MMM-MovaVacuum.js` | List of `{ key, label, icon }` entries for the base station. `icon` is a Font Awesome class. |

### Use with MMM-Carousel

To give the robot its own page, add the module to a slide:

```js
slides: {
  // ...
  Slide5: ["MMM-MovaVacuum"],
},
```

## License

MIT
