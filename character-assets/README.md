# Keatland character editing in Blender

The [exports](./exports/) contain one binary glTF per unique character. Import one using **File → Import → glTF 2.0**. Each opens in its standing rest pose. For the main cast, use the armature's **Rest Position** while editing and switch to **Pose Position** to inspect the four preview clips.

## What is in the files

| Characters | Construction and animation |
| --- | --- |
| Keat, Moss, Dale, HR Keat, Factory Keat, Factory Worker, Photonlite | Procedural faceted lofts and detail polygons. The runtime originally draws one weighted mesh per character. The editing exports partition its triangles into named body-part meshes by dominant joint, retaining the original normals, vertex colors, and all per-vertex weights. Each model shares one 17-bone armature with named hips, spine, head, clavicles, arms, hands, thighs, shins and feet. Source pivots and proportions are retained. |
| Gloria, Mortimer, Dot, Big Rhonda, Wendell | Rigid object hierarchy with shoulder pivots and separate sleeves, hands, face recesses and character-specific accessories. Each robe, hood and pair of feet form one already-baked shell in the source. Existing vertex colors, subgroup transforms and independently animated parts are retained. Candle lighting and sprite glows are game effects. |

The main cast uses vertex color rather than a UV texture in the original models. glTF represents the source Lambert colors with a matte PBR equivalent. Blender lighting can therefore differ from the game's lighting. The main cast exports include sampled **walk**, **crouch**, **reach**, and **shrug** for inspection. The game still computes the original poses live, including story-only sitting, swimming, reach and prop cues, gaze, and dialogue timing. The worker’s hard hat is part of the skinned mesh and his mouth is a morph target. Photonlite includes the extra shades-off clip. The congregation uses live JavaScript articulation and has no baked clips in these files.

## Edit and return a model

1. Save the imported character to a Blender file before editing. Work in **Edit Mode** or use mesh modifiers on the existing objects for shape changes. You can repaint vertex colors, edit materials, add UVs or textures, and revise topology. Transfer or repaint the existing bone weights on new vertices. On split skinned surfaces, move or weight both sides of a seam together to avoid cracks.
2. Keep the rest pose, armature names, bone names, original parent hierarchy, joint centers, object origins, scale, and orientation. Keep feet at ground level. Maintain the original silhouette near held props and furniture if you want their alignment to stay the same. For the worker and gnomes, keep every original mesh object and its name and transform. Edit the mesh inside the object so the game can keep using its pivot. Stick to glTF-compatible materials and pack any referenced textures.
3. Export a **glTF Binary (.glb)** with the full character selected, including the armature and nested parts. Keep Blender's default **+Y Up** conversion. Disable **Animations** for the game copy. Avoid applying transforms to the armature or rigid joint objects. For Factory Keat, the hat and cane under **ScriptedPropsReference** are staging references. The game uses its scripted props so the hat still appears on cue.
4. Put the resulting file into `public/models/characters/`. Add its filename under the character's exact name in `public/models/characters/manifest.json`, for example:

   ```json
   {
     "Moss": "moss-edited.glb",
     "HR Keat": "hr-keat-edited.glb"
   }
   ```

5. Run `npm run dev` and reload Keatland. A name such as **Moss** covers his hub and story appearances. Check walking, seated poses and prop alignment in the scenes you changed. An incompatible file produces a console warning and the procedural model stays in use. Remove the manifest entry to restore the original visuals. Use this character manifest for articulated edits, since the generic prop manifest mounts a model without driving its armature.

To regenerate the originals, open **/character-assets/export.html** on the Vite development server, choose a character, and select **Download GLB**. The export page instantiates the real source models. Its rigid part names identify source objects that originally lacked names.
