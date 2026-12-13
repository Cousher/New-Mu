// MU Online Season 6 x World of Warcraft — All 7 Classes, Skills, Talent Trees & Master Tree

export const FACTION_DATA = {
  alliance: {
    id: 'alliance',
    name: 'Alianza de la Luz',
    short: 'Luz',
    motto: 'Por el Arcángel y los Reinos de Lorencia y Noria',
    color: '#4ea8ff',
    accent: '#d9b45a',
    hub: 'lorencia',
    emblem: 'shield'
  },
  legion: {
    id: 'legion',
    name: 'Legión de Kundun',
    short: 'Legión',
    motto: 'Poder absoluto desde Devias hasta el Abismo de Kalima',
    color: '#ff5252',
    accent: '#c87aff',
    hub: 'lorencia',
    emblem: 'skull'
  }
};

export const CLASS_DATA = {
  dk: {
    id: 'dk',
    name: 'Dark Knight',
    title: 'Blade Master',
    role: 'Tanque / DPS Cuerpo a Cuerpo',
    resource: 'Furia / Maná',
    resourceColor: '#ea580c',
    color: '#d66b4c',
    weaponType: 'sword_shield',
    armorType: 'Placas Pesadas',
    description: 'Guerrero de vanguardia de Lorencia. Domina espada y escudo para tanquear jefes de banda o desata tornados de acero con Twisting Slash.',
    baseStats: { hp: 220, mp: 90, ap: 22, sp: 6, armor: 38, crit: 9, haste: 4 },
    perLevel: { hp: 26, mp: 6, ap: 4.5, sp: 1, armor: 5.2, crit: 0.2 },
    baseMuStats: { str: 28, agi: 20, vit: 25, ene: 10, cmd: 0 },
    autoStatPlan: { str: 0.45, agi: 0.25, vit: 0.25, ene: 0.05 },
    combo: { seq: [0, 1, 2], name: 'Combo Blade Master', color: '#38bdf8' },
    proc: { slot: 2, name: 'Muerte Súbita', desc: 'Death Stab gratis, sin cooldown y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'banner_lorencia', kind: 'debuff_phys', name: 'Estandarte de Lorencia', key: 'X', cd: 90, color: '#f97316', desc: 'Utilidad de Banda: Taunt, -15% daño recibido al Grupo (12s) y +8% Daño Físico sobre el Jefe (15s).' },
    skills: [
      { id: 'cyclone', name: 'Cyclone Slash', key: '1', icon: 'sword', desc: 'Tajo giratorio rápido que inflige daño físico, aplica Marca Física (+6% daño) y genera amenaza (Taunt).', dmgMult: 1.35, cd: 1.5, mp: 8, range: 5.5, taunt: true, threatMult: 2.2, raidDebuff: 'phys_vuln', type: 'melee', vfx: 'slash', color: '#ff944d' },
      { id: 'twisting', name: 'Twisting Slash', key: '2', icon: 'whirl', desc: 'Gira tu espada en 360° dañando a todos los enemigos cercanos.', dmgMult: 1.65, cd: 4.5, mp: 18, range: 6.5, aoe: 6.5, threatMult: 1.8, type: 'aoe', vfx: 'twisting', color: '#ff6622' },
      { id: 'deathstab', name: 'Death Stab', key: '3', icon: 'pierce', desc: 'Estocada concentrada con alta probabilidad de Golpe Crítico y Daño Excelente.', dmgMult: 2.35, cd: 6.0, mp: 22, range: 6.0, bonusCrit: 25, type: 'melee', vfx: 'stab', color: '#ff3333' },
      { id: 'rageful', name: 'Rageful Blow', key: '4', icon: 'slam', desc: 'Golpe sísmico que aturde 2.5s, provoca (Taunt) e INTERRUMPE el casteo enemigo.', dmgMult: 1.5, cd: 10.0, mp: 20, range: 6.0, aoe: 5.5, stun: 2.5, interrupt: true, taunt: true, threatMult: 2.8, type: 'aoe', vfx: 'quake', color: '#ffaa22' },
      { id: 'swell', name: 'Swell Life', key: '5', icon: 'heart', desc: 'Aumenta tu Vida Máxima un 30% y restaura 25% de HP durante 25s (compartido en Grupo).', cd: 20.0, mp: 25, range: 0, type: 'buff', partyShare: true, healPct: 0.25, buff: { id: 'swell', name: 'Swell Life', dur: 25, hpMult: 1.3 }, vfx: 'aura_gold', color: '#ffd24d' },
      { id: 'fortress', name: 'Escudo del Dragón', key: '6', icon: 'shield', desc: 'Mitigación de Tanque: reduce el daño recibido un 45% durante 8s.', cd: 28.0, mp: 15, range: 0, type: 'buff', buff: { id: 'fortress', name: 'Escudo Dragón', dur: 8, dmgTakenMult: 0.55 }, vfx: 'shield', color: '#4da6ff' }
    ],
    trees: [
      {
        id: 'prot', name: 'Guardián (Tanque)', role: 'Tanque',
        nodes: [
          { id: 'dk_p1', name: 'Placas de Dragón', max: 3, desc: '+12% Armadura por rango.', stat: 'armorPct', val: 0.12 },
          { id: 'dk_p2', name: 'Corazón de Lorencia', max: 3, desc: '+10% Vida máxima por rango.', stat: 'hpPct', val: 0.10 },
          { id: 'dk_p3', name: 'Bloqueo Impenetrable', max: 2, desc: '-6% daño recibido por rango.', stat: 'dmgRed', val: 0.06 },
          { id: 'dk_p4', name: 'Aegis del Blade Master', max: 1, req: 4, desc: 'Capstone: Swell Life otorga +20% Armadura extra y +10% curación adicional.', stat: 'capstone_tank', val: 1 }
        ]
      },
      {
        id: 'fury', name: 'Furia (DPS)', role: 'DPS',
        nodes: [
          { id: 'dk_f1', name: 'Filo Implacable', max: 3, desc: '+8% Poder de Ataque por rango.', stat: 'apPct', val: 0.08 },
          { id: 'dk_f2', name: 'Torbellino Maestro', max: 3, desc: '+12% daño a habilidades de espada por rango.', stat: 'skillDmg', val: 0.12 },
          { id: 'dk_f3', name: 'Combo Maestro DK', max: 2, desc: '+6% Golpe Crítico por rango.', stat: 'critFlat', val: 6 },
          { id: 'dk_f4', name: 'Espada Carmesí', max: 1, req: 4, desc: 'Capstone: +15% probabilidad de Daño Excelente (+85% daño).', stat: 'excRate', val: 15 }
        ]
      },
      {
        id: 'blood', name: 'Sangre (Híbrido)', role: 'Bruiser',
        nodes: [
          { id: 'dk_b1', name: 'Sed de Batalla', max: 3, desc: 'Robas 4% de vida del daño infligido por rango.', stat: 'leech', val: 0.04 },
          { id: 'dk_b2', name: 'Celeridad Marcial', max: 3, desc: '+6% Velocidad/Celeridad por rango.', stat: 'hasteFlat', val: 6 },
          { id: 'dk_b3', name: 'Furia Inagotable', max: 2, desc: '-12% enfriamiento de habilidades por rango.', stat: 'cdr', val: 0.12 },
          { id: 'dk_b4', name: 'Voluntad Inmortal', max: 1, req: 4, desc: 'Capstone: +18% daño cuando tu salud está bajo 50%.', stat: 'lowHpDmg', val: 0.18 }
        ]
      }
    ]
  },

  dw: {
    id: 'dw',
    name: 'Dark Wizard',
    title: 'Grand Master',
    role: 'DPS Mágico / Control',
    resource: 'Maná',
    resourceColor: '#3b82f6',
    color: '#4f9eff',
    weaponType: 'staff',
    armorType: 'Tela Arcana',
    description: 'Archimago de los antiguos pergaminos de MU. Invoca Espíritus Malignos, tormentas de escarcha y teletransporte táctico para dominar el campo de batalla.',
    baseStats: { hp: 145, mp: 185, ap: 8, sp: 27, armor: 18, crit: 12, haste: 8 },
    perLevel: { hp: 16, mp: 15, ap: 1, sp: 5.3, armor: 2.2, crit: 0.25 },
    baseMuStats: { str: 14, agi: 18, vit: 15, ene: 35, cmd: 0 },
    autoStatPlan: { str: 0.05, agi: 0.20, vit: 0.15, ene: 0.60 },
    combo: { seq: [0, 2, 3], name: 'Combo del Gran Maestro', color: '#60a5fa' },
    proc: { slot: 3, name: 'Buena Racha', desc: 'Meteorite instantáneo, 0 MP y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'time_warp', kind: 'bloodlust', name: 'Distorsión Temporal', key: 'X', cd: 180, color: '#38bdf8', desc: 'Furia de Banda: +25% Celeridad, +15% Daño y +15% Velocidad a todo el Grupo por 20s (Saciado 120s).' },
    skills: [
      { id: 'energyball', name: 'Energy Ball', key: '1', icon: 'orb', desc: 'Proyectil arcano rápido que atraviesa la defensa mágica.', dmgMult: 1.35, cd: 1.2, mp: 12, range: 24, cast: 0.4, type: 'ranged', vfx: 'arcane', color: '#4da6ff' },
      { id: 'evilspirit', name: 'Evil Spirit', key: '2', icon: 'spirits', desc: 'Desata dragones espectrales oscuros alrededor de ti en área masiva.', dmgMult: 1.75, cd: 4.0, mp: 26, range: 18, aoe: 10.5, cast: 0.6, type: 'aoe', vfx: 'evilspirit', color: '#7a5cff' },
      { id: 'icestorm', name: 'Ice Storm', key: '3', icon: 'frost', desc: 'Lluvia de témpanos sobre el objetivo que ralentiza 50% por 5s.', dmgMult: 1.9, cd: 7.0, mp: 30, range: 24, aoe: 7.5, slow: 5, cast: 0.7, type: 'ranged_aoe', vfx: 'ice', color: '#70e4ff' },
      { id: 'meteor', name: 'Meteorite', key: '4', icon: 'meteor', desc: 'Invoca un meteorito devastador que INTERRUMPE y aturde 2s.', dmgMult: 2.5, cd: 9.0, mp: 36, range: 25, cast: 1.1, stun: 2.0, interrupt: true, type: 'ranged', vfx: 'fire', color: '#ff6a2b' },
      { id: 'soulbarrier', name: 'Soul Barrier', key: '5', icon: 'barrier', desc: 'Escudo de maná legendario: reduce el daño recibido 40% por 20s (otorga Barrera -22% daño al Grupo).', cd: 22.0, mp: 35, range: 0, type: 'buff', partyShare: true, buff: { id: 'soulbarrier', name: 'Soul Barrier', dur: 20, dmgTakenMult: 0.60 }, vfx: 'aura_blue', color: '#5ce1ff' },
      { id: 'teleport', name: 'Teleport', key: '6', icon: 'blink', desc: 'Teletransporte instantáneo 12 metros hacia adelante para esquivar mecánicas.', cd: 9.0, mp: 18, range: 0, type: 'blink', dist: 12, vfx: 'blink', color: '#a8d8ff' }
    ],
    trees: [
      {
        id: 'arcane', name: 'Arcano (Evil Spirit)', role: 'DPS',
        nodes: [
          { id: 'dw_a1', name: 'Sabiduría de Kundun', max: 3, desc: '+9% Poder con Hechizos por rango.', stat: 'spPct', val: 0.09 },
          { id: 'dw_a2', name: 'Espíritus Desatados', max: 3, desc: '+12% daño en habilidades mágicas por rango.', stat: 'skillDmg', val: 0.12 },
          { id: 'dw_a3', name: 'Claridad Mental', max: 2, desc: '+8% Celeridad de casteo por rango.', stat: 'hasteFlat', val: 8 },
          { id: 'dw_a4', name: 'Nova del Gran Maestro', max: 1, req: 4, desc: 'Capstone: +16% Daño Excelente en hechizos.', stat: 'excRate', val: 16 }
        ]
      },
      {
        id: 'frost', name: 'Escarcha (Control)', role: 'Control',
        nodes: [
          { id: 'dw_f1', name: 'Corazón de Devias', max: 3, desc: '+6% Crítico mágico por rango.', stat: 'critFlat', val: 6 },
          { id: 'dw_f2', name: 'Armadura Glacial', max: 3, desc: '+12% Armadura y +6% HP por rango.', stat: 'hpPct', val: 0.06, stat2: 'armorPct', val2: 0.12 },
          { id: 'dw_f3', name: 'Frío Penetrante', max: 2, desc: '-12% enfriamiento de hechizos por rango.', stat: 'cdr', val: 0.12 },
          { id: 'dw_f4', name: 'Cero Absoluto', max: 1, req: 4, desc: 'Capstone: +22% daño contra enemigos ralentizados o aturdidos.', stat: 'ccBonus', val: 0.22 }
        ]
      },
      {
        id: 'barrier', name: 'Égida (Soporte)', role: 'Soporte',
        nodes: [
          { id: 'dw_b1', name: 'Barrera Reforzada', max: 3, desc: '-5% daño recibido pasivo por rango.', stat: 'dmgRed', val: 0.05 },
          { id: 'dw_b2', name: 'Flujo de Maná', max: 3, desc: '+18% Maná máximo y regeneración por rango.', stat: 'mpPct', val: 0.18 },
          { id: 'dw_b3', name: 'Sifón Arcano', max: 2, desc: 'Recuperas 4% de vida del daño mágico por rango.', stat: 'leech', val: 0.04 },
          { id: 'dw_b4', name: 'Maestro del Portal', max: 1, req: 4, desc: 'Capstone: +15% velocidad de movimiento pasiva.', stat: 'moveSpd', val: 0.15 }
        ]
      }
    ]
  },

  fe: {
    id: 'fe',
    name: 'Fairy Elf',
    title: 'High Elf',
    role: 'Healer / DPS Tiradora',
    resource: 'Maná / Gracia',
    resourceColor: '#22c55e',
    color: '#57e389',
    weaponType: 'bow',
    armorType: 'Cuero Élfico',
    description: 'Centinela de Noria. Combina disparos precisos de arco a distancia con el arsenal de curación y auras más valioso para mazmorras y bandas.',
    baseStats: { hp: 165, mp: 160, ap: 22, sp: 22, armor: 24, crit: 14, haste: 10 },
    perLevel: { hp: 18, mp: 12, ap: 4.2, sp: 4.2, armor: 3.1, crit: 0.3 },
    baseMuStats: { str: 18, agi: 30, vit: 18, ene: 22, cmd: 0 },
    autoStatPlan: { str: 0.10, agi: 0.45, vit: 0.15, ene: 0.30 },
    combo: { seq: [0, 1, 5], name: 'Combo de la Alta Elfa', color: '#4ade80' },
    proc: { slot: 5, name: 'Tiro Preciso', desc: 'Penetration instantáneo, 0 MP y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'grace_rebirth', kind: 'battlerez', name: 'Gracia de Renacimiento', key: 'X', cd: 180, color: '#4ade80', desc: 'Resurrección en Combate: cura 55% HP al Grupo y otorga Pacto de Renacimiento (auto-revive con 55% HP/SD).' },
    skills: [
      { id: 'tripleshot', name: 'Triple Shot', key: '1', icon: 'arrow', desc: 'Dispara tres flechas rápidas de luz.', dmgMult: 1.35, cd: 1.2, mp: 10, range: 26, type: 'ranged', vfx: 'arrow', color: '#7dffb3' },
      { id: 'multishot', name: 'Multi-Shot', key: '2', icon: 'volley', desc: 'Abanico de flechas luminosas que golpea a todos frente a ti.', dmgMult: 1.7, cd: 4.5, mp: 20, range: 22, aoe: 8.0, type: 'ranged_aoe', vfx: 'arrow', color: '#45f59c' },
      { id: 'icearrow', name: 'Ice Arrow', key: '3', icon: 'frost', desc: 'Flecha congelante que aturde 3s e INTERRUMPE el casteo.', dmgMult: 2.0, cd: 8.5, mp: 22, range: 26, stun: 3.0, interrupt: true, type: 'ranged', vfx: 'ice', color: '#7eeeff' },
      { id: 'heal', name: 'Greater Heal', key: '4', icon: 'heal', desc: 'Sanación de Noria: restaura 42% de tu salud y 35% a aliados del Grupo.', cd: 5.5, mp: 24, range: 0, type: 'heal', partyShare: true, healPct: 0.42, vfx: 'heal', color: '#55ff99' },
      { id: 'elvenbuff', name: 'Aura de Noria', key: '5', icon: 'wings', desc: 'Greater Damage + Defense: +25% daño y +25% armadura por 30s (compartido en Grupo).', cd: 22.0, mp: 28, range: 0, type: 'buff', partyShare: true, buff: { id: 'elvenbuff', name: 'Aura de Noria', dur: 30, dmgMult: 1.25, armorMult: 1.25 }, vfx: 'aura_green', color: '#a8ff60' },
      { id: 'penetration', name: 'Penetration', key: '6', icon: 'pierce', desc: 'Flecha perforante cargada que ignora parte de la armadura.', dmgMult: 2.75, cd: 10.0, mp: 28, range: 28, cast: 0.8, bonusCrit: 20, type: 'ranged', vfx: 'pierce', color: '#ffe066' }
    ],
    trees: [
      {
        id: 'grace', name: 'Gracia (Healer)', role: 'Healer',
        nodes: [
          { id: 'fe_g1', name: 'Bendición del Bosque', max: 3, desc: '+15% poder de curación y +8% SP por rango.', stat: 'healPct', val: 0.15 },
          { id: 'fe_g2', name: 'Fuente de Noria', max: 3, desc: '+16% Maná y regeneración por rango.', stat: 'mpPct', val: 0.16 },
          { id: 'fe_g3', name: 'Pureza Élfica', max: 2, desc: '-12% enfriamiento de curas y auras por rango.', stat: 'cdr', val: 0.12 },
          { id: 'fe_g4', name: 'Luz de la Alta Elfa', max: 1, req: 4, desc: 'Capstone: -12% daño recibido y +15% curación.', stat: 'dmgRed', val: 0.12, stat2: 'healPct', val2: 0.15 }
        ]
      },
      {
        id: 'marksman', name: 'Puntería (DPS)', role: 'DPS',
        nodes: [
          { id: 'fe_m1', name: 'Ojo de Halcón', max: 3, desc: '+6% Golpe Crítico por rango.', stat: 'critFlat', val: 6 },
          { id: 'fe_m2', name: 'Arco Celestial', max: 3, desc: '+9% Poder de Ataque por rango.', stat: 'apPct', val: 0.09 },
          { id: 'fe_m3', name: 'Flecha Infinita', max: 2, desc: '+8% Celeridad de disparo por rango.', stat: 'hasteFlat', val: 8 },
          { id: 'fe_m4', name: 'Tiro Excelente', max: 1, req: 4, desc: 'Capstone: +18% probabilidad de Daño Excelente.', stat: 'excRate', val: 18 }
        ]
      },
      {
        id: 'warden', name: 'Centinela (Ágil)', role: 'Movilidad',
        nodes: [
          { id: 'fe_w1', name: 'Paso del Viento', max: 3, desc: '+7% Velocidad de movimiento por rango.', stat: 'moveSpd', val: 0.07 },
          { id: 'fe_w2', name: 'Vigor Silvestre', max: 3, desc: '+9% Vida máxima por rango.', stat: 'hpPct', val: 0.09 },
          { id: 'fe_w3', name: 'Vampirismo de Savia', max: 2, desc: '4% robo de vida en cada disparo por rango.', stat: 'leech', val: 0.04 },
          { id: 'fe_w4', name: 'Cazadora de Jefes', max: 1, req: 4, desc: 'Capstone: +20% daño contra Élites, Dragones Dorados y Jefes.', stat: 'bossDmg', val: 0.20 }
        ]
      }
    ]
  },

  mg: {
    id: 'mg',
    name: 'Magic Gladiator',
    title: 'Duel Master',
    role: 'DPS Híbrido (Espada + Magia)',
    resource: 'Energía Rúnica',
    resourceColor: '#c084fc',
    color: '#a875ff',
    weaponType: 'runeblade',
    armorType: 'Malla Rúnica',
    description: 'Maestro híbrido que fusiona la ferocidad del Dark Knight con la destrucción arcana del Dark Wizard. Letal en cuerpo a cuerpo y media distancia.',
    baseStats: { hp: 195, mp: 145, ap: 23, sp: 23, armor: 30, crit: 13, haste: 9 },
    perLevel: { hp: 22, mp: 10, ap: 4.5, sp: 4.5, armor: 3.9, crit: 0.25 },
    baseMuStats: { str: 26, agi: 24, vit: 22, ene: 26, cmd: 0 },
    autoStatPlan: { str: 0.35, agi: 0.20, vit: 0.15, ene: 0.30 },
    combo: { seq: [0, 2, 1], name: 'Combo Duel Master', color: '#c084fc' },
    proc: { slot: 1, name: 'Máquina Rúnica', desc: 'Flame Strike sin cooldown, 0 MP y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'runic_brand', kind: 'debuff_magic', name: 'Marca Rúnica Arcana', key: 'X', cd: 90, color: '#c084fc', desc: 'Utilidad de Banda: marca al Jefe (+8% Daño Mágico y Físico recibido 15s) y otorga +10% Crítico al Grupo (12s).' },
    skills: [
      { id: 'powerslash', name: 'Power Slash', key: '1', icon: 'slash', desc: 'Lanza una onda rúnica a media distancia que aplica Marca Arcana (+6% daño mágico recibido).', dmgMult: 1.45, cd: 1.4, mp: 12, range: 16, raidDebuff: 'magic_vuln', type: 'ranged', vfx: 'runeslash', color: '#b47aff' },
      { id: 'flamestrike', name: 'Flame Strike', key: '2', icon: 'fire', desc: 'Tajo infernal en cono que quema a todos los enemigos cercanos.', dmgMult: 1.85, cd: 4.5, mp: 20, range: 8.0, aoe: 7.5, type: 'aoe', vfx: 'fire', color: '#ff5533' },
      { id: 'fireslash', name: 'Fire Slash', key: '3', icon: 'pierce', desc: 'Rompe la armadura del objetivo (-25% defensa para todo el grupo) e inflige gran daño.', dmgMult: 2.1, cd: 6.5, mp: 22, range: 7.0, debuff: 'sunder', type: 'melee', vfx: 'fire', color: '#ff8833' },
      { id: 'gigantic', name: 'Gigantic Storm', key: '4', icon: 'storm', desc: 'Tormenta eléctrica alrededor de ti que aturde 2s e INTERRUMPE.', dmgMult: 2.0, cd: 9.0, mp: 30, range: 14, aoe: 9.5, stun: 2.0, interrupt: true, type: 'aoe', vfx: 'lightning', color: '#6ee7ff' },
      { id: 'runicsurge', name: 'Sobrecarga Rúnica', key: '5', icon: 'aura', desc: '+30% Daño Físico/Mágico + 15% Velocidad por 14s (otorga Pulso Rúnico +12% Vel/+10% Cel al Grupo).', cd: 22.0, mp: 25, range: 0, type: 'buff', partyShare: true, buff: { id: 'runicsurge', name: 'Sobrecarga Rúnica', dur: 14, dmgMult: 1.30, spdMult: 1.15 }, vfx: 'aura_purple', color: '#c084fc' },
      { id: 'darkflash', name: 'Paso Relámpago', key: '6', icon: 'blink', desc: 'Avanza como un rayo 11m golpeando al llegar.', cd: 10.0, mp: 18, range: 0, type: 'blink', dist: 11, vfx: 'lightning', color: '#8be9fd' }
    ],
    trees: [
      {
        id: 'strength', name: 'Espada Rúnica (Fuerza)', role: 'Melee DPS',
        nodes: [
          { id: 'mg_s1', name: 'Acero Oscuro', max: 3, desc: '+9% Poder de Ataque por rango.', stat: 'apPct', val: 0.09 },
          { id: 'mg_s2', name: 'Corte Abrasador', max: 3, desc: '+12% daño de habilidades por rango.', stat: 'skillDmg', val: 0.12 },
          { id: 'mg_s3', name: 'Golpe Letal', max: 2, desc: '+7% Crítico por rango.', stat: 'critFlat', val: 7 },
          { id: 'mg_s4', name: 'Maestro Duelista', max: 1, req: 4, desc: 'Capstone: +16% Daño Excelente.', stat: 'excRate', val: 16 }
        ]
      },
      {
        id: 'energy', name: 'Tormenta (Energía)', role: 'Spell DPS',
        nodes: [
          { id: 'mg_e1', name: 'Conductor Arcano', max: 3, desc: '+9% Poder Mágico por rango.', stat: 'spPct', val: 0.09 },
          { id: 'mg_e2', name: 'Relámpago Vivo', max: 3, desc: '+7% Celeridad por rango.', stat: 'hasteFlat', val: 7 },
          { id: 'mg_e3', name: 'Eco de Tormenta', max: 2, desc: '-12% enfriamientos por rango.', stat: 'cdr', val: 0.12 },
          { id: 'mg_e4', name: 'Tempestad Eterna', max: 1, req: 4, desc: 'Capstone: 8% robo de vida con hechizos y espadas.', stat: 'leech', val: 0.08 }
        ]
      },
      {
        id: 'ward', name: 'Égida Rúnica', role: 'Supervivencia',
        nodes: [
          { id: 'mg_w1', name: 'Cuerpo Templado', max: 3, desc: '+10% Vida máxima por rango.', stat: 'hpPct', val: 0.10 },
          { id: 'mg_w2', name: 'Armadura Sin Yelmo', max: 3, desc: '+12% Armadura por rango.', stat: 'armorPct', val: 0.12 },
          { id: 'mg_w3', name: 'Voluntad Férrea', max: 2, desc: '-6% daño recibido por rango.', stat: 'dmgRed', val: 0.06 },
          { id: 'mg_w4', name: 'Ejecutor Rúnico', max: 1, req: 4, desc: 'Capstone: +18% daño a objetivos bajo 45% HP.', stat: 'execute', val: 0.18 }
        ]
      }
    ]
  },

  dl: {
    id: 'dl',
    name: 'Dark Lord',
    title: 'Lord Emperor',
    role: 'Líder de Banda / DPS Comando',
    resource: 'Comando / Maná',
    resourceColor: '#f59e0b',
    color: '#f5b041',
    weaponType: 'scepter',
    armorType: 'Placas Reales',
    description: 'Emperador del campo de batalla y señor de los clanes. Empuña cetro real, comanda su Cuervo Oscuro y potencia el daño crítico de toda la batalla.',
    baseStats: { hp: 205, mp: 155, ap: 24, sp: 18, armor: 34, crit: 15, haste: 7 },
    perLevel: { hp: 23, mp: 11, ap: 4.8, sp: 3.6, armor: 4.5, crit: 0.3 },
    baseMuStats: { str: 24, agi: 20, vit: 20, ene: 18, cmd: 25 },
    autoStatPlan: { str: 0.30, agi: 0.20, vit: 0.15, ene: 0.15, cmd: 0.20 },
    combo: { seq: [0, 1, 3], name: 'Combo Lord Emperor', color: '#facc15' },
    proc: { slot: 3, name: 'Furia del Cuervo', desc: 'Dark Raven sin cooldown, 0 MP y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'emperor_bloodlust', kind: 'bloodlust', name: 'Grito del Emperador', key: 'X', cd: 180, color: '#facc15', desc: 'Furia Imperial de Banda: +25% Celeridad, +15% Daño y +15% Velocidad a todo el Grupo por 20s (Saciado 120s).' },
    skills: [
      { id: 'fireburst', name: 'Fire Burst', key: '1', icon: 'fire', desc: 'Cadenas de fuego imperial caen del cielo sobre tu objetivo.', dmgMult: 1.5, cd: 1.4, mp: 12, range: 22, type: 'ranged', vfx: 'fire', color: '#ffae33' },
      { id: 'chaotic', name: 'Chaotic Diseier', key: '2', icon: 'volley', desc: 'Ráfaga frenética de proyectiles oscuros en área.', dmgMult: 1.9, cd: 4.5, mp: 24, range: 20, aoe: 7.5, type: 'ranged_aoe', vfx: 'darkfire', color: '#ff6e2b' },
      { id: 'earthshake', name: 'Earthshake', key: '3', icon: 'slam', desc: 'Golpe del Corcel Oscuro: onda expansiva que aturde 2.5s e INTERRUMPE.', dmgMult: 1.8, cd: 9.0, mp: 24, range: 8.5, aoe: 8.5, stun: 2.5, interrupt: true, taunt: true, type: 'aoe', vfx: 'quake', color: '#e6b800' },
      { id: 'raven', name: 'Dark Raven', key: '4', icon: 'wings', desc: 'Tu Cuervo Oscuro ataca con furia ignorando defensa y robando vida.', dmgMult: 2.3, cd: 7.0, mp: 20, range: 25, bonusCrit: 25, leechBonus: 0.35, type: 'ranged', vfx: 'dark', color: '#a366ff' },
      { id: 'critaura', name: 'Critical Damage', key: '5', icon: 'crown', desc: 'Aura Imperial: +35% Crítico y +20% Daño por 24s (compartido en Grupo).', cd: 25.0, mp: 30, range: 0, type: 'buff', partyShare: true, buff: { id: 'critaura', name: 'Aura Imperial', dur: 24, critFlat: 35, dmgMult: 1.20 }, vfx: 'aura_gold', color: '#ffd700' },
      { id: 'decreed', name: 'Decreto Real', key: '6', icon: 'shield', desc: 'Restaura 28% HP y reduce daño recibido 35% por 10s.', cd: 22.0, mp: 24, range: 0, type: 'buff', healPct: 0.28, buff: { id: 'decreed', name: 'Decreto Real', dur: 10, dmgTakenMult: 0.65 }, vfx: 'aura_gold', color: '#ffcb47' }
    ],
    trees: [
      {
        id: 'emperor', name: 'Emperador (DPS)', role: 'DPS',
        nodes: [
          { id: 'dl_e1', name: 'Cetro Soberano', max: 3, desc: '+9% Poder de Ataque por rango.', stat: 'apPct', val: 0.09 },
          { id: 'dl_e2', name: 'Fuego del Trono', max: 3, desc: '+12% daño en habilidades por rango.', stat: 'skillDmg', val: 0.12 },
          { id: 'dl_e3', name: 'Juicio Crítico', max: 2, desc: '+7% Crítico por rango.', stat: 'critFlat', val: 7 },
          { id: 'dl_e4', name: 'Corona de Sangre', max: 1, req: 4, desc: 'Capstone: +18% Daño Excelente.', stat: 'excRate', val: 18 }
        ]
      },
      {
        id: 'command', name: 'Comando (Cuervo/Banda)', role: 'Soporte',
        nodes: [
          { id: 'dl_c1', name: 'Vínculo del Cuervo', max: 3, desc: '+8% Celeridad y +5% robo de vida por rango.', stat: 'leech', val: 0.05, stat2: 'hasteFlat', val2: 8 },
          { id: 'dl_c2', name: 'Mando Supremo', max: 3, desc: '-10% enfriamientos por rango.', stat: 'cdr', val: 0.10 },
          { id: 'dl_c3', name: 'Presencia Imperial', max: 2, desc: '+10% Vida máxima por rango.', stat: 'hpPct', val: 0.10 },
          { id: 'dl_c4', name: 'Señor de Loren', max: 1, req: 4, desc: 'Capstone: +15% velocidad de movimiento y +15% Armadura.', stat: 'moveSpd', val: 0.15, stat2: 'armorPct', val2: 0.15 }
        ]
      },
      {
        id: 'citadel', name: 'Bastión (Tanque)', role: 'Off-Tank',
        nodes: [
          { id: 'dl_t1', name: 'Capa de Hierro', max: 3, desc: '+14% Armadura por rango.', stat: 'armorPct', val: 0.14 },
          { id: 'dl_t2', name: 'Égida del Caballo', max: 3, desc: '-5% daño recibido por rango.', stat: 'dmgRed', val: 0.05 },
          { id: 'dl_t3', name: 'Vitalidad Real', max: 2, desc: '+12% Vida máxima por rango.', stat: 'hpPct', val: 0.12 },
          { id: 'dl_t4', name: 'Trono Inamovible', max: 1, req: 4, desc: 'Capstone: +15% poder de curación de Decreto Real.', stat: 'healPct', val: 0.15 }
        ]
      }
    ]
  },

  sum: {
    id: 'sum',
    name: 'Summoner',
    title: 'Dimension Master',
    role: 'DPS Maldiciones / Robo de Vida',
    resource: 'Maná Abisal',
    resourceColor: '#e879f9',
    color: '#e56be8',
    weaponType: 'stick_book',
    armorType: 'Tela Mística',
    description: 'Hechicera de Elbeland con libro antiguo de invocación. Drena la vitalidad enemiga, desata Cadenas de Rayos y debilita jefes con maldiciones.',
    baseStats: { hp: 155, mp: 180, ap: 10, sp: 26, armor: 20, crit: 13, haste: 9 },
    perLevel: { hp: 17, mp: 14, ap: 1.2, sp: 5.2, armor: 2.5, crit: 0.25 },
    baseMuStats: { str: 14, agi: 20, vit: 18, ene: 34, cmd: 0 },
    autoStatPlan: { str: 0.05, agi: 0.20, vit: 0.15, ene: 0.60 },
    combo: { seq: [0, 1, 2], name: 'Combo Dimensional', color: '#e879f9' },
    proc: { slot: 2, name: 'Trance Abisal', desc: 'Red Storm sin cooldown, 0 MP y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'soulstone_abyss', kind: 'battlerez', name: 'Velo de Alma Abisal', key: 'X', cd: 180, color: '#e879f9', desc: 'Resurrección en Combate: restaura 45% HP al Grupo y aplica Pacto de Alma (auto-revive con 55% HP/SD).' },
    skills: [
      { id: 'drainlife', name: 'Drain Life', key: '1', icon: 'heart', desc: 'Drena la esencia del objetivo infligiendo daño y curándote 40% del daño.', dmgMult: 1.35, cd: 1.5, mp: 14, range: 23, leechBonus: 0.4, type: 'ranged', vfx: 'crimson', color: '#ff4d94' },
      { id: 'chain', name: 'Chain Lightning', key: '2', icon: 'storm', desc: 'Rayo carmesí que salta entre varios enemigos cercanos.', dmgMult: 1.85, cd: 4.0, mp: 24, range: 24, aoe: 8.5, type: 'ranged_aoe', vfx: 'lightning', color: '#ff55cc' },
      { id: 'redstorm', name: 'Red Storm', key: '3', icon: 'spirits', desc: 'Tormenta dimensional sangrienta alrededor de tu posición.', dmgMult: 2.0, cd: 6.5, mp: 28, range: 16, aoe: 9.0, type: 'aoe', vfx: 'crimson', color: '#ff2a55' },
      { id: 'sleep', name: 'Sleep / Curse', key: '4', icon: 'orb', desc: 'Maldice al enemigo aturdiéndolo 3s, INTERRUMPIENDO y reduciendo su ataque (-28% para todo el grupo).', dmgMult: 1.4, cd: 9.0, mp: 20, range: 24, stun: 3.0, interrupt: true, debuff: 'weakness', type: 'ranged', vfx: 'purple', color: '#c066ff' },
      { id: 'berserker', name: 'Berserker', key: '5', icon: 'aura', desc: 'Frenesí de Elbeland: +38% Daño Mágico durante 20s.', cd: 24.0, mp: 30, range: 0, type: 'buff', buff: { id: 'berserker', name: 'Berserker', dur: 20, dmgMult: 1.38 }, vfx: 'aura_purple', color: '#ff44aa' },
      { id: 'reflect', name: 'Damage Reflection', key: '6', icon: 'shield', desc: 'Escudo místico: reduce daño 35% y refleja 35% por 15s (compartido en Grupo como Reflejo Místico).', cd: 20.0, mp: 24, range: 0, type: 'buff', partyShare: true, buff: { id: 'reflect', name: 'Reflejo', dur: 15, dmgTakenMult: 0.65, reflect: 0.35 }, vfx: 'aura_purple', color: '#d966ff' }
    ],
    trees: [
      {
        id: 'curse', name: 'Aflicción (Vampirismo)', role: 'Sustain DPS',
        nodes: [
          { id: 'su_c1', name: 'Libro de Sahamutt', max: 3, desc: '+9% Poder Mágico por rango.', stat: 'spPct', val: 0.09 },
          { id: 'su_c2', name: 'Pacto de Sangre', max: 3, desc: '+5% robo de vida global por rango.', stat: 'leech', val: 0.05 },
          { id: 'su_c3', name: 'Maldición Profunda', max: 2, desc: '+12% daño con habilidades por rango.', stat: 'skillDmg', val: 0.12 },
          { id: 'su_c4', name: 'Señora Dimensional', max: 1, req: 4, desc: 'Capstone: +16% Daño Excelente.', stat: 'excRate', val: 16 }
        ]
      },
      {
        id: 'lightning', name: 'Tempestad Carmesí', role: 'Burst DPS',
        nodes: [
          { id: 'su_l1', name: 'Chispa Abisal', max: 3, desc: '+6% Crítico por rango.', stat: 'critFlat', val: 6 },
          { id: 'su_l2', name: 'Canto Acelerado', max: 3, desc: '+8% Celeridad por rango.', stat: 'hasteFlat', val: 8 },
          { id: 'su_l3', name: 'Eco de Rayos', max: 2, desc: '-12% enfriamientos por rango.', stat: 'cdr', val: 0.12 },
          { id: 'su_l4', name: 'Sobrecarga Carmesí', max: 1, req: 4, desc: 'Capstone: +18% daño a objetivos bajo 45% HP.', stat: 'execute', val: 0.18 }
        ]
      },
      {
        id: 'ritual', name: 'Ritual (Control)', role: 'Soporte',
        nodes: [
          { id: 'su_r1', name: 'Esencia de Elbeland', max: 3, desc: '+10% Vida máxima por rango.', stat: 'hpPct', val: 0.10 },
          { id: 'su_r2', name: 'Velo Protector', max: 3, desc: '-5% daño recibido por rango.', stat: 'dmgRed', val: 0.05 },
          { id: 'su_r3', name: 'Reserva Mística', max: 2, desc: '+18% Maná máximo por rango.', stat: 'mpPct', val: 0.18 },
          { id: 'su_r4', name: 'Paso Espectral', max: 1, req: 4, desc: 'Capstone: +14% velocidad de movimiento.', stat: 'moveSpd', val: 0.14 }
        ]
      }
    ]
  },

  rf: {
    id: 'rf',
    name: 'Rage Fighter',
    title: 'Fist Master',
    role: 'DPS Explosivo / Tanque Vitalidad',
    resource: 'Chi / Furia',
    resourceColor: '#f97316',
    color: '#ff7f3f',
    weaponType: 'claws',
    armorType: 'Cuero Reforzado',
    description: 'Caballero real de Kalrutan. Pelea cuerpo a cuerpo con garras sagradas, ignora armadura enemiga y escala brutalmente en PvP y duelos contra jefes.',
    baseStats: { hp: 235, mp: 100, ap: 25, sp: 10, armor: 32, crit: 14, haste: 12 },
    perLevel: { hp: 28, mp: 7, ap: 4.9, sp: 1.5, armor: 4.2, crit: 0.3 },
    baseMuStats: { str: 28, agi: 22, vit: 32, ene: 12, cmd: 0 },
    autoStatPlan: { str: 0.35, agi: 0.25, vit: 0.35, ene: 0.05 },
    combo: { seq: [0, 1, 2], name: 'Combo Fist Master', color: '#fb923c' },
    proc: { slot: 2, name: 'Chi Desatado', desc: 'Dragon Roar sin cooldown, 0 MP y +35% daño', dmgBonus: 0.35, dur: 7 },
    raidUtility: { id: 'martial_pressure', kind: 'debuff_weak', name: 'Presión Marcial de Kalrutan', key: 'X', cd: 90, color: '#fb923c', desc: 'Utilidad de Banda: debilita los golpes del Jefe (-15% daño enemigo 15s) y recarga +40% Escudo SD al Grupo.' },
    skills: [
      { id: 'killingblow', name: 'Killing Blow', key: '1', icon: 'fist', desc: 'Puñetazo fulminante cargado de energía Chi.', dmgMult: 1.4, cd: 1.1, mp: 8, range: 5.5, threatMult: 1.9, type: 'melee', vfx: 'punch', color: '#ff8533' },
      { id: 'darkside', name: 'Dark Side', key: '2', icon: 'spirits', desc: 'Ráfaga fantasma que golpea múltiples objetivos cercanos a media distancia.', dmgMult: 1.9, cd: 4.0, mp: 18, range: 14, aoe: 7.0, type: 'ranged_aoe', vfx: 'darkfire', color: '#ff4d22' },
      { id: 'dragonroar', name: 'Dragon Roar', key: '3', icon: 'fire', desc: 'Rugido del dragón que libera una explosión de Chi en área y debilita el ataque enemigo (-10% daño).', dmgMult: 2.1, cd: 6.0, mp: 22, range: 12, aoe: 8.5, raidDebuff: 'weak_blows', type: 'aoe', vfx: 'fire', color: '#ffaa00' },
      { id: 'uppercut', name: 'Beast Uppercut', key: '4', icon: 'slam', desc: 'Gancho brutal que aturde 2.5s, provoca (Taunt) e INTERRUMPE el casteo.', dmgMult: 1.8, cd: 8.5, mp: 18, range: 6.0, stun: 2.5, interrupt: true, taunt: true, threatMult: 2.5, type: 'melee', vfx: 'quake', color: '#ffcc33' },
      { id: 'ignoredef', name: 'Ignore Defense', key: '5', icon: 'pierce', desc: 'Postura de Maestro: +30% Daño e ignora defensa y SD enemigo por 16s.', cd: 22.0, mp: 22, range: 0, type: 'buff', buff: { id: 'ignoredef', name: 'Ignorar Defensa', dur: 16, dmgMult: 1.30, ignoreDef: true }, vfx: 'aura_gold', color: '#ff9933' },
      { id: 'vitality', name: 'Aumento de Vitalidad', key: '6', icon: 'heart', desc: '+35% Vida Máxima y cura instantánea de 30% HP por 25s (compartido en Grupo).', cd: 24.0, mp: 20, range: 0, type: 'buff', partyShare: true, healPct: 0.30, buff: { id: 'vitality', name: 'Vitalidad Real', dur: 25, hpMult: 1.35 }, vfx: 'heal', color: '#ff5e5e' }
    ],
    trees: [
      {
        id: 'fist', name: 'Puño Sagrado (DPS)', role: 'DPS',
        nodes: [
          { id: 'rf_f1', name: 'Garras de Kalrutan', max: 3, desc: '+9% Poder de Ataque por rango.', stat: 'apPct', val: 0.09 },
          { id: 'rf_f2', name: 'Lado Oscuro', max: 3, desc: '+12% daño de habilidades por rango.', stat: 'skillDmg', val: 0.12 },
          { id: 'rf_f3', name: 'Furia Relámpago', max: 2, desc: '+8% Celeridad por rango.', stat: 'hasteFlat', val: 8 },
          { id: 'rf_f4', name: 'Impacto Excelente', max: 1, req: 4, desc: 'Capstone: +18% Daño Excelente.', stat: 'excRate', val: 18 }
        ]
      },
      {
        id: 'titan', name: 'Coloso (Tanque)', role: 'Tanque',
        nodes: [
          { id: 'rf_t1', name: 'Cuerpo de Acero', max: 3, desc: '+12% Vida máxima por rango.', stat: 'hpPct', val: 0.12 },
          { id: 'rf_t2', name: 'Piel de Dragón', max: 3, desc: '+12% Armadura por rango.', stat: 'armorPct', val: 0.12 },
          { id: 'rf_t3', name: 'Resistencia Marcial', max: 2, desc: '-6% daño recibido por rango.', stat: 'dmgRed', val: 0.06 },
          { id: 'rf_t4', name: 'Corazón Fénix', max: 1, req: 4, desc: 'Capstone: 8% robo de vida pasivo.', stat: 'leech', val: 0.08 }
        ]
      },
      {
        id: 'duel', name: 'Asesino PvP', role: 'PvP',
        nodes: [
          { id: 'rf_d1', name: 'Instinto Letal', max: 3, desc: '+6% Crítico por rango.', stat: 'critFlat', val: 6 },
          { id: 'rf_d2', name: 'Paso de Bestia', max: 3, desc: '+6% Velocidad de movimiento por rango.', stat: 'moveSpd', val: 0.06 },
          { id: 'rf_d3', name: 'Flujo de Chi', max: 2, desc: '-12% enfriamientos por rango.', stat: 'cdr', val: 0.12 },
          { id: 'rf_d4', name: 'Golpe Final', max: 1, req: 4, desc: 'Capstone: +20% daño a objetivos bajo 45% HP.', stat: 'execute', val: 0.20 }
        ]
      }
    ]
  }
};

export const MASTER_TREE = [
  { id: 'm_atk', name: 'Maestría Ofensiva S6', branch: 'Poder', max: 10, desc: '+4% Daño total (Físico y Mágico) por punto Master.', stat: 'masterDmg', val: 0.04 },
  { id: 'm_def', name: 'Bastión del Continente', branch: 'Defensa', max: 10, desc: '+5% Armadura y +4% HP por punto Master.', stat: 'masterDef', val: 0.05 },
  { id: 'm_exc', name: 'Tasa Excelente Maestra', branch: 'Poder', max: 10, desc: '+2.5% Probabilidad de Golpe Excelente por punto Master.', stat: 'excRate', val: 2.5 },
  { id: 'm_dbl', name: 'Doble Daño Ancestral', branch: 'Poder', max: 10, desc: '+2% Probabilidad de Doble Daño (azul claro) por punto Master.', stat: 'doubleRate', val: 2.0 },
  { id: 'm_sd', name: 'Recuperación de Combate', branch: 'Utilidad', max: 10, desc: '+2% Robo de Vida y +3% Celeridad por punto Master.', stat: 'masterSustain', val: 0.02 },
  { id: 'm_zen', name: 'Fortuna del Mercader', branch: 'Utilidad', max: 10, desc: '+12% Zen y +8% drop de Joyas por punto Master.', stat: 'masterLoot', val: 0.12 }
];

// Sendas Heroicas de MU S6 (2 por clase, desbloqueadas en Nivel 20+, cada una con mecánica de combate real)
export const HEROIC_PATHS = {
  dk: [
    {
      id: 'colossus_dragon', name: 'Coloso de Dragón', role: 'Tanque / Muralla', color: '#38bdf8',
      desc: '+16% Vida Máx, +18% Armadura y -8% Daño Recibido.',
      bonuses: { hpPct: 0.16, armorPct: 0.18, dmgRed: 0.08 },
      mechanic: { kind: 'overheal_to_sd', ratio: 0.75, label: 'Muro de Escama: la curación excedente se convierte en Escudo SD (75%).' }
    },
    {
      id: 'slayer_crimson', name: 'Verdugo Carmesí', role: 'DPS Combo / Ejecución', color: '#ef4444',
      desc: '+14% Poder de Ataque, +8% Crítico y +10% Tasa Excelente.',
      bonuses: { apPct: 0.14, critFlat: 8, excRate: 10 },
      mechanic: { kind: 'interrupt_cdr', cdrSec: 3, bonusDmgMult: 0.25, label: 'Corte Ejecutor: interrumpir reduce 3s tus enfriamientos e inflige +25% daño de ruptura.' }
    }
  ],
  dw: [
    {
      id: 'spellslinger_kundun', name: 'Taumaturgo de Kundun', role: 'Burst Arcano', color: '#60a5fa',
      desc: '+16% Poder con Hechizos, +10% Tasa Excelente y +8% Celeridad.',
      bonuses: { spPct: 0.16, excRate: 10, hasteFlat: 8 },
      mechanic: { kind: 'talent_aura_proc', auraId: 'dw_burn', chance: 0.45, label: 'Chispa de Kundun: 45% de aplicar Ignición Arcana extra con cualquier hechizo.' }
    },
    {
      id: 'frostfire_devias', name: 'Pirofrío de Devias', role: 'Control / Escudo', color: '#38bdf8',
      desc: '+10% Daño de Habilidad, +8% Crítico y -8% Daño Recibido.',
      bonuses: { skillDmg: 0.10, critFlat: 8, dmgRed: 0.08 },
      mechanic: { kind: 'interrupt_cdr', cdrSec: 3, bonusDmgMult: 0.25, label: 'Contrahechizo Glacial: interrumpir reduce 3s tus enfriamientos e inflige +25% daño extra.' }
    }
  ],
  fe: [
    {
      id: 'herald_noria', name: 'Heraldo de Noria', role: 'Sanación / Auras', color: '#4ade80',
      desc: '+20% Curación, +14% Vida Máx y -8% Daño Recibido.',
      bonuses: { healPct: 0.20, hpPct: 0.14, dmgRed: 0.08 },
      mechanic: { kind: 'overheal_to_sd', ratio: 0.80, label: 'Égida Silvestre: la curación excedente sobre ti o aliados se convierte en Escudo SD (80%).' }
    },
    {
      id: 'sentinel_lunar', name: 'Centinela Lunar', role: 'Tiradora Letal', color: '#fde047',
      desc: '+15% Poder de Ataque, +10% Crítico y +8% Velocidad.',
      bonuses: { apPct: 0.15, critFlat: 10, moveSpd: 0.08 },
      mechanic: { kind: 'execute_burst', hpThreshold: 0.30, dmgMult: 0.22, label: 'Disparo de Gracia: +22% daño de ejecución contra enemigos por debajo del 30% HP.' }
    }
  ],
  mg: [
    {
      id: 'stormbringer_rune', name: 'Portador de Tormenta', role: 'Híbrido Arcano', color: '#c084fc',
      desc: '+13% AP y SP, +10% Celeridad y +8% Tasa Excelente.',
      bonuses: { apPct: 0.13, spPct: 0.13, hasteFlat: 10, excRate: 8 },
      mechanic: { kind: 'talent_aura_proc', auraId: 'mg_rune_shock', chance: 0.50, label: 'Descarga Rúnica: 50% de aplicar Choque Electro-Rúnico adicional en cada impacto.' }
    },
    {
      id: 'deathblade_duel', name: 'Hoja del Duelo', role: 'Espadachín Rúnico', color: '#f43f5e',
      desc: '+14% Daño de Habilidad, +8% Crítico y +5% Robo de Vida.',
      bonuses: { skillDmg: 0.14, critFlat: 8, leech: 0.05 },
      mechanic: { kind: 'combo_ground_zone', radius: 6.5, duration: 4.0, dmgScale: 0.55, color: '#f43f5e', name: 'Sello Carmesí', label: 'Sello del Duelista: completar un Combo deja una runa de fuego 4s que daña enemigos en área.' }
    }
  ],
  dl: [
    {
      id: 'commander_raven', name: 'Comandante del Cuervo', role: 'Líder / Comando', color: '#facc15',
      desc: '+14% AP y SP, +10% Crítico y +6% Robo de Vida.',
      bonuses: { apPct: 0.14, spPct: 0.14, critFlat: 10, leech: 0.06 },
      mechanic: { kind: 'execute_burst', hpThreshold: 0.30, dmgMult: 0.22, label: 'Sentencia Imperial: +22% daño de ejecución contra enemigos bajo 30% HP.' }
    },
    {
      id: 'bastion_loren', name: 'Soberano de Loren', role: 'Baluarte Imperial', color: '#f59e0b',
      desc: '+18% Armadura, +14% Vida Máx y -8% Daño Recibido.',
      bonuses: { armorPct: 0.18, hpPct: 0.14, dmgRed: 0.08 },
      mechanic: { kind: 'overheal_to_sd', ratio: 0.75, label: 'Manto de Loren: la curación excedente se convierte en Escudo SD (75%).' }
    }
  ],
  sum: [
    {
      id: 'hellcaller_sahamutt', name: 'Clamainfiernos de Sahamutt', role: 'Maldición / Explosión', color: '#e879f9',
      desc: '+16% Poder Mágico, +10% Daño Habilidad y +8% Excelente.',
      bonuses: { spPct: 0.16, skillDmg: 0.10, excRate: 8 },
      mechanic: { kind: 'execute_burst', hpThreshold: 0.30, dmgMult: 0.22, label: 'Cosecha de Sahamutt: +22% daño de ejecución contra enemigos bajo 30% HP.' }
    },
    {
      id: 'soulharvester_elb', name: 'Segadora de Almas', role: 'Drenaje / Velo', color: '#f472b6',
      desc: '+8% Robo de Vida, +12% Vida Máx y +8% Crítico.',
      bonuses: { leech: 0.08, hpPct: 0.12, critFlat: 8 },
      mechanic: { kind: 'talent_aura_proc', auraId: 'sum_abyss_agony', chance: 0.50, leechSdPct: 0.04, label: 'Sifón Abisal: 50% de aplicar Agonía Abisal extra y restaurar +4% Escudo SD.' }
    }
  ],
  rf: [
    {
      id: 'shado_kalrutan', name: 'Maestro Chi de Kalrutan', role: 'Ráfaga / Ignorar SD', color: '#fb923c',
      desc: '+15% Poder de Ataque, +10% Tasa Excelente y +8% Celeridad.',
      bonuses: { apPct: 0.15, excRate: 10, hasteFlat: 8 },
      mechanic: { kind: 'interrupt_cdr', cdrSec: 3, bonusDmgMult: 0.25, label: 'Puño Disruptor: interrumpir reduce 3s tus enfriamientos e inflige +25% daño extra.' }
    },
    {
      id: 'colossus_phoenix', name: 'Titán del Fénix', role: 'Vitalidad / Matanza', color: '#f97316',
      desc: '+18% Vida Máx, +14% Armadura y +6% Robo de Vida.',
      bonuses: { hpPct: 0.18, armorPct: 0.14, leech: 0.06 },
      mechanic: { kind: 'overheal_to_sd', ratio: 0.75, label: 'Renacer Fénix: la curación excedente se convierte en Escudo SD (75%).' }
    }
  ]
};

// Talento Ápice de 4 rangos (estructura 1 + 2 + 1) en Niv. 45+ / Master con Cúspide mecánica real
export const APEX_TALENTS = {
  dk: {
    id: 'apex_dk', name: 'Ápice: Avatar de Acero de Lorencia', color: '#f97316',
    steps: [
      'Rango 1 (Despertar): +6% Daño Total y +8% Vida Máxima.',
      'Rangos 2–3 (Dominio): +6% Tasa Excelente y +5% Mitigación por rango.',
      'Rango 4 (Cúspide): Combo Blade Master inflige +22% daño, restaura 15% SD y abre Grieta de Acero (4s).'
    ],
    perRank: { dmgPct: 0.05, hpPct: 0.05, excRate: 3.5, dmgRed: 0.025 },
    capstoneMechanic: { kind: 'combo_burst_sd', comboDmgMult: 0.22, sdRestorePct: 0.15, spawnZone: true, radius: 6.5, duration: 4.0, dmgScale: 0.55, color: '#f97316', name: 'Grieta de Acero', label: 'Combo +22% daño, restaura 15% SD y deja Grieta de Acero en el suelo (4s).' }
  },
  dw: {
    id: 'apex_dw', name: 'Ápice: Singularidad del Gran Maestro', color: '#38bdf8',
    steps: [
      'Rango 1 (Despertar): +7% Poder con Hechizos y +5% Celeridad.',
      'Rangos 2–3 (Dominio): +5% Crítico y +4% Tasa Excelente por rango.',
      'Rango 4 (Cúspide): Tus hechizos ganan +12% daño extra y recargan +6% Escudo SD por impacto.'
    ],
    perRank: { spPct: 0.06, skillDmg: 0.045, critFlat: 3, excRate: 3.5 },
    capstoneMechanic: { kind: 'hit_sd_barrier', dmgBonus: 0.12, sdRestorePct: 0.06, label: 'Hechizos +12% daño extra y recargan +6% Escudo SD por impacto.' }
  },
  fe: {
    id: 'apex_fe', name: 'Ápice: Bendición Astral de Noria', color: '#4ade80',
    steps: [
      'Rango 1 (Despertar): +6% AP/SP y +8% Curación.',
      'Rangos 2–3 (Dominio): +4% Crítico y +4% Velocidad por rango.',
      'Rango 4 (Cúspide): Tus disparos ganan +10% daño y tus curas/auras otorgan +12% Escudo SD al grupo.'
    ],
    perRank: { apPct: 0.055, spPct: 0.055, critFlat: 3, moveSpd: 0.03 },
    capstoneMechanic: { kind: 'support_sd_shield', dmgBonus: 0.10, sdRestorePct: 0.12, label: 'Ataques +10% daño y curas/auras otorgan +12% Escudo SD al grupo.' }
  },
  mg: {
    id: 'apex_mg', name: 'Ápice: Convergencia Rúnica', color: '#c084fc',
    steps: [
      'Rango 1 (Despertar): +6% AP y +6% SP simultáneos.',
      'Rangos 2–3 (Dominio): +5% Daño de Habilidad y +4% Excelente por rango.',
      'Rango 4 (Cúspide): Sobrecarga Rúnica permanente (+12% daño híbrido y 4% robo de vida directo en cada golpe).'
    ],
    perRank: { apPct: 0.055, spPct: 0.055, skillDmg: 0.045, excRate: 3.5 },
    capstoneMechanic: { kind: 'hybrid_leech_burst', dmgBonus: 0.12, hpLeechPct: 0.04, label: '+12% daño híbrido y 4% robo de vida directo en cada impacto.' }
  },
  dl: {
    id: 'apex_dl', name: 'Ápice: Soberanía del Trono Oscuro', color: '#facc15',
    steps: [
      'Rango 1 (Despertar): +6% Daño de Comando y +8% Armadura.',
      'Rangos 2–3 (Dominio): +4% Crítico y +4% Tasa Excelente por rango.',
      'Rango 4 (Cúspide): El Cuervo y tu Cetro desatan +12% daño imperial y -8% daño recibido.'
    ],
    perRank: { apPct: 0.055, spPct: 0.045, critFlat: 3.5, dmgRed: 0.02 },
    capstoneMechanic: { kind: 'imperial_ward', dmgBonus: 0.12, dmgTakenMult: 0.92, label: '+12% daño imperial y -8% daño recibido en combate.' }
  },
  sum: {
    id: 'apex_sum', name: 'Ápice: Eclipse Dimensional', color: '#e879f9',
    steps: [
      'Rango 1 (Despertar): +7% Poder Mágico y +3% Robo de Vida.',
      'Rangos 2–3 (Dominio): +5% Daño de Habilidad y +4% Excelente por rango.',
      'Rango 4 (Cúspide): Tus Maldiciones/DoTs infligen +18% daño y tus hechizos +10% extra.'
    ],
    perRank: { spPct: 0.06, skillDmg: 0.045, leech: 0.02, excRate: 3.5 },
    capstoneMechanic: { kind: 'dot_amplify', dotMult: 0.18, dmgBonus: 0.10, label: 'Maldiciones/DoTs +18% daño y hechizos +10% extra.' }
  },
  rf: {
    id: 'apex_rf', name: 'Ápice: Furia del Dragón de Kalrutan', color: '#fb923c',
    steps: [
      'Rango 1 (Despertar): +7% Poder de Ataque y +7% Vida Máxima.',
      'Rangos 2–3 (Dominio): +4% Tasa Excelente y +4% Crítico por rango.',
      'Rango 4 (Cúspide): Tus golpes de Chi infligen +12% daño perforante y tus Combos dejan Onda de Chi (4s).'
    ],
    perRank: { apPct: 0.06, hpPct: 0.05, excRate: 3.5, critFlat: 3 },
    capstoneMechanic: { kind: 'chi_pierce_combo', dmgBonus: 0.12, spawnZone: true, radius: 6.5, duration: 4.0, dmgScale: 0.55, color: '#fb923c', name: 'Onda de Chi', label: '+12% daño perforante y tus Combos dejan Onda de Chi en el suelo (4s).' }
  }
};

