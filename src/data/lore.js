// MU: Crónicas de Lorencia — Códice Oficial del Continente de MU, Piedras de Lore 3D y Diálogos RPG de NPCs
import { muTileToWorld } from '../engine/muMapData.js';

const P = (z, tx, ty) => {
  const p = muTileToWorld(z, tx, ty);
  return { x: +p.x.toFixed(1), z: +p.z.toFixed(1) };
};

export const LORE_CATEGORIES = [
  { id: 'history',  name: 'Crónicas del Continente', icon: 'scroll', color: '#f6d784' },
  { id: 'regions',  name: 'Atlas de los 13 Reinos',  icon: 'map',    color: '#60a5fa' },
  { id: 'bestiary', name: 'Bestiario de Jefes',      icon: 'skull',  color: '#f87171' },
  { id: 'orders',   name: 'Órdenes y Clases de MU',  icon: 'shield', color: '#4ade80' }
];

// 26 Capítulos de Lore Profundo del Continente de MU (desbloqueables al explorar, hablar con NPCs, leer Piedras de Lore o vencer Jefes)
export const LORE_ENTRIES = {
  // === I. CRÓNICAS DEL CONTINENTE ===
  lore_empire_mu: {
    id: 'lore_empire_mu', cat: 'history', starter: true,
    title: 'I. La Edad Dorada del Imperio de MU',
    subtitle: 'Crónica de los Mil Años de Luz',
    source: 'Códice Inicial de Lorencia',
    body: [
      'Antes de que la sombra quebrara el horizonte, el Continente de MU floreció durante un milenio bajo un solo estandarte imperial. Desde las praderas doradas de Lorencia hasta los arrecifes de cristal de Atlans y las torres flotantes de Ícaro, humanos, elfas y sabios arcanos tejieron rutas de comercio iluminadas por las Joyas de la Creación.',
      'El corazón de aquel imperio reposaba sobre ocho sellos rúnicos forjados por el héroe Etramu. Mientras la corona permaneció unida, la paz parecía eterna. Pero la prosperidad engendró orgullo: los señores feudales de cada provincia comenzaron a codiciar el trono y desataron guerras intestinas que desgarraron la unidad de los reinos.',
      'Con el imperio fragmentado y sus legiones debilitadas, una antigua presencia sellada bajo la tierra escuchó el rumor de la sangre y despertó en las profundidades.'
    ]
  },
  lore_antonias_kundun: {
    id: 'lore_antonias_kundun', cat: 'history', starter: true,
    title: 'II. La Traición de Antonias y el Sello de Etramu',
    subtitle: 'El Despertar del Señor de las Tinieblas',
    source: 'Códice Inicial de Lorencia',
    body: [
      'Antonias era un señor de la guerra tan brillante como despiadado, cegado por la ambición de reunificar el continente bajo su puño de hierro. Engañado por la hechicera Lemuria, descendió hasta las cámaras prohibidas donde yacía la Piedra del Sello de Etramu.',
      'En lugar de otorgarle poder invencible, quebrar el sello liberó a Kundun, el Demonio de las Tinieblas. Durante dos largos años, la maldición de Kundun corrompió animales, guerreros caídos y guardianes ancestrales en todo el continente, convirtiendo las rutas seguras en tierras de monstruos.',
      'Solo cuando los ocho fragmentos del Sello fueron dispersados y los héroes de las siete órdenes alzaron sus armas pudo contenerse el avance de la oscuridad hacia el Santuario de Kalima.'
    ]
  },
  lore_loren_war: {
    id: 'lore_loren_war', cat: 'history', starter: true,
    title: 'III. La Guerra del Valle de Loren',
    subtitle: 'Alianza de la Luz vs. Legión de Kundun',
    source: 'Códice Inicial de Lorencia',
    body: [
      'Tras el Cataclismo de Kundun, los sobrevivientes se dividieron en dos juramentos irreconciliables. La Alianza de la Luz, liderada por los caballeros de Lorencia y el Cónclave de Noria, juró purificar cada relicario y restaurar el orden del Arcángel.',
      'En el extremo opuesto surgió la Legión de Kundun: guerreros pragmatistas, hechiceros prohibidos y señores del norte que sostienen que solo dominando la energía oscura y el poder del Caos se podrá impedir la aniquilación total del continente.',
      'Cada día, ambas facciones chocan sobre el puente ensangrentado y los tres altares del Valle de Loren disputando la supremacía del trono vacío.'
    ]
  },
  lore_archangel_oath: {
    id: 'lore_archangel_oath', cat: 'history',
    title: 'IV. El Juramento de los Arcángeles',
    subtitle: 'La Espada Divina y el Puente de Sangre',
    source: 'Arcángel Herido / Blood Castle',
    body: [
      'Cuando las legiones de Kundun asediaron la fortaleza celestial, los Arcángeles descendieron para custodiar las armas divinas capaces de herir al Señor de las Tinieblas. En la batalla del Puente de Sangre, el último bastión cayó bajo un aluvión de caballeros no-muertos.',
      'La Espada del Arcángel fue sellada tras una Puerta de Cristal irrompible para evitar que cayera en manos demoníacas. Desde entonces, los Mensajeros del Arcángel convocan a grupos de héroes dignos para cruzar el puente en llamas, quebrar la barrera y reclamar la bendición celestial.'
    ]
  },
  lore_jewels_chaos: {
    id: 'lore_jewels_chaos', cat: 'history',
    title: 'V. Las Joyas de la Creación y la Chaos Machine',
    subtitle: 'Alquimia Prohibida de los Goblins de Noria',
    source: 'Chaos Goblin / Piedra de Noria',
    body: [
      'Las Joyas de Bless, Soul, Life, Chaos y Harmony no son simples gemas: son lágrimas cristalizadas de la energía primordial con la que se moldeó el Continente de MU. Un arma común forjada con Bless y Soul despierta su resonancia latente hasta resplandecer con fuego dorado a partir de +7 y con aura legendaria al alcanzar +13.',
      'Los enigmáticos Goblins del Caos construyeron la Chaos Machine entre las raíces sagradas de Noria. Aunque su temperamento burlón aterra a los aventureros, solo sus crisoles arcanos pueden fundir una Joya del Caos con plumas etéreas para tejer las codiciadas Alas de MU.'
    ]
  },
  lore_golden_invasion: {
    id: 'lore_golden_invasion', cat: 'history',
    title: 'VI. La Invasión de los Dragones Dorados',
    subtitle: 'Los Cofres Sellados de Kundun',
    source: 'Archivista Lugard / Invasión Dorada',
    body: [
      'Cada vez que la brecha dimensional de Kalima palpita, huestes de criaturas recubiertas de oro maldito —Dragones Dorados, Tantallos Áureos y Titanes— irrumpen en Lorencia, Noria y Devias.',
      'Estas bestias cargan en su interior las reliquias conocidas como Box of Kundun: cofres sellados con magia antigua que contienen armas Excelentes, piezas Ancient y Joyas puras. Quien derrota a un invasor dorado no solo protege el reino, sino que arrebata al enemigo su propio arsenal.'
    ]
  },

  // === II. ATLAS DE LOS 13 REINOS ===
  lore_reg_lorencia: {
    id: 'lore_reg_lorencia', cat: 'regions',
    title: 'Lorencia, Bastión del Reino Humano',
    subtitle: 'La Capital de Piedra y Praderas Doradas',
    source: 'Monolito de la Plaza de Lorencia',
    body: [
      'Rodeada por murallas gastadas por mil tormentas, Lorencia es el hogar ancestral de los Dark Knights y Dark Wizards. Su plaza central —custodiada por la fuente del dragón y los faroles de hierro forjado— sigue siendo el último refugio donde aventureros de todo el continente intercambian armas, forjan pactos y beben en la taberna de Lumen.',
      'Más allá de sus cuatro puentes, los prados que antes alimentaban al imperio hoy bullen con Budge Dragons, Bull Fighters y esqueletos alzados desde el viejo cementerio del norte.'
    ]
  },
  lore_reg_elbeland: {
    id: 'lore_reg_elbeland', cat: 'regions',
    title: 'Elbeland, el Valle de las Invocadoras',
    subtitle: 'El Santuario Crepuscular del Oeste',
    source: 'Sacerdotisa Rhea / Piedra de Elbeland',
    body: [
      'Oculta tras brumas violetas y arcos de piedra tallada, Elbeland fue fundada por el linaje noble de las Invocadoras, custodios de antiguos grimorios de sangre y espíritus elementales. Sus puentes sobre barrancos y faroles celestes irradian una serenidad engañosa.',
      'En los últimos inviernos, la corrupción de Kundun alcanzó los bosques exteriores, mutando incluso a la fauna pacífica en Conejos Corrompidos, Mariposas Malditas y Golems Tótem descontrolados.'
    ]
  },
  lore_reg_dungeon: {
    id: 'lore_reg_dungeon', cat: 'regions',
    title: 'Las Catacumbas de Dungeon',
    subtitle: 'La Necrópolis Olvidada bajo Lorencia',
    source: 'Explorador Derik / Piedra de Dungeon',
    body: [
      'Bajo los cimientos de Lorencia se extiende un laberinto subterráneo de tres niveles excavado durante la Guerra de los Mil Años para encerrar criminales de guerra y nigromantes. Cuando el imperio se derrumbó, sus puertas de hierro se pudrieron y los muertos reclamaron los pasillos.',
      'Hoy, antorchas que nunca se apagan iluminan los corredores donde acechan Sabuesos Infernales y Caballeros Oscuros bajo el dominio tiránico de Gorgon.'
    ]
  },
  lore_reg_noria: {
    id: 'lore_reg_noria', cat: 'regions',
    title: 'Bosque de Noria, Santuario Élfico',
    subtitle: 'Donde Cantan los Cristales y Crece la Vida',
    source: 'Anciana Lyra / Piedra de Noria',
    body: [
      'Al este de Lorencia se alzan los arcos luminosos y cristales cantores de Noria, patria inmortal de las Fairy Elves. El bosque entero respira magia natural: sus luces esmeralda curan heridas y nutren el árbol sagrado donde el Cónclave vigila el equilibrio del mundo.',
      'Pese a su alianza con la humanidad, las elfas desconfían de la ambición de los mortales; solo quienes purgan a los Golems de Piedra y al corrupto Agon ganan su confianza plena.'
    ]
  },
  lore_reg_devias: {
    id: 'lore_reg_devias', cat: 'regions',
    title: 'Ciudadela de Devias, Fortaleza del Norte',
    subtitle: 'Tierras de Nieve Eterna y Auroras',
    source: 'Capitana Zienna / Piedra de Devias',
    body: [
      'Azotada por ventiscas perpetuas bajo un cielo de auroras boreales, Devias alberga la gran capilla de la Sacerdotisa Sevina y el cuartel de los Centinelas del Hielo. Aquí se templan los guerreros que aspiran a evolucionar su clase y dominar las artes superiores del combate.',
      'En el extremo noroeste del páramo helado, la Reina de Hielo gobierna un ejército de Yetis y Asesinos surgidos de las grietas glaciares.'
    ]
  },
  lore_reg_losttower: {
    id: 'lore_reg_losttower', cat: 'regions',
    title: 'La Torre Perdida (Lost Tower)',
    subtitle: 'Siete Pisos de Obsidiana y Ceniza',
    source: 'Caballero Vael / Piedra de Lost Tower',
    body: [
      'Erigida originalmente como un observatorio arcano al norte de Devias, la Torre Perdida se alzó demasiado cerca de los planos infernales. Una noche sin luna, sus magos abrieron una fisura que no supieron cerrar: el cielo sobre la torre se tornó negro y sus siete plantas quedaron selladas en fuego espectral.',
      'Solo los héroes más temerarios ascienden entre Sombras, Demonios y Caballeros de la Muerte hasta el séptimo piso, donde arde el trono de Balrog.'
    ]
  },
  lore_reg_atlans: {
    id: 'lore_reg_atlans', cat: 'regions',
    title: 'Reino Sumergido de Atlans',
    subtitle: 'La Ciudad de Coral bajo las Olas',
    source: 'Navegante Thalassa / Piedra de Atlans',
    body: [
      'Hace siglos, una ciudad costera entera se hundió bajo el océano tras un cataclismo arcano, pero el hechizo protector de sus magos permitió a sus habitantes respirar bajo el agua. Haces de luz solar atraviesan la superficie iluminando corales bioluminiscentes y ruinas cubiertas de algas.',
      'Con la llegada de la oscuridad, bestias marinas ancestrales como los Bahamut, las Valquirias de Plata y la colosal Hidra tomaron el control de las corrientes abisales.'
    ]
  },
  lore_reg_tarkan_icarus: {
    id: 'lore_reg_tarkan_icarus', cat: 'regions',
    title: 'Del Desierto de Tarkan a los Cielos de Ícaro',
    subtitle: 'Arenas Malditas y Puentes entre las Estrellas',
    source: 'Vigía Kaelen / Serafín Aethel',
    body: [
      'Tarkan fue otrora un fértil valle arrasado por una lluvia de fuego infernal durante la primera guerra contra Kundun. Sus cañones rojizos albergan hoy a Mutantes, Lobos Sangrientos, Caballeros del Rayo y al tirano Zaikan.',
      'Por encima de las nubes más altas flota Ícaro, una ciudadela celestial sin tierra firme, sostenida solo por puentes de energía astral. Únicamente quienes portan Alas forjadas pueden caminar sus pasarelas estelares y enfrentar al Fénix de la Oscuridad.'
    ]
  },

  // === III. BESTIARIO DE JEFES Y AMENAZAS ===
  lore_boss_gorgon: {
    id: 'lore_boss_gorgon', cat: 'bestiary',
    title: 'Gorgon, Señor de las Catacumbas',
    subtitle: 'Tirano Subterráneo de Dungeon',
    source: 'Catacumbas de Dungeon',
    body: [
      'Forjado a partir de los huesos y la ira de cien carceleros caídos, Gorgon empuña un bastón de cráneos que canaliza ondas de fuego subterráneo. Custodia las cámaras más profundas bajo Lorencia y despierta a los esqueletos que atacan el puente norte.',
      'Táctica de combate: mantente atento a su Onda Infernal en el suelo y usa tu habilidad [4] de interrupción cuando canalice su Maldición de Huesos.'
    ]
  },
  lore_boss_icequeen: {
    id: 'lore_boss_icequeen', cat: 'bestiary',
    title: 'La Reina de Hielo de Devias',
    subtitle: 'Soberana de la Ventisca Eterna',
    source: 'Ciudadela de Devias',
    body: [
      'Antaño una archimaga de Devias que intentó congelar el avance de Kundun sacrificando su propio corazón al invierno, la Reina de Hielo perdió toda humanidad y hoy congela por igual a invasores y defensores.',
      'Táctica de combate: abandona de inmediato el círculo azul de su Ventisca de Devias e interrumpe su Helada Mortal con [4] antes de que complete el conjuro.'
    ]
  },
  lore_boss_balrog: {
    id: 'lore_boss_balrog', cat: 'bestiary',
    title: 'Balrog, Demonio de la Torre Perdida',
    subtitle: 'Conquistador del Séptimo Piso',
    source: 'Torre Perdida (Lost Tower)',
    body: [
      'Invocado por accidente cuando los eruditos de Lost Tower rasgaron el velo infernal, Balrog empuña una guadaña ardiente capaz de partir placas de acero. Su rugido retumba en toda la torre y somete a los Caballeros de la Muerte a su voluntad.',
      'Táctica de combate: su Furia de Fuego golpea en amplio radio y a 50% de vida entra en frenesí. Guarda tu Escudo SD y pociones para su fase final.'
    ]
  },
  lore_boss_hydra: {
    id: 'lore_boss_hydra', cat: 'bestiary',
    title: 'La Hidra de las Profundidades',
    subtitle: 'Leviatán de Tres Cabezas de Atlans',
    source: 'Reino de Atlans',
    body: [
      'Terror ancestral de los mares de Atlans, la Hidra posee escamas cristalinas que absorben la luz solar y regeneran sus heridas con la corriente marina. Ningún navío ni expedición del Cónclave ha regresado del arrecife oriental tras cruzarse con su sombra.',
      'Táctica de combate: corta sin falta su Regeneración Abisal con [4] o recuperará gran parte de su vitalidad en plena batalla.'
    ]
  },
  lore_boss_zaikan_phoenix: {
    id: 'lore_boss_zaikan_phoenix', cat: 'bestiary',
    title: 'Zaikan de Tarkan y el Fénix de Ícaro',
    subtitle: 'Los Señores del Fuego y el Cielo',
    source: 'Tarkan / Cielos de Ícaro',
    body: [
      'En las arenas ardientes de Tarkan reina Zaikan, un general demoníaco envuelto en armadura volcánica cuyas lanzas de llama calcinan el desierto. En las alturas de Ícaro planea el Fénix de la Oscuridad, un ave astral corrompida cuyas plumas son el componente sagrado de las Alas de Nivel 2 y 3.',
      'Quien logra vencer a ambos se gana el derecho de desafiar a Kundun y a los guardianes Master de Kanturu.'
    ]
  },
  lore_boss_kundun_selupan: {
    id: 'lore_boss_kundun_selupan', cat: 'bestiary',
    title: 'Lord of Kundun, Maya y Selupan',
    subtitle: 'La Trinidad del Endgame de MU',
    source: 'Kalima / Ruinas de Kanturu',
    body: [
      'En el trono abisal de Kalima aguarda Lord of Kundun, encarnación pura de la oscuridad que quebró el Imperio de MU. Más allá, en la Refinería ancestral de Kanturu, la mente mecánica de Maya y su avatar Nightmare protegen las piedras de Armonía, mientras que en el abismo helado acecha la araña colosal Selupan de LaCleon.',
      'Estos tres encuentros representan la prueba suprema: solo héroes con equipo +11/+15, combos coordinados y maestría de interrupciones logran doblegarlos.'
    ]
  },

  // === IV. ÓRDENES Y CLASES DE MU ===
  lore_ord_dk: {
    id: 'lore_ord_dk', cat: 'orders',
    title: 'La Orden de los Dark Knights',
    subtitle: 'Blade Masters de la Vanguardia de Lorencia',
    source: 'Hanzo / Maestro Marlon',
    body: [
      'Descendientes de la Guardia Real de Lorencia, los Dark Knights dominan el acero pesado y el legendario arte del Combo de 3 habilidades enseñado por el Maestro Marlon. En batalla canalizan su Furia interior para desatar Twisting Slash y resistir golpes que aplastarían a cualquier mortal.'
    ]
  },
  lore_ord_dw: {
    id: 'lore_ord_dw', cat: 'orders',
    title: 'El Círculo Arcano de los Dark Wizards',
    subtitle: 'Grand Masters de la Torre de Arka',
    source: 'Pasi el Mago / Maga Isabel',
    body: [
      'Estudiosos de los vientos arcanos y la geometría astral, los Dark Wizards manipulan fuego, relámpago y hielo con precisión letal. Su Barrera de Alma (Soul Barrier) convierte su propio maná en un escudo impenetrable frente a los ataques de jefes de banda.'
    ]
  },
  lore_ord_elf: {
    id: 'lore_ord_elf', cat: 'orders',
    title: 'Las Centinelas Élficas de Noria',
    subtitle: 'High Elves del Árbol del Mundo',
    source: 'Centinela Eo / Anciana Lyra',
    body: [
      'Hijas del bosque inmortal de Noria, las Fairy Elves combinan una puntería sobrehumana con bendiciones de sanación y auras de ataque que fortalecen a todo su grupo. Ninguna incursión a Blood Castle o Kalima parte sin desear la gracia de una High Elf.'
    ]
  },
  lore_ord_mg_dl: {
    id: 'lore_ord_mg_dl', cat: 'orders',
    title: 'Gladiadores Mágicos y Señores Oscuros',
    subtitle: 'Herederos de la Espada Rúnica y la Corona Imperial',
    source: 'Archivista Lugard / Sacerdotisa Sevina',
    body: [
      'Los Magic Gladiators rompieron el dogma antiguo al fundir el arte de la espada con la magia destructiva sin portar yelmo, sacrificando protección por velocidad devastadora. Los Dark Lords, en cambio, descienden de los comandantes imperiales: lideran ejércitos enteros con el poder del Comando, cadenas de fuego y auras críticas.'
    ]
  },
  lore_ord_sum: {
    id: 'lore_ord_sum', cat: 'orders',
    title: 'La Hermandad de Invocadoras de Elbeland',
    subtitle: 'Dimension Masters de los Sellos de Sangre',
    source: 'Sacerdotisa Rhea / Erudito Marce',
    body: [
      'Nacidas en el linaje místico de Elbeland, las Summoners tejen pactos con espíritus antiguos a través de sus Libros de Maldición. Drenan la vitalidad enemiga, reflejan el daño contra sus agresores y desatan tormentas eléctricas que quiebran las defensas de monstruos gigantescos.'
    ]
  },
  lore_ord_rf: {
    id: 'lore_ord_rf', cat: 'orders',
    title: 'Los Luchadores de Kalrutan (Rage Fighters)',
    subtitle: 'Fist Masters del Imperio Caído',
    source: 'Mariscal de Loren / Vigía Kaelen',
    body: [
      'Forjados como la guardia de choque del extinguido reino de Kalrutan, los Rage Fighters desprecian las espadas largas y convierten sus propios puños acorazados en arietes de energía Chi. Su vitalidad desmesurada y su Rugido del Dragón siembran el terror tanto en bandas como en el Valle de Loren.'
    ]
  }
};

// 18 Piedras de Lore / Crónicas 3D interactivas repartidas por los 13 mapas (brillan en el mundo y se leen con [F]!)
export const LORE_STONES = [
  { id: 'ls_lor_1', zoneId: 'lorencia',    loreId: 'lore_reg_lorencia',        label: 'Monolito de la Plaza de Lorencia',    ...P('lorencia', 142, 124),  xp: 240,  zen: 250,  repId: 'lorencia',  rep: 90 },
  { id: 'ls_lor_2', zoneId: 'lorencia',    loreId: 'lore_ord_dk',              label: 'Estela de los Caballeros de Acero',   ...P('lorencia', 125, 144),  xp: 280,  zen: 300,  repId: 'lorencia',  rep: 100 },
  { id: 'ls_elb_1', zoneId: 'elbeland',    loreId: 'lore_reg_elbeland',        label: 'Grimorio de Piedra de Elbeland',      ...P('elbeland', 55, 196),   xp: 420,  zen: 450,  repId: 'elbeland',  rep: 120 },
  { id: 'ls_elb_2', zoneId: 'elbeland',    loreId: 'lore_ord_sum',             label: 'Altar de los Sellos de Sangre',       ...P('elbeland', 106, 202),  xp: 480,  zen: 500,  repId: 'elbeland',  rep: 130 },
  { id: 'ls_dun_1', zoneId: 'dungeon',     loreId: 'lore_reg_dungeon',         label: 'Inscripción de los Carceleros',       ...P('dungeon', 229, 118),   xp: 520,  zen: 550,  repId: 'lorencia',  rep: 140 },
  { id: 'ls_dun_2', zoneId: 'dungeon',     loreId: 'lore_boss_gorgon',         label: 'Crónica Sangrienta de Gorgon',        ...P('dungeon', 199, 121),   xp: 600,  zen: 650,  repId: 'lorencia',  rep: 150 },
  { id: 'ls_nor_1', zoneId: 'noria',       loreId: 'lore_reg_noria',           label: 'Cristal Cantor del Cónclave',         ...P('noria', 180, 122),     xp: 550,  zen: 550,  repId: 'noria',     rep: 130 },
  { id: 'ls_nor_2', zoneId: 'noria',       loreId: 'lore_jewels_chaos',        label: 'Tabla Alquímica de la Chaos Machine', ...P('noria', 184, 106),     xp: 620,  zen: 650,  repId: 'noria',     rep: 140 },
  { id: 'ls_dev_1', zoneId: 'devias',      loreId: 'lore_reg_devias',          label: 'Obelisco de la Aurora de Devias',     ...P('devias', 213, 36),     xp: 850,  zen: 800,  repId: 'devias',    rep: 160 },
  { id: 'ls_dev_2', zoneId: 'devias',      loreId: 'lore_boss_icequeen',       label: 'Diario Congelado de la Reina',        ...P('devias', 175, 43),     xp: 980,  zen: 950,  repId: 'devias',    rep: 180 },
  { id: 'ls_lt_1',  zoneId: 'losttower',   loreId: 'lore_reg_losttower',       label: 'Registro del Observatorio Caído',     ...P('losttower', 202, 76),  xp: 1100, zen: 1050, repId: 'devias',    rep: 180 },
  { id: 'ls_lt_2',  zoneId: 'losttower',   loreId: 'lore_boss_balrog',         label: 'Tomo Carbonizado de Balrog',          ...P('losttower', 199, 52),  xp: 1250, zen: 1200, repId: 'devias',    rep: 200 },
  { id: 'ls_atl_1', zoneId: 'atlans',      loreId: 'lore_reg_atlans',          label: 'Concha Rúnica de la Ciudad Hundida',  ...P('atlans', 25, 13),      xp: 1400, zen: 1350, repId: 'atlans',    rep: 200 },
  { id: 'ls_atl_2', zoneId: 'atlans',      loreId: 'lore_boss_hydra',          label: 'Bitácora del Arrecife de la Hidra',   ...P('atlans', 40, 25),      xp: 1600, zen: 1500, repId: 'atlans',    rep: 220 },
  { id: 'ls_tar_1', zoneId: 'tarkan',      loreId: 'lore_reg_tarkan_icarus',   label: 'Estela Calcinada de Tarkan',          ...P('tarkan', 199, 67),     xp: 1900, zen: 1800, repId: 'tarkan',    rep: 240 },
  { id: 'ls_ica_1', zoneId: 'icarus',      loreId: 'lore_boss_zaikan_phoenix', label: 'Pluma Eterna del Puente Astral',      ...P('icarus', 19, 19),      xp: 2400, zen: 2400, repId: 'archangel', rep: 280 },
  { id: 'ls_bc_1',  zoneId: 'bloodcastle', loreId: 'lore_archangel_oath',      label: 'Relicario del Juramento Celestial',   ...P('bloodcastle', 14, 18), xp: 900,  zen: 900,  repId: 'archangel', rep: 200 },
  { id: 'ls_kal_1', zoneId: 'kalima',      loreId: 'lore_boss_kundun_selupan', label: 'Fragmento del Octavo Sello',          ...P('kalima', 22, 18),      xp: 2600, zen: 2600, repId: 'archangel', rep: 300 }
];

// Diálogos RPG Completos para los 36 NPCs del Continente de MU (con temas de Lore desbloqueables + accesos directos a servicios!)
export const NPC_DIALOGUES = {
  // === LORENCIA ===
  npc_commander: {
    faction: 'Guardia de Lorencia',
    greeting: '¡Saludos, {name}! Las murallas de Lorencia resisten, pero la corrupción de Kundun avanza desde las praderas del este y las catacumbas subterráneas. Necesitamos tu acero.',
    topics: [
      { q: '¿Qué está ocurriendo en Lorencia?', a: 'Desde que se rompió el Sello de Etramu, los Budge Dragons y Bull Fighters han perdido el miedo a nuestras antorchas. Peor aún: los muertos se alzan de nuevo en el cementerio norte y bajo la ciudad, en las Catacumbas de Dungeon.', unlockLoreId: 'lore_reg_lorencia' },
      { q: '¿Cuál es el camino de un verdadero héroe?', a: 'Comienza asegurando nuestras puertas, visita Elbeland y limpia las Catacumbas de Dungeon. Luego cruza hacia Noria, conquista la Torre Perdida en Devias, navega Atlans, sobrevive Tarkan y asciende a Ícaro para enfrentar al propio Kundun.', unlockLoreId: 'lore_empire_mu' }
    ]
  },
  npc_lumen: {
    faction: 'Taberna de Lorencia',
    greeting: '¡Bienvenido a la Taberna de Lorencia, {name}! Tengo pociones recién destiladas de Vida, Maná y Escudo SD, además de Frascos de Banda para las cacerías más largas.',
    service: { panel: 'shop', label: 'Abrir Tienda de Pociones y Frascos [K]' },
    topics: [
      { q: '¿Qué rumores se escuchan entre los aventureros?', a: 'Dicen que cada cierto tiempo los Dragones Dorados cruzan una grieta desde Kalima trayendo cofres sellados de Kundun. ¡Si ves el cielo teñirse de oro, corre a cazarlos antes que nadie!', unlockLoreId: 'lore_golden_invasion' },
      { q: '¿Cómo funciona el Escudo SD?', a: 'El vial dorado de Escudo SD absorbe casi la mitad del daño de los monstruos y un 70% en duelos PvP del Valle de Loren. ¡Nunca salgas de cacería sin pociones SD en la tecla [R]!' }
    ]
  },
  npc_pasi: {
    faction: 'Círculo Arcano de Arka',
    greeting: 'Las líneas ley vibran con inquietud bajo tus botas, {name}. Soy Pasi, custodio de los pergaminos arcanos de Lorencia. ¿Buscas conocimiento o poder?',
    service: { panel: 'shop', label: 'Suministros Arcanos y Frascos' },
    topics: [
      { q: 'Háblame de los Dark Wizards y la magia de MU.', a: 'La magia de nuestro continente nace de los mismos cristales que alimentan las Joyas. Un mago prudente domina la Barrera de Alma y jamás olvida interrumpir [4] a un Lich antes de que lance su Rayo Necrótico.', unlockLoreId: 'lore_ord_dw' },
      { q: '¿Qué acecha debajo de Lorencia?', a: 'Las antiguas Catacumbas de Dungeon. Hace décadas sellamos allí al nigromante Gorgon, pero siento sus runas ardiendo bajo la plaza. Toma el portal subterráneo cuando alcances nivel 10.', unlockLoreId: 'lore_reg_dungeon' }
    ]
  },
  npc_hanzo: {
    faction: 'Forja Real de Lorencia',
    greeting: '¡Ja! Buena postura, {name}. Soy Hanzo, el herrero de Lorencia. Si tu hoja no brilla con Bless y Soul, los monstruos de Dungeon se reirán de ti.',
    service: { panel: 'inventory', label: 'Inspeccionar Arsenal y Forjar Joyas [B]' },
    topics: [
      { q: '¿Cómo forjan sus armas los Dark Knights?', a: 'Templamos cada placa en frío y la imbuimos con Joya de Bless hasta +6, luego arriesgamos con Soul hasta +9. A partir de +7 el acero despierta su resplandor sagrado y duplica tu presencia en batalla.', unlockLoreId: 'lore_ord_dk' },
      { q: '¿Dónde consigo mejor equipo?', a: 'Las misiones de campaña, las Cajas de Kundun de los Invasores Dorados y los Jefes de Dungeon, Lost Tower y Atlans otorgan piezas Excelentes y Ancient. También puedes pujar en la Casa de Subastas de Hans.' }
    ]
  },
  npc_goblin: {
    faction: 'Gremio del Caos',
    greeting: '¡Jejeje! ¿Traes Joyas del Caos, {name}? Mi Chaos Machine está ardiendo hoy. ¡Sube tu arma hasta +15, funde Piedras de Armonía o forja unas gloriosas Alas de MU!',
    service: { panel: 'chaos', label: 'Abrir Chaos Machine [G]' },
    topics: [
      { q: '¿Cómo nacieron la Chaos Machine y las Joyas?', a: '¡Secreto de familia goblin! Las Joyas son chispas de la Creación misma. Si mezclas una Joya del Caos con la energía adecuada, puedes hasta dar forma a alas que te permitan caminar los puentes celestes de Ícaro.', unlockLoreId: 'lore_jewels_chaos' },
      { q: '¿Puedo fusionar Cajas de Kundun aquí?', a: '¡Claro que sí! Trae 3 Cajas de Kundun del mismo tier y las fundiré en una Caja superior con botín Ancient y Legendario. ¡Sin riesgo de fallo!' }
    ]
  },
  npc_auction: {
    faction: 'Liga Mercantil de Lorencia',
    greeting: 'El comercio mantiene vivo al imperio incluso en tiempos de guerra, {name}. En mi Casa de Subastas puedes comprar equipo BoE de otros héroes o vender tus hallazgos.',
    service: { panel: 'auction', label: 'Abrir Casa de Subastas [H]' },
    topics: [
      { q: '¿Qué objetos valen más en la subasta?', a: 'Las piezas con opciones Excelentes, Suerte (+3% Crítico) y encantamiento +7 o superior vuelan en minutos. ¡Si encuentras algo que no sea para tu clase, subástalo y financia tus joyas!' }
    ]
  },
  npc_archangel: {
    faction: 'Orden del Arcángel',
    greeting: 'Que la luz del cielo guíe tu senda, {name}. Los santuarios de Blood Castle, Kalima y Kanturu claman por campeones que quiebren el dominio de Kundun.',
    service: { panel: 'dungeon', label: 'Buscador de Mazmorras & Bandas [I]' },
    topics: [
      { q: 'Cuéntame la historia de Blood Castle.', a: 'Sobre el Puente de Sangre cayeron nuestros hermanos al proteger la Espada del Arcángel. Si entras, destruye primero la Puerta de Cristal para quebrar la barrera del Guardián caído.', unlockLoreId: 'lore_archangel_oath' },
      { q: '¿Qué sabemos sobre Kundun y Selupan?', a: 'Kundun aguarda en el octavo abismo de Kalima, mientras que la Refinería de Kanturu ha caído bajo Maya y la bestia glacial Selupan. Ninguno puede ser vencido sin valentía y estrategia.', unlockLoreId: 'lore_boss_kundun_selupan' }
    ]
  },
  npc_battlemaster: {
    faction: 'Vanguardia de Loren',
    greeting: '¡Firme, {name}! El Valle de Loren decide quién gobernará el Continente de MU. Afila tu arma y defiende el honor de tu facción.',
    service: { panel: 'dungeon', label: 'Unirse al Valle de Loren PvP [I]' },
    topics: [
      { q: '¿Por qué combaten la Alianza y la Legión?', a: 'La Alianza busca purgar toda magia oscura bajo el estandarte del Arcángel; la Legión sostiene que solo dominando el poder prohibido de Kundun sobreviviremos. El trono de Loren pertenece al más fuerte.', unlockLoreId: 'lore_loren_war' },
      { q: '¿De dónde provienen los Rage Fighters?', a: 'De la extinta guardia de Kalrutan. Luchan con guanteletes de hierro y energía Chi pura; en los puentes de Loren su Rugido del Dragón rompe líneas enteras.', unlockLoreId: 'lore_ord_rf' }
    ]
  },
  npc_lugard: {
    faction: 'Archivistas del Continente de MU',
    greeting: 'Ah, un alma curiosa en tiempos de acero. Soy Lugard, guardián de las Crónicas de MU. Cada monolito luminoso que descubras en los 13 reinos enriquece nuestro Códice y fortalece tu espíritu.',
    service: { panel: 'lore', label: 'Abrir Códice de Lore de MU [J]' },
    topics: [
      { q: '¿Por qué debo buscar las Piedras de Lore?', a: 'Hemos ocultado 18 monolitos y tomos rúnicos en los 13 reinos —desde la plaza de Lorencia hasta los puentes de Ícaro—. Leer cada uno desbloquea capítulos perdidos de nuestra historia y otorga XP, Zen y prestigio.', unlockLoreId: 'lore_empire_mu' },
      { q: 'Háblame de los Magic Gladiators y Dark Lords.', a: 'Son los dos linajes más raros de MU: los Gladiadores funden acero y hechicería sin yelmo; los Señores Oscuros heredaron la autoridad imperial para comandar ejércitos enteros.', unlockLoreId: 'lore_ord_mg_dl' }
    ]
  },

  // === ELBELAND ===
  npc_rhea: {
    faction: 'Hermandad de Elbeland',
    greeting: 'Las brumas crepusculares te dan la bienvenida a Elbeland, {name}. Soy la Sacerdotisa Rhea. Nuestra aldea de invocadoras necesita tu ayuda contra la plaga que corrompe el valle.',
    topics: [
      { q: '¿Cuál es el origen de Elbeland y las Invocadoras?', a: 'Nuestro linaje nació en el oeste para custodiar los sellos de sangre y pactar con los espíritus elementales. Construimos Elbeland sobre los acantilados para vigilar las rutas entre Lorencia y el abismo.', unlockLoreId: 'lore_reg_elbeland' },
      { q: '¿Cómo luchan las Summoners?', a: 'Con báculos rúnicos y Libros de Maldición. Drenamos la energía vital del enemigo y reflejamos su propia furia contra él.', unlockLoreId: 'lore_ord_sum' }
    ]
  },
  npc_marce: {
    faction: 'Eruditos de Elbeland',
    greeting: '¡Shhh! Mira cómo titilan las runas en los tótems, {name}. Algo antiguo está corrompiendo los Golems Tótem y a los Liches del bosque sur.',
    topics: [
      { q: '¿Qué es ese Golem Tótem gigante?', a: 'Era un guardián esculpido por nuestros ancestros para proteger los puentes de Elbeland. La influencia de Kundun invirtió sus runas y ahora ataca a cualquier viajero.' }
    ]
  },
  npc_silvia: {
    faction: 'Comercio de Elbeland',
    greeting: '¡Hola viajero! Soy Silvia. Si vas a cazar entre las brumas de Elbeland, llévate pociones y elixires antes de cruzar el puente.',
    service: { panel: 'shop', label: 'Abrir Tienda de Elbeland' },
    topics: [
      { q: '¿Qué rutas parten desde Elbeland?', a: 'Desde nuestra plaza puedes regresar a Lorencia o descender hacia las Catacumbas de Dungeon y el Bosque de Noria.' }
    ]
  },
  npc_vault_elb: {
    faction: 'Bóveda de Elbeland',
    greeting: 'Custodio los tesoros y joyas de los viajeros de Elbeland, {name}. Organiza bien tu mochila y abre tus Cajas de Kundun cuando estés a salvo.',
    service: { panel: 'inventory', label: 'Abrir Arsenal & Bóveda [B]' },
    topics: [
      { q: '¿Cómo maximizo mi equipo?', a: 'Equipa piezas de un mismo set o con opción Ancient para activar bonos de conjunto, y aplica Joyas de Armonía en la Chaos Machine para desbloquear atributos dorados.' }
    ]
  },

  // === DUNGEON ===
  npc_derik: {
    faction: 'Exploradores de Lorencia',
    greeting: '¡Gracias a la Luz que llegaste, {name}! Mi escuadrón bajó a las Catacumbas tras el rastro de Gorgon y solo yo logré arrastrarme hasta la entrada...',
    topics: [
      { q: '¿Cómo es Gorgon, el jefe de Dungeon?', a: 'Un coloso de huesos y acero que controla a los Sabuesos Infernales y a los Caballeros Oscuros de la cripta. Si logras derribarlo, aliviarás el asedio sobre Lorencia.', unlockLoreId: 'lore_boss_gorgon' },
      { q: '¿Por qué existe esta necrópolis bajo Lorencia?', a: 'Fue una prisión imperial sellada hace siglos. Sus corredores aún conservan inscripciones antiguas que el Archivista Lugard daría oro por leer.', unlockLoreId: 'lore_reg_dungeon' }
    ]
  },
  npc_charon: {
    faction: 'Vigilantes del Abismo',
    greeting: 'Los vivos rara vez descienden tan hondo sin temblar, {name}. Soy Caronte, guardián de las puertas subterráneas y testigo de mil almas perdidas.',
    service: { panel: 'dungeon', label: 'Ver Mazmorras & Bandas [I]' },
    topics: [
      { q: '¿Qué une a Dungeon con Blood Castle y Kalima?', a: 'Las mismas corrientes de oscuridad fluyen por debajo de todo el continente. Cuando derrotes a Gorgon aquí, prepárate: peores horrores aguardan tras el Puente de Sangre.', unlockLoreId: 'lore_antonias_kundun' }
    ]
  },

  // === NORIA ===
  npc_eo: {
    faction: 'Cónclave de Noria',
    greeting: 'Que el susurro de las hojas te proteja, {name}. El Bosque de Noria siente la podredumbre que se extiende desde el oeste; el Cónclave confía en tu fuerza.',
    topics: [
      { q: 'Cuéntame sobre las Fairy Elves de Noria.', a: 'Somos las guardianas del Árbol del Mundo desde antes de que se levantara la primera piedra de Lorencia. Nuestros arcos y cantos de sanación son el escudo del continente.', unlockLoreId: 'lore_ord_elf' },
      { q: '¿Por qué enloqueció el Guardián Agon?', a: 'Agon custodiaba la arboleda sur, pero bebió del agua envenenada por la sombra de Kundun. Solo derrotándolo en combate honorable podremos liberar su espíritu.', unlockLoreId: 'lore_reg_noria' }
    ]
  },
  npc_lumen_nor: {
    faction: 'Botánica de Noria',
    greeting: '¡Bienvenido al claro mercantil, {name}! Destilo pociones con rocío de Noria y polen cristalino. Abastécete antes de enfrentar a los Golems de Piedra.',
    service: { panel: 'shop', label: 'Abrir Tienda Élfica' },
    topics: [
      { q: '¿Qué hacen los cristales brillantes de Noria?', a: 'Canalizan la aurora feérica sobre el bosque, repeliendo las tinieblas. Por eso el Chaos Goblin eligió nuestras raíces para construir su gran forja.' }
    ]
  },
  npc_goblin_noria: {
    faction: 'Forja Ancestral de Noria',
    greeting: '¡Ajá! ¡Esta es la verdadera Chaos Machine original de Noria, {name}! Aquí nacieron las primeras Alas de Satán, del Cielo y del Elfo. ¿Nos jugamos una combinación?',
    service: { panel: 'chaos', label: 'Forjar en la Chaos Machine [G]' },
    topics: [
      { q: '¿Cuál es el secreto para forjar Alas Nivel 2 y 3?', a: 'Primero forja tus Alas Nivel 1 con Joyas de Chaos, Bless y Soul. Cuando seas más fuerte y consigas materiales en Lost Tower, Ícaro y Kanturu, podrás ascenderlas hasta Nivel 3.', unlockLoreId: 'lore_jewels_chaos' }
    ]
  },
  npc_lyra: {
    faction: 'Cónclave de Noria',
    greeting: 'Siento el pulso del bosque en tu alma, {name}. Soy la Anciana Lyra. Si lees nuestros cristales antiguos, comprenderás por qué Noria jamás puede caer.',
    service: { panel: 'lore', label: 'Consultar Códice de Lore [J]' },
    topics: [
      { q: '¿Qué guardan las crónicas élficas?', a: 'Recuerdan la Era Dorada del Imperio de MU y el día en que Antonias rompió el sello por orgullo. Quien olvida la historia está condenado a repetirla.', unlockLoreId: 'lore_reg_noria' }
    ]
  },

  // === DEVIAS ===
  npc_zienna: {
    faction: 'Centinelas de Devias',
    greeting: 'El frío de Devias no perdona a los débiles, {name}. Soy la Capitana Zienna. Los Yetis y Asesinos rondan la muralla, y la Reina de Hielo amenaza con sepultar la ciudadela.',
    topics: [
      { q: '¿Cómo se convirtió la Reina de Hielo en una amenaza?', a: 'Era nuestra archimaga más noble. Para frenar a las hordas demoníacas fusionó su alma con el glaciar eterno, pero el hielo devoró su compasión.', unlockLoreId: 'lore_boss_icequeen' },
      { q: '¿Qué hay más allá de Devias?', a: 'Al norte se alza la maldita Torre Perdida (Lost Tower), donde los antiguos magos abrieron una puerta al abismo. Solo los más curtidos regresan de sus pisos superiores.', unlockLoreId: 'lore_reg_devias' }
    ]
  },
  npc_sevina: {
    faction: 'Capilla de Devias',
    greeting: 'La paz del cielo te acompañe, {name}. Soy la Sacerdotisa Sevina. Durante siglos he guiado a los héroes de MU en la prueba sagrada de la Evolución y el Pergamino del Emperador.',
    topics: [
      { q: '¿Cuál es la Prueba de la Sacerdotisa Sevina?', a: 'Quien demuestre su valor en Devias y recupere el honor perdido frente a los invasores del hielo despierta su verdadero potencial, multiplicando sus atributos y su fama en el reino.', unlockLoreId: 'lore_ord_mg_dl' },
      { q: '¿Sabes algo sobre la traición de Antonias?', a: 'Rezo cada noche por las almas perdidas en aquella tragedia. La hechicera Lemuria susurró mentiras al oído de Antonias y desató la era de sombra que hoy combatimos.', unlockLoreId: 'lore_antonias_kundun' }
    ]
  },
  npc_isabel: {
    faction: 'Círculo de Hielo de Devias',
    greeting: 'El viento trae cenizas desde la Torre Perdida, {name}. Soy la Maga Isabel. Si vas a cruzar el portal hacia Lost Tower, asegúrate de dominar tus hechizos e interrupciones.',
    topics: [
      { q: '¿Qué ocurrió exactamente en Lost Tower?', a: 'Los sabios construyeron siete pisos para tocar las estrellas, pero rasgaron el plano infernal y liberaron a Balrog. Desde entonces la torre arde en silencio sobre nuestra nieve.', unlockLoreId: 'lore_reg_losttower' }
    ]
  },
  npc_lumen_dev: {
    faction: 'Intendencia de Devias',
    greeting: '¡Abrígate bien, {name}! Soy Caren, intendente de Devias. Tengo pociones térmicas de HP, MP, SD y Frascos de Banda para las expediciones a Lost Tower y Kalima.',
    service: { panel: 'shop', label: 'Abrir Tienda de Devias' },
    topics: [
      { q: '¿Dónde puedo gastar mi reputación?', a: 'Abre el panel de Misiones [L] → pestaña Reputaciones & Intendente. ¡Cuanto más alto tu rango con cada facción, mejores reliquias podrás reclamar!' }
    ]
  },
  npc_marlon: {
    faction: 'Maestros de Armas de MU',
    greeting: '¡Ojo avizor, {name}! Soy Marlon, custodio del Anillo de Honor y maestro del arte supremo del Combo MU. ¿Ya dominaste la cadena de 3 habilidades [1] → [2] → [3]?',
    topics: [
      { q: 'Enséñame el secreto del Combo MU.', a: 'Encadena tus tres habilidades principales en el orden que marca el indicador sobre tu barra de acción. Al completar el tercer golpe liberarás una detonación arcana masiva capaz de derribar élites y jefes.', unlockLoreId: 'lore_ord_dk' }
    ]
  },

  // === LOST TOWER ===
  npc_vael: {
    faction: 'Centinelas de la Torre Perdida',
    greeting: 'Has cruzado el umbral donde la esperanza se apaga, {name}. Soy Vael. Si sigues adelante encontrarás Sombras, Demonios, Caballeros de la Muerte y, en lo más profundo, al propio Balrog.',
    topics: [
      { q: '¿Cómo puedo sobrevivir a Balrog?', a: 'Balrog domina el fuego infernal y enfurece al perder mitad de su vida. Esquiva sus áreas ardientes, mantén lleno tu Escudo SD y golpea con Combos encadenados.', unlockLoreId: 'lore_boss_balrog' },
      { q: '¿Por qué permaneces vigilando esta torre?', a: 'Alguien debe impedir que los Caballeros de la Muerte desciendan hacia Devias. Y también guiar a los valientes hacia el portal que lleva al Reino Sumergido de Atlans.' }
    ]
  },
  npc_julia: {
    faction: 'Viajeras de los Portales',
    greeting: '¡Saludos desde las alturas de ceniza, {name}! Soy Julia, cartógrafa de portales. Puedo abrirte camino hacia Atlans, Tarkan o cualquier provincia que ya conozcas.',
    service: { panel: 'map', label: 'Abrir Atlas de los 13 Reinos [M]' },
    topics: [
      { q: '¿Qué nos espera en el Reino Sumergido de Atlans?', a: 'Una antigua ciudad hundida donde el agua brilla como zafiro y los corales iluminan el fondo marino. Pero ten cuidado: los Bahamut y la Hidra custodian sus corrientes.', unlockLoreId: 'lore_reg_atlans' }
    ]
  },

  // === ATLANS ===
  npc_thalassa: {
    faction: 'Expedición de Atlans',
    greeting: 'Respira hondo, {name} —la magia ancestral de Atlans llena tus pulmones bajo las olas. Soy la Navegante Thalassa. Necesitamos despejar las rutas del arrecife y acabar con la Hidra.',
    topics: [
      { q: '¿Cómo sobrevivió Atlans bajo el mar?', a: 'Cuando la ciudad se hundió, sus archimagos tejieron una cúpula de respiración eterna. Aún hoy los rayos de sol atraviesan la superficie y hacen cantar los corales.', unlockLoreId: 'lore_reg_atlans' },
      { q: 'Háblame de la Hidra de las Profundidades.', a: 'Es un leviatán de tres cabezas capaz de regenerar sus heridas con el agua abisal. ¡Si comienza a canalizar su regeneración, interrúmpela con [4] sin dudar!', unlockLoreId: 'lore_boss_hydra' }
    ]
  },
  npc_coral: {
    faction: 'Mercaderes Abisales',
    greeting: 'Las perlas de Atlans valen una fortuna, {name}, pero bajo el mar una poción a tiempo vale más que mil cofres. ¿Qué necesitas?',
    service: { panel: 'shop', label: 'Suministros de Atlans' },
    topics: [
      { q: '¿Hacia dónde lleva el portal del arrecife?', a: 'Directo al abrasador Desierto de Tarkan, el contraste más extremo del continente: del frío azul del océano al rojo ardiente de los cañones mutantes.' }
    ]
  },

  // === TARKAN ===
  npc_kaelen: {
    faction: 'Nómadas de Tarkan',
    greeting: 'El sol de Tarkan calcina hasta el acero, {name}. Soy el Vigía Kaelen. Los Mutantes, Lobos Sangrientos y el tirano Zaikan reclaman estas dunas —demuestra que eres más duro que el desierto.',
    topics: [
      { q: '¿Por qué Tarkan es un desierto maldito?', a: 'Hace siglos era un valle fértil, pero el choque de ejércitos durante la guerra de Kundun hizo llover fuego sobre la tierra. Nada volvió a florecer, excepto los monstruos.', unlockLoreId: 'lore_reg_tarkan_icarus' },
      { q: '¿Quién es Zaikan?', a: 'Un general demoníaco forjado en magma que comanda a los Tantallos y a los Caballeros del Rayo. Solo quienes lo vencen obtienen paso seguro hacia los Cielos de Ícaro.', unlockLoreId: 'lore_boss_zaikan_phoenix' }
    ]
  },
  npc_oasis: {
    faction: 'Caravana del Oasis',
    greeting: '¡Agua fresca, pociones y frascos de resistencia, {name}! Soy Raul, mercader del oasis de Tarkan. Sin provisiones nadie llega vivo al cañón de Zaikan.',
    service: { panel: 'shop', label: 'Abrir Tienda del Oasis' },
    topics: [
      { q: '¿Es cierto que se puede subir a Ícaro desde aquí?', a: 'Sí, el portal celeste al borde del campamento asciende sobre las nubes hasta los puentes estelares de Ícaro. ¡Equipa tus mejores alas y prepara tus hechizos!' }
    ]
  },

  // === ICARUS ===
  npc_aethel: {
    faction: 'Custodios Celestiales de Ícaro',
    greeting: 'Camina con firmeza sobre el vacío estrellado, {name}. Soy el Serafín Aethel. Has ascendido hasta Ícaro, la fortaleza más alta del Continente de MU, donde el Fénix de la Oscuridad desgarra las nubes.',
    topics: [
      { q: '¿Qué es el Fénix de la Oscuridad?', a: 'Un guardián celestial corrompido por la sombra de Kundun. Sus plumas negras arden con fuego astral y encierran el secreto para forjar las Alas más poderosas del mundo.', unlockLoreId: 'lore_boss_zaikan_phoenix' },
      { q: '¿Por qué no hay tierra bajo Ícaro?', a: 'Ícaro fue erigido por los antiguos como puente entre el cielo y el continente. Sus pasarelas flotan sobre el mar de nubes sostenidas por pura energía arcana.', unlockLoreId: 'lore_reg_tarkan_icarus' }
    ]
  },
  npc_orin: {
    faction: 'Alquimistas Celestiales',
    greeting: '¡Pocos mortales llegan tan alto, {name}! Soy el Sabio Orin. Aquí arriba las joyas resuenan con el cosmos: perfecciona tus alas y prepárate para la batalla final en Kalima y Kanturu.',
    service: { panel: 'chaos', label: 'Forja Celestial (Chaos Machine) [G]' },
    topics: [
      { q: '¿Qué nos espera después de Ícaro?', a: 'Las dos pruebas supremas: descender al abismo de Kalima para destruir a Lord of Kundun, y asaltar la Refinería de Kanturu para enfrentar a Maya y Selupan.', unlockLoreId: 'lore_boss_kundun_selupan' }
    ]
  },

  // === BLOOD CASTLE, KALIMA, KANTURU, LOREN PVP ===
  npc_bc_angel: {
    faction: 'Orden del Arcángel',
    greeting: '¡Héroe... {name}! Mis alas están heridas y los demonios han sellado mi Espada tras la Puerta de Cristal. Cruza el Puente de Sangre, derriba la puerta y derrota al Guardián Caído.',
    topics: [
      { q: '¿Qué sucedió en este puente?', a: 'Fuimos emboscados mientras trasladábamos la reliquia sagrada. Destruir la Puerta de Cristal debilitará el escudo del Guardián y permitirá reclamar la victoria.', unlockLoreId: 'lore_archangel_oath' }
    ]
  },
  npc_lemuria_echo: {
    faction: 'Eco del Pasado',
    greeting: 'Escucha mi lamento, {name}... Soy el Eco de Lemuria, condenada a vagar en la entrada de Kalima por haber engañado a Antonias y liberado a Kundun sobre el mundo.',
    topics: [
      { q: '¿Cómo podemos derrotar a Lord of Kundun?', a: 'Kundun alterna tres fases de furia. Esquiva sus Meteoros del Abismo y su Nova de Sombras, pero sobre todo: ¡INTERRUMPE [4] su Regeneración o jamás caerá!', unlockLoreId: 'lore_boss_kundun_selupan' },
      { q: '¿Por qué traicionaste al Imperio?', a: 'Creí que el poder del abismo nos liberaría de las guerras feudales, pero Kundun no libera: solo devora. Te ruego que termines lo que mi locura comenzó.', unlockLoreId: 'lore_antonias_kundun' }
    ]
  },
  npc_elpis: {
    faction: 'Refinería de Kanturu',
    greeting: 'Bienvenido a las Ruinas de Kanturu, {name}. Soy Elpis, guardiana de la Torre de Refinación donde nacen las Joyas de Armonía. Más allá aguardan Nightmare de Maya y el temible Selupan.',
    service: { panel: 'chaos', label: 'Refinar Joyas de Armonía [G]' },
    topics: [
      { q: '¿Qué poder encierran las Joyas de Armonía?', a: 'Imbuyen tus armas y armaduras con propiedades doradas permanentes como Ignorar Defensa, Mitigación de Daño y Escudo SD máximo. Solo aquí en Kanturu se conocía su fórmula.', unlockLoreId: 'lore_boss_kundun_selupan' }
    ]
  },
  npc_loren_herald: {
    faction: 'Vanguardia de Loren',
    greeting: '¡Las trompetas de guerra suenan sobre el Valle de Loren, {name}! Captura los tres altares estratégicos y demuestra la gloria de tu facción.',
    service: { panel: 'shop', label: 'Suministros de Asedio PvP' },
    topics: [
      { q: '¿Cómo se gana el Asedio de Loren?', a: 'Mantén el control del Puente de Loren, el Patio Real y la Puerta del Dragón mientras derrotas a los campeones rivales. Cada victoria otorga Honor y te acerca al rango de Gran Mariscal.', unlockLoreId: 'lore_loren_war' }
    ]
  },

  // === SHADOW PHANTOM SOLDIER (MU SEASON 6 STARTER BUFF NPC) ===
  npc_phantom: {
    faction: 'Centinela de la Guardia Espectral',
    greeting: 'Saludos, valiente {name}. Soy el Soldado Fantasma de la Guardia Élfica. Puedo otorgarte gratis mi Bendición de Combate de Season 6 (+14% Daño, +18% Defensa y -8% Daño Recibido durante 15 minutos) hasta el Nivel 25.',
    topics: [
      { q: '¿Cómo funciona la Bendición del Soldado Fantasma?', a: 'Al igual que en MU Season 6, cualquier aventurero entre Nivel 1 y 25 puede pedirme esta aura protectora sin costo en Lorencia, Elbeland o Noria para cazar con ventaja en los primeros mapas.' },
      { q: '¿Dónde consigo mascotas y abalorios?', a: 'Los monstruos del mundo abierto, las Box of Kundun y los jefes de mapa pueden soltar Abalorios con efectos activos y Mascotas clásicas como Guardian Angel, Imp, Uniria o Pet Panda. ¡También puedes forjar Dinorant y Fenrir en la Chaos Machine!' }
    ]
  },

  // === MOSS MERCHANT (MU SEASON 6 ZEN GAMBLING SINK) ===
  npc_moss: {
    faction: 'Cofradía Mercantil de Moss',
    greeting: '¡Shhh, acércate, {name}! Soy Moss, coleccionista de reliquias selladas de Season 6. Si te sobra Zen, mis cofres misteriosos pueden revelarte armas Excelentes/Socket, abalorios épicos o mascotas raras al instante.',
    topics: [
      { q: '¿Qué esconden tus Cofres Misteriosos?', a: 'El Cofre de Armas (1,800 Zen) entrega un arma para tu clase con probabilidad de rareza Épica, Legendaria o pieza Socket/380. El Cofre de Abalorios (2,400 Zen) desvela abalorios con efectos activos, y el Cofre de Mascotas (3,000 Zen) puede invocar desde un Pet Panda hasta un Dinorant o Fenrir.' },
      { q: '¿Qué pasa si mi mochila está llena?', a: '¡No temas perder nada! Cualquier tesoro extra que ganes en eventos, cofres o misiones con la mochila llena se guarda automáticamente en tu Buzón Gremory Case dentro de la Mochila [B].' }
    ]
  }
};
