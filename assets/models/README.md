# Modelos 3D Reales (.glb / .gltf) — New Mu (Three.js Engine)

El motor gráfico de **New Mu** corre sobre **Three.js (WebGL2 + PBR + UnrealBloomPass + GLTFLoader)** y soporta modelos 3D reales en formato `.glb` con animaciones esqueléticas (`Idle`, `Walk`/`Run`, `Attack`).

## Cómo agregar modelos 3D reales (Mixamo, Sketchfab, Blender, PolyPizza, Quaternius)

1. Copia tu archivo `.glb` dentro de esta carpeta (`assets/models/`), por ejemplo `assets/models/kundun.glb` o `assets/models/knight.glb`.
2. Regístralo en `assets/models/manifest.json`:

```json
{
  "models": {
    "dk": { "url": "assets/models/knight.glb", "height": 2.1, "yawOffset": 0 },
    "kundun_boss": { "url": "assets/models/kundun.glb", "height": 5.4, "yawOffset": 0 },
    "budge_dragon": { "url": "assets/models/dragon.glb", "height": 2.3, "yawOffset": 0 }
  }
}
```

3. Recarga el navegador: el motor normaliza automáticamente escala, pivote en el suelo, sombras `PCFSoftShadowMap`, reflejos PBR HDR (`RoomEnvironment`) y clips de animación (`AnimationMixer`).

### Claves soportadas
- **Clases de jugadores**: `dk`, `dw`, `fe`, `mg`, `dl`, `sum`, `rf`
- **Jefes y monstruos**: cualquier `tplId` de `src/data/world.js` (`budge_dragon`, `bull_fighter`, `skeleton_war`, `lich_elite`, `bc_boss`, `kundun_boss`, `maya_nightmare`, `selupan_boss`, etc.)
- **NPCs**: cualquier `id` de NPC (`npc_commander`, `npc_goblin`, `npc_auction`, `npc_archangel`, `npc_battlemaster`)

Si una clave no tiene `.glb` asignado, el motor renderiza automáticamente el rig 3D PBR esculpido en Three.js.
