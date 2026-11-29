# MU: Crónicas de Lorencia (Season 6 × World of Warcraft — Multijugador 3D en 1ª Persona)

MMORPG jugable en **3D Primera Persona** construido **desde cero** (motor WebGL propio, audio procedural Web Audio API, texturas dinámicas y **servidor multijugador Node.js + WebSockets RFC 6455 con cero dependencias externas**), que fusiona **MU Online Season 6** con las mecánicas y progresión sin resets de **World of Warcraft**.

## Características Multijugador Online

- **Jugadores reales en 3D**: caminando, atacando y luciendo sus **Alas Season 6 (Lv.1–Lv.3)** con nameplates WoW y marcadores en el minimapa.
- **Mundo y Jefes de Banda sincronizados**: los monstruos, élites y jefes (**Blood Castle**, **Lord of Kundun en Kalima**, **Nightmare/Maya & Selupan en Kanturu**) son compartidos; los aliados que participan reciben **+15% XP Co-op**, progreso de misión y **Botín Personal**.
- **Curas y Auras Co-op**: *Greater Heal* y *Aura de Noria* (Fairy Elf) y *Critical Damage* (Dark Lord) benefician a aliados de facción cercanos.
- **PvP Real en Valle de Loren**: **Alianza de la Luz** vs **Legión de Kundun** peleando directamente jugador contra jugador por 3 altares compartidos, Puntos de Honor y Rangos PvP.
- **Casa de Subastas Jugador-a-Jugador** (con pago de Zen en vivo u offline al reconectar), **Chat Global en tiempo real** y **Cuentas persistentes** con contraseñas hasheadas (`crypto.scryptSync`) en `server/data/realm_db.json`.

---

## Despliegue en tu VPS (junto al proyecto del casino)

**Cero `npm install`, ~45 MB en Docker, máximo 256 MB RAM y puerto aislado `127.0.0.1:4173`.**

### Opción 1 — Docker Compose (Recomendado)
```bash
cd mu-s6-warcraft
docker compose up -d --build
```
Verifica que responde:
```bash
curl http://127.0.0.1:4173/health
```

### Opción 2 — PM2 (sin Docker, requiere Node 18+)
```bash
cd mu-s6-warcraft
pm2 start deploy/ecosystem.config.cjs
pm2 save
```

### Conectar al Nginx que ya usa el casino
- **Subdominio (`https://mu.tudominio.com`)**: usa `deploy/nginx-subdomain.conf` y luego `sudo certbot --nginx -d mu.tudominio.com`.
- **Subruta en el mismo dominio del casino (`https://tudominio.com/mu/`)**: pega el bloque de `deploy/nginx-subpath.conf` dentro de tu `server { ... }` existente y recarga Nginx (`sudo nginx -t && sudo systemctl reload nginx`).

---

## Controles

- `W A S D`: Moverse | `Shift`: Correr | `Espacio`: Saltar
- Arrastrar ratón (o **Modo Ratón FPS** / doble clic): Girar cámara en 1ª Persona
- `TAB` o clic en enemigo/rival PvP: Seleccionar objetivo
- `1–6`: Habilidades (`4` interrumpe casteos de Jefes para toda la banda) | `Q` / `E`: Pociones HP / MP
- `F`: Interactuar con NPCs y Portales | `V`: Alternar 1ª / 3ª Persona
- `C` Personaje • `B` Mochila/Joyas • `N` Talentos • `L` Misiones/Rep • `I` Raids/PvP • `G` Chaos Machine • `H` Subastas • `O` Jugadores Online • `M` Mapa
