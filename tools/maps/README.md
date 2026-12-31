# Map tools

Dust II and Office are made by recipes: scripts that say what stands where, how it looks and what one bumps into. Change a line, run the recipe again, and the packed map in `runtime/public` follows. A recipe gives the same files every time.

You need Python 3.10 or later with `numpy`, `scipy` and `pillow`, and Node for the checks.

| File | What it is for |
| --- | --- |
| [mapfile.py](mapfile.py) | Opens a packed map, lets you change its props and colliders, and writes it back |
| [shapes.py](shapes.py) | Boxes, stones and other solids: the triangles one sees and the planes one bumps into |
| [shadows.py](shadows.py) | One sun for the whole map: takes smudged shadows out of the light picture and draws sharp ones |
| [measure.py](measure.py) | Compares the size of our props with your own copy of a Source game, or starts a new prop at the right size |
| [check.mjs](check.mjs) | Plays rough with a finished map: every side of every prop, every slope, every loose thing |
| [dust2.py](dust2.py) | The Dust II recipe |
| [office/](office) | The Office recipe: furniture, painted walls, colliders and the light from the original layout |

## Add or change a prop

Start a draft. With a Source game on disk you get the right size, and otherwise you type the size yourself:

```sh
python3 tools/maps/measure.py ~/Games/cstrike --start props_junk/trashdumpster02
```

Put the lines in a recipe such as `dust2.py`, or in a file of your own next to it, and shape the thing out of a few pieces:

```python
import numpy as np, shapes
from mapfile import Map, Solid, material

m = Map('map.json')                                    # or 'office.json'
seat = shapes.box(-20, -40, 16, 20, 40, 20)            # x, y, z to x, y, z. One unit is about 2 cm
legs = [shapes.box(x, -38, 0, x + 4, 38, 16) for x in (-18, 14)]
bench = [shapes.hull(piece) for piece in (seat, *legs)]
picture = next(r[2] for r in m['ranges'] if 'sitebwall13' in r[0])   # any picture of the map

m.mesh('models/props/mine/bench.mdl',
       [(picture, shapes.cover(np.concatenate(bench), 64))],   # the picture repeats every 64 units
       levels=[shapes.cover(bench[0], 64)] * 2)                # plainer versions for farther away
at = (100, 900, 0)
m['props'].append(['models/props/mine/bench.mdl', *at, 0, 90, 0, 6, [1, 1, 1]])
m.solids += [Solid(shapes.solid(piece[:, [1, 0, 2]] * [-1, 1, 1] + at), material('wood')) for piece in (seat, *legs)]
m.save()
```

A recipe can run many times, so let it remove what it added before it adds it again. `m.data.setdefault('recipe', {})` is a place for notes to its next run.

- **Levels of detail.** `levels` holds two plainer versions. The game picks one by how large the prop is on the screen and by the player's quality setting.
- **Colliders** are convex pieces. Two or three boxes feel better than one exact shape: nobody catches on them. The material decides which bullets go through and how steps sound.
- **Loose things** stand in `m['movers']` as `[prop, solid, kilograms, middle, box]`, with 1 for a box and 0 for something round. Use `shapes.crate` for their collider. Run `node runtime/oph-build.mjs` afterwards, which makes the bodies for the physics.

## Check it

```sh
node tools/maps/check.mjs dust2
npm run build && npm test
```

The first takes less than half a minute. `sides` lists props one can walk into. Cans, plants, paintings and other small things are meant to be on that list. `under` must find no places at all. `shove` should stay near 0%. The tests then make sure that bots still find every place they hold.

New files must be recorded in `pages/assets.lock.json` with their size and SHA-256. The build says which are missing.

## Rebuild Office

Office takes its layout, light and walking mesh from the original map file, which is not part of this repository. Point `MAP_SOURCE` at the folder that holds `maps/cs_office.bsp` and `maps/cs_office.nav` of your own copy:

```sh
MAP_SOURCE=~/Games/cstrike python3 tools/maps/office/pack.py
node runtime/oph-build.mjs
```

Every picture and model is drawn by the scripts. `office/props.py` holds the furniture, `office/walls.py` and `office/paint.py` the surfaces, `office/hulls.py` the colliders.

## Bring a whole map

1. Add a line to `maps` in [maps.js](../../runtime/public/maps.js): title, goal, players on each side, and its files.
2. Write its data file. It only holds what is different from `map.json`, which has the weapons, players and sounds for every map. Office is the example:

   | Key | What |
   | --- | --- |
   | `renderGeo`, `ranges` | The walls and floors: eight numbers a corner, and which picture goes where. Corners go round clockwise as one looks at a face |
   | `images`, `slices`, `normals` | The pictures, packed into one file |
   | `lightmap`, `sunmap`, `sun`, `shade` | The light. `shadows.py` makes the last three |
   | `laid` | Pictures of ground that lie one way over the whole map, and how long a repeat is. Use it where pieces of ground meet |
   | `sunlight` | How strong the sun is in the `lightmap`: red, green and blue. With it, the game draws the shadows live and sharp, and players cast them too. Leave it out and the shadows stay as they are in the `lightmap` |
   | `solid` | From 0 to 1, for maps with `sunlight`: how much the live shadows overrule the `lightmap`. With 1, everything hidden from the sun is in full shade and everything else in full sun, whatever the `lightmap` says. For a map whose `lightmap` does not match its walls and props. Lamps in the shade are held down as well, so leave it out where they matter |
   | `props`, `scenery`, `propBundle`, `levels` | What stands around |
   | `collision` | Everything solid. `mapfile.py` writes it |
   | `spawns`, `zones`, `rescue`, `hostages` | Where sides start and what they fight for |
   | `movers`, `fragile`, `hung`, `glass` | What moves, breaks and falls |

3. Give it a walking mesh in the shape of `runtime/nav.json`: areas with their corners and neighbours.
4. Bots work right away. Give them favourite places in [tactics.mjs](../../runtime/tactics.mjs), see [Make it play your way](../../docs/sdk.md#make-it-play-your-way).

A map holds up to a million numbers of collision data, which is about four times Office. Players fight 5 on 5 at most.
