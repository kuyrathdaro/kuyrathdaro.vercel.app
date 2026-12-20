# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A personal portfolio built as an interactive 3D game in the browser. 3D assets are made in Blender, exported as `.glb`, and loaded by a Vite + React 19 + TypeScript app.

**Current state:** `src/` is still the Vite starter template (safe to replace), `blender/` is empty, and no 3D library is installed. Check `package.json` before importing `three` or similar.

## Commands

```bash
npm run dev        # dev server with HMR
npm run build      # typecheck (tsc -b) + production build to dist/
npm run lint       # eslint
npx tsc -b         # typecheck only
npm run preview    # serve the production build
```

There is no test runner.

## Code constraints

- `erasableSyntaxOnly`: no `enum`, `namespace`, or constructor parameter properties. Use `as const` objects and union types.
- `verbatimModuleSyntax`: type-only imports must use `import type`.
- Local imports include the extension (`./App.tsx`).
- The `react-refresh` lint rule wants component files to export only components. Put constants, hooks and game state in separate files.
- `src/index.css` limits `#root` to 1126px, centered with borders. Remove that before adding a full-screen canvas.

## Blender

Blender 5.2 LTS is installed but **not on PATH**:

```bash
BLENDER="/c/Program Files/Blender Foundation/Blender 5.2/blender.exe"
```

### File layout

| Path | Contents |
| --- | --- |
| `blender/*.blend` | Source scenes |
| `blender/scripts/*.py` | `bpy` scripts for building and exporting |
| `public/models/*.glb` | Exported models, loaded by URL as `/models/<name>.glb` |

Create these folders as needed. Treat `.glb` files as build output: change the `.blend` or script and re-export. Don't commit `.blend1` backups.

### Choosing how to run Blender

- **Live session (MCP):** for working on the scene the user has open. The Blender Lab "MCP" add-on runs inside Blender and listens on `localhost:9876`. Agents also need a Blender MCP server configured in `.mcp.json`, which is currently empty. If no Blender tools are available, tell the user and use headless mode.
- **Headless:** for repeatable builds and exports. It runs as a separate process and doesn't affect the user's open window.

```bash
# Run a script against a saved scene. Arguments after -- go to the script.
"$BLENDER" --background blender/scene.blend --python-exit-code 1 \
  --python blender/scripts/export.py -- public/models/scene.glb

# Start from a clean default scene instead
"$BLENDER" --background --factory-startup --python-exit-code 1 \
  --python blender/scripts/build.py -- public/models/scene.glb
```

Keep `--python-exit-code 1` before `--python`; without it, a script that raises an error can still exit 0.

### Protecting the user's work

- Never kill a `blender.exe` you didn't start. It is probably the user's open session, possibly with unsaved changes.
- In a live session, inspect the scene before changing it. Don't clear it, open another file, or call `read_homefile` without asking, because unsaved work would be lost.
- Headless scripts only see the last **saved** `.blend`. Don't overwrite a `.blend` the user has open.

### Writing `bpy` scripts

- Prefer `bpy.data` and direct object access over `bpy.ops`, which depends on selection, mode and an active window.
- Make scripts safe to re-run: look up objects by name and update or replace them, rather than creating `Cube.001`.
- In a live session, return data by assigning a dict to `result`, for example `result = {"objects": [o.name for o in bpy.data.objects]}`. `sys.exit()` is blocked there.
- Read script arguments with `sys.argv[sys.argv.index("--") + 1:]`.

### Exporting for the web

```python
bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_apply=True,   # apply modifiers; skips shape-key meshes, so use False for those
    export_yup=True,
)
```

- 1 Blender unit = 1 metre = 1 three.js unit.
- Blender is Z-up and glTF is Y-up. The exporter converts `(x, y, z)` to `(x, z, -y)`, so a model facing Blender's `-Y` faces `+Z` in three.js.
- Apply rotation and scale on meshes before exporting, and put origins where the game needs the pivot (feet for characters, hinge for doors).
- Give objects, materials and animation actions clear, stable names. Game code looks them up by name, so renaming one is a breaking change.
- Use Principled BSDF with image textures. Bake procedural node setups first, because they don't export.
- Keep models small for browsers: low-poly meshes, shared materials, and textures no larger than they appear on screen.

### Checking a model

1. Confirm the `.glb` exists and its size is reasonable.
2. Re-import it in headless Blender and check object names, dimensions and animations.
3. Load it in the app with `npm run dev` and check scale, orientation and materials.
