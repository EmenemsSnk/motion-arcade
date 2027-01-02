# Characters made in Blender

The characters are modelled by script, so that a colour, a crease or a tooth can be changed and the files made again. No ready-made models are used.

- `lib.py`: shapes as distance fields, a small cloth solver for the folds, paint, baking and export.
- `rider.py`, `yeti.py`: the characters. Their rest poses are repeated in `src/games/yeti-run/body.ts` and `yeti.ts`; change both together.
- `cast.py NAME`: ski jumper, keeper, coach, Halina, alien, robot, Dolores (`jumper`, `keeper`, `coach`, `halina`, `alien`, `robot`, `dolores`), all but the robot on the snowboarder's rest pose. 15 s to 2.5 minutes each; `cast.py NAME photo` only takes pictures.

```bash
python3 -m venv .venv && .venv/bin/pip install bpy pillow scikit-image scipy
```

```bash
OUT=/tmp/rider .venv/bin/python blender/rider.py
```

`OUT` is an existing folder for the large working files. Words after the script: none builds all and writes `src/assets/<name>/` (3 to 4 minutes), `again` bakes the saved shapes anew, `export` only writes the small `.bin` (and the Yeti's hair) again, `photo` renders previews into `OUT`.

In the game `src/engine/skin.ts` reads the `.bin` and hangs the meshes on the joints the code already moves.
