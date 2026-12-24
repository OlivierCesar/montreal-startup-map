# Montréal startup map

A map of 338 startups, accelerators, investors, shared spaces, labs and support organizations in and around Montréal. Every entry links to the public page it came from.

![The map on a desktop screen](docs/screenshot.png)

## What you can do

- Switch between **Montréal** (the island) and **Greater Montréal** (Laval, Longueuil and the South Shore, the North Shore, Vaudreuil-Dorion).
- Filter by one or more types. The counts follow the area and the search.
- See where each type gathers: the colour under the tiles is stronger where organizations of one type sit close together.
- Browse the cards under the map, or open **List view** for all of them. Sort by nearest to the middle of the map, by name or by latest round.
- Use the light or dark theme. It follows your system until you choose.
- Search by name, sector or street. Accents don't matter. Press `/` to jump to the search box.
- Open an organization to see its address, website, sources and, when one was found, its latest public funding round. The card also lists neighbours in the same building and nearby.
- Share what you see: the address bar keeps the area, filters, search and open card.

The map is turned to "Montréal north", the way people in the city read it. The compass button switches to true north.

## Run it on your computer

1. Install [Node.js](https://nodejs.org) (version 22 or newer).
2. On this page, click **Code**, then **Download ZIP**, and unzip it.
3. Open a terminal in the unzipped folder and run `npm install`.
4. Run `npm run dev`, then open the address it prints.

You don't need an account or an API key.

## Put it online

In the repository settings, open **Pages** and set the source to **GitHub Actions**. Each push to `main` then checks the data, builds the site and publishes it.

## Correct or add an organization

Click **Suggest an edit** on a card. It opens a GitHub issue. Include a public page that confirms the change.

To edit it yourself, change `data/orgs.json` and run `npm run validate`.

## How it works

| Part | Where |
|---|---|
| The entries | `data/orgs.json` |
| The site: plain JavaScript, [MapLibre GL](https://maplibre.org) and Vite | `src/` |
| The background map, stored with the site so it needs no map service | `public/tiles/`, made by `npm run tiles` |
| Address to map position | `scripts/geocode.mjs`, with its results saved in `data/geocache.json` |

| Check | What it covers |
|---|---|
| `npm run validate` | Required fields, duplicates, postal codes, and pins inside the right area |
| `npm run links` | The same, plus every website and source link |
| `npm run build`, then `npm test` | The built site in Chrome (which must be installed): area, filters, search, links, keyboard, phone layout |

## Limits

- This is a snapshot from December 23, 2026. Companies move, close and raise money after that date.
- It isn't complete. Being absent says nothing about an organization.
- 24 organizations publish only a city. They are in the list, marked as having no pin.
- Funding rounds are shown for 41 organizations, as their source reported them. No round shown means none was recorded here, not that none exists. Amounts keep the currency sign the source used.
- An address is the one the organization publishes. For some it may be a mailing or registered address.
- 24 links refuse automated checks and three could not be reached from the computer that ran them (La Piscine and Sharethrough). Open those by hand.
- The letters on a tile are initials, not logos.
- The interface is in English only. Names of organizations and places stay in French.
- The map needs WebGL 2. Without it, the list and search still work.

## Credits and licences

- Code: [MIT](LICENSE).
- Background map and part of the positions: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the [ODbL](https://opendatacommons.org/licenses/odbl/). Tiles are cut from the [Protomaps](https://protomaps.com) daily build.
- Other positions: the Gouvernement du Québec address search service.
- Typeface: [Archivo](https://github.com/Omnibus-Type/Archivo), under the SIL Open Font License.
- Names and logos belong to their owners. This project is not affiliated with the organizations listed.
