# MU: Crónicas de Lorencia (Season 6 × World of Warcraft — Multijugador 3D en 1ª Persona)

MMORPG jugable en **3D Primera Persona** construido **desde cero** (motor WebGL propio, audio procedural Web Audio API, texturas dinámicas y **servidor multijugador Node.js + WebSockets RFC 6455 con cero dependencias externas**), que fusiona **MU Online Season 6** con las mecánicas y progresión sin resets de **World of Warcraft**.

## Probar la interfaz

Usá Node.js 22.13 o superior. Ejecutá `npm start` en la carpeta del proyecto y abrí [el juego en el navegador](http://localhost:4173). El paquete incluye el cliente compilado. Para volver a compilarlo después de editar el código, ejecutá `npm ci` y luego `npm run build`. El servidor sirve la interfaz desde `public/` y los recursos gráficos desde `assets/`.

- Elegí una clase con los retratos o las flechas. Tocá una habilidad para consultar su descripción y el botón **Modelo 3D** para ver al personaje en el mundo. El juego requiere WebGL 2.
- **Mi cuenta** permite registrarse e iniciar sesión. Los invitados pueden continuar una partida local en el mismo navegador. Al crear una cuenta se inicia un personaje de nivel 1.
- Durante la partida, usá el menú inferior para abrir las secciones y **Esc** para volver. En el celular podés desplazar el menú con el dedo. El botón de ajustes reúne cámara, gráficos, audio y guardado.
- Los retratos, paisajes e iconos se encuentran en `assets/ui/`. El selector se configura en `src/ui/creation.js` y la navegación compartida en `src/ui/art.js`. Ejecutá `npm test` para verificar los recursos y la lógica del juego.

## Características Multijugador Online

- **Jugadores reales en 3D**: caminando, atacando y luciendo sus **Alas Season 6 (Lv.1–Lv.3)** con nameplates WoW y marcadores en el minimapa.
- **Mundo y Jefes de Banda sincronizados**: los monstruos, élites y jefes (**Blood Castle**, **Lord of Kundun en Kalima**, **Nightmare/Maya & Selupan en Kanturu**) son compartidos; los aliados que participan reciben **+15% XP Co-op**, progreso de misión y **Botín Personal**.
- **Curas y Auras Co-op**: *Greater Heal* y *Aura de Noria* (Fairy Elf) y *Critical Damage* (Dark Lord) benefician a aliados de facción cercanos.
- **PvP Real en Valle de Loren**: **Alianza de la Luz** vs **Legión de Kundun** peleando directamente jugador contra jugador por 3 altares compartidos, Puntos de Honor y Rangos PvP.
- **Casa de Subastas Jugador-a-Jugador** (con pago de Zen en vivo u offline al reconectar), **Chat Global en tiempo real** y **Cuentas persistentes** con contraseñas hasheadas (`crypto.scrypt`) en `server/data/realm.sqlite`.

---

## Despliegue en tu VPS (junto al proyecto del casino)

El servidor usa los módulos integrados de Node.js y escucha en el puerto 4173 por defecto.

### Opción 1 — Docker Compose (Recomendado)
```bash
cd mu-s6-warcraft
docker compose up -d --build
```
Verifica que responde:
```bash
curl http://127.0.0.1:4173/health
```

### Opción 2 — PM2 (sin Docker, requiere Node 22.13+)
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
