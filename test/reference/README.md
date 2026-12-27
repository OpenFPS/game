# Reference measurements

Numbers from the original games, for [issue #5](https://github.com/OpenFPS/game/issues/5). Tests compare our engine with them.

**CS:GO:** 1.35.8.0 (18 May 2017), from a WebAssembly build known as csgo-web. It is not an
official release and we have not compared it with one. Its data files carry Valve's version stamp;
the program was compiled by someone else. Treat the numbers as strong evidence, not proof.

**Counter-Strike: Source:** the game library of Valve's own dedicated server (Steam app 232330, free
with an anonymous login), downloaded in December 2026. The files named `css` come from it. Its surface
materials and weapon settings come from the same download.

The game plays [between the two](../../docs/sdk.md#between-source-and-csgo). Tests set the mix to 0 or 1 and
compare each end with its own files.

**How:** settings were read from the data files and the list of console variables. For behavior,
single functions of the build were run on their own with a made-up weapon and player, and their
results written down. The Source library ran in a processor emulator, with its console values as shipped
(acceleration 5, stop speed 75). No code from either game is in this repository. All runs used 60 ticks per second,
like our engine. The real game runs at 64 or 128.

| File | What it holds |
| --- | --- |
| `console/csgo.json` | Default console values: recoil, movement, stamina, ladders, fire |
| `recoil/sprays.csv` | For each gun and mode: the push of each shot, and where its bullet goes without spread. Degrees, up and left positive |
| `recoil/css.csv` | Source's view kick at every shot of a spray, and as it fades, for every gun standing, running, jumping and crouched. Degrees. Bullets go twice as far off. Sideways turns, which are random in the game, were fixed at shots 4, 9, 11, 17, 24 and 26 |
| `accuracy/speed.csv` | Share of the running error at each share of top speed, running and walking |
| `accuracy/jump.csv` | Spread (thousandths of a radian) at every tick of a standing jump and landing. Takeoff speed 302, tick 0 is standing |
| `weapons/csgo.json` | Tracer frequency, slowdown when hit, penetration, speed, cycle and scope settings |
| `surfaces/csgo.json` | Penetration and damage modifier, material letter and impact sound of each surface |
| `movement/` | Paths of running, strafing, jumping, hopping, ducking and landing players on a made-up test map: `csgo.json` for `game: 'csgo'`, `css.json` for the default rules, with surfing and strafing at raised air acceleration, `ladders.json` for climbing ladders in Counter-Strike: Source |
| `grenades/` | Throws by aim and bounces off surfaces, in both games |
| `hits/csgo.json` | Slowdown and tiredness after each hit, and the damage, armor wear and aim kick by body part |
| `hits/css.json` | The same for Source, by gun, body part, armor and running speed, and how the slowdown wears off |
| `blast/` | HE damage and time blinded by a flashbang for 240 positions, some behind boxes, in both games. `css-c4.json` is the bomb's damage by distance in Source, which walls do not change |
| `penetration/csgo.csv` | Damage left after a wall: 5 guns, 18 materials, 6 thicknesses |
| `penetration/css.csv` | The same for Source |
| `penetration/css-walls.json` | Source bullets through several walls in a row |
| `falls/css.csv` | Source's damage by landing speed |
| `weapons/css.csv` | Source's damage, loss with distance, armor piercing, rate of fire, power and speed of each gun |
| `timing/both.csv` | Seconds to draw, reload and fit a silencer for each gun in both games, read from the length of its animations, and when CS:GO has already filled the magazine |
| `drops/csgo.csv` | Speed a weapon leaves the hands with, by aim, before the lift of 110 and half the owner's speed |
| `../physics-distributions.json` | How far, how high and how long props, dropped weapons and bodies travel, summed up |

The last one ran the build's own physics solver on our Dust2, with the build's own settings: surface
friction and bounce, the hulls and weights of its dropped AK-47 and Desert Eagle, and its 16-part SAS body
with the original joint limits. Bodies started in our poses with a rifle bullet's push to the chest or
head. One thing has no original: our light, empty barrels.

Not measured: how long CS:GO's smoke lasts and its knife's timing. Both follow Source.

`slowLarge` is the share of speed left after a first hit, and `slowSmall` how much more later hits
take. `hits/csgo.json` shows them in play.
