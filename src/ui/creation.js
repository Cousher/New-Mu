import { CLASS_DATA, FACTION_DATA } from '../data/classes.js';
import { sound } from '../engine/audio.js';
import { lineIcon, itemArt, portrait, skillArt } from './art.js';

const profiles = {
  dk: ['Tanque', 'Cuerpo a cuerpo', 'Guerrero de la primera línea de Lorencia. Protege a sus aliados con el escudo y rompe las filas enemigas con un torbellino de acero.'],
  dw: ['Daño mágico', 'A distancia', 'Domina la escarcha y el fuego. Desata tormentas sobre grupos de enemigos y se teletransporta para escapar del peligro.'],
  fe: ['Sanación', 'A distancia', 'Centinela de los bosques de Noria. Combina disparos precisos con auras y curaciones para mantener a su grupo en pie.'],
  mg: ['Daño híbrido', 'Espada y magia', 'Combina la fuerza de la espada con magia rúnica. Alterna entre tajos de fuego y descargas eléctricas de media distancia.'],
  dl: ['Liderazgo', 'Comando', 'Dirige la batalla con su cetro y su cuervo oscuro. Refuerza los golpes críticos de sus aliados y hace temblar la tierra.'],
  sum: ['Maldiciones', 'A distancia', 'Hechicera de Elbeland. Su grimorio encadena rayos, debilita a los enemigos y absorbe su vitalidad.'],
  rf: ['Daño físico', 'Cuerpo a cuerpo', 'Combatiente de Kalrutan. Encadena golpes con sus garras sagradas, atraviesa armaduras y refuerza la vitalidad del grupo.']
};

const names = ['Caelan', 'Elara', 'Aldric', 'Isolde', 'Lucian', 'Seren', 'Thoren', 'Lyra', 'Rhaen', 'Eryndor', 'Astra', 'Nerys'];

export function setUpCreation(onChange) {
  const screen = document.getElementById('startScreen');
  const grid = document.getElementById('classSelectGrid');
  const detail = document.getElementById('classSelectDetail');
  const guide = document.getElementById('classGuide');
  const art = document.getElementById('classArt');
  const preview = document.getElementById('toggleShowcase');
  const heroName = document.getElementById('heroNameInput');
  const ids = Object.keys(CLASS_DATA);
  const choice = { classId: 'dk', factionId: 'alliance', is3D: false };
  const factions = screen.querySelectorAll('[data-faction]');

  grid.innerHTML = ids.map(id => `
    <button class="cls-card" data-cls="${id}" aria-label="${CLASS_DATA[id].name}">
      ${portrait(id)}
      <span class="cc-meta"><strong>${CLASS_DATA[id].name}</strong><span>${profiles[id][0]}</span></span>
      <span class="selection-gem" aria-hidden="true"></span>
    </button>`).join('');

  function openGuide(skillIndex) {
    const c = CLASS_DATA[choice.classId];
    document.getElementById('guideBody').innerHTML = `
      <h2 id="guideTitle">${c.name}</h2>
      <p>${c.armorType} · ${c.resource}</p>
      <div class="guide-skills">${c.skills.map((skill, i) => `
        <div class="guide-skill ${skillIndex === i ? 'highlight' : ''}">
          ${skillArt(c.id, i)}
          <div><strong>${skill.name}</strong> <small>${skill.mp} MP · ${skill.cd} s</small>
            <p>${skill.desc}</p>
          </div>
        </div>`).join('')}</div>
      <p><b>Talentos</b> · ${c.trees.map(t => t.name.split(' (')[0]).join(' · ')}</p>
      ${c.combo ? `<p><b>${c.combo.name}</b> · ${c.combo.seq.map(i => c.skills[i].name).join(' → ')}</p>` : ''}
      ${c.proc ? `<p><b>${c.proc.name}</b> · ${c.proc.desc}</p>` : ''}`;
    guide.showModal();
    guide.scrollTop = 0;
    if (skillIndex >= 0) guide.querySelector('.highlight').scrollIntoView({ block: 'nearest' });
  }

  function selectClass(id) {
    choice.classId = id;
    const c = CLASS_DATA[id];
    const [role, style, description] = profiles[id];
    for (const button of grid.children) {
      button.setAttribute('aria-pressed', button.dataset.cls === id);
    }
    screen.dataset.hero = id;
    art.hidden = id === 'dk';
    if (!art.hidden) art.src = `./assets/ui/${id}.webp`;
    detail.innerHTML = `
      <div class="hero-title">${c.title}</div>
      <h2 aria-live="polite" class="hero-class ${c.name.length > 12 ? 'long' : ''}">${c.name}</h2>
      <div class="hero-role">${lineIcon(c.skills[0].icon, 17)} ${role}<i></i>${style}</div>
      <p class="hero-desc">${description}</p>
      <div class="section-rule"><button id="guideOpen" aria-haspopup="dialog">Habilidades ${lineIcon('info', 15)}</button></div>
      <div class="preview-spells">${c.skills.map((skill, i) => `
        <button data-preview="${i}" title="${skill.name} · ${skill.desc}" aria-label="${skill.name}" aria-haspopup="dialog">
          ${skillArt(c.id, i)}
        </button>`).join('')}</div>`;
    onChange?.(id, choice.factionId, null);
  }

  function previewHero(classId, factionId = choice.factionId, customVis = null) {
    const id = CLASS_DATA[classId] ? classId : 'dk';
    screen.dataset.hero = id;
    art.hidden = id === 'dk';
    if (!art.hidden) art.src = `./assets/ui/${id}.webp`;
    onChange?.(id, FACTION_DATA[factionId] ? factionId : 'alliance', customVis);
  }

  function cycle(step, focus = false) {
    if (choice.onCycle?.(step)) return;
    const id = ids[(ids.indexOf(choice.classId) + step + ids.length) % ids.length];
    selectClass(id);
    if (focus) grid.querySelector('[aria-pressed="true"]').focus();
    sound.playClick();
  }

  detail.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (button) openGuide(Number(button.dataset.preview ?? -1));
  });
  grid.addEventListener('click', e => {
    const button = e.target.closest('[data-cls]');
    if (!button) return;
    selectClass(button.dataset.cls);
    sound.playClick();
  });
  grid.addEventListener('keydown', e => {
    const step = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    cycle(step, true);
  });
  for (const button of factions) {
    const id = button.dataset.faction;
    button.title = FACTION_DATA[id].motto;
    button.innerHTML = `${itemArt(id)}<span>${FACTION_DATA[id].name}</span>`;
    button.addEventListener('click', () => {
      choice.factionId = id;
      factions.forEach(b => b.setAttribute('aria-pressed', b === button));
      onChange?.(choice.classId, id);
      sound.playClick();
    });
  }
  document.getElementById('prevHero').innerHTML = lineIcon('left');
  document.getElementById('nextHero').innerHTML = lineIcon('right');
  document.getElementById('prevHero').onclick = () => cycle(-1);
  document.getElementById('nextHero').onclick = () => cycle(1);
  function set3D(enabled) {
    const next = !!enabled && !screen.classList.contains('gallery-only');
    if (choice.is3D === next) return;
    choice.is3D = next;
    preview.setAttribute('aria-pressed', choice.is3D);
    preview.innerHTML = choice.is3D ? lineIcon('image', 18) + 'Ilustración' : lineIcon('cube', 18) + 'Modelo 3D';
    screen.classList.toggle('preview-3d', choice.is3D);
    window.dispatchEvent(new Event('resize'));
  }
  preview.innerHTML = lineIcon('cube', 18) + 'Modelo 3D';
  preview.onclick = () => {
    set3D(!choice.is3D);
    sound.playClick();
  };
  const roll = document.getElementById('rollName');
  roll.innerHTML = lineIcon('dice');
  roll.onclick = () => {
    const options = names.filter(name => name !== heroName.value);
    heroName.value = options[Math.floor(Math.random() * options.length)];
    sound.playClick();
  };
  document.getElementById('accountOpen').insertAdjacentHTML('afterbegin', lineIcon('user', 17));
  screen.querySelectorAll('dialog').forEach(dialog => {
    dialog.querySelector('[data-close]')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (e.clientX < bounds.left || e.clientX > bounds.right || e.clientY < bounds.top || e.clientY > bounds.bottom) dialog.close();
    });
  });
  choice.selectClass = selectClass;
  choice.previewHero = previewHero;
  choice.set3D = set3D;
  choice.onCycle = null;
  selectClass(choice.classId);
  return choice;
}

// Escape and backdrop dismissals always cancel, including when registration offers an import.
export function askAboutSave(title, message, accept, decline) {
  const dialog = document.getElementById('saveDecision');
  dialog.querySelector('h2').textContent = title;
  dialog.querySelector('p').textContent = message;
  dialog.querySelector('[value="accept"]').textContent = accept;
  const alternate = dialog.querySelector('[value="decline"]');
  alternate.textContent = decline || '';
  alternate.classList.toggle('hidden', !decline);
  dialog.returnValue = 'cancel';
  dialog.showModal();
  return new Promise(resolve => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
  });
}

// Browsers without a usable WebGL context can still explore every class and skill.
export function showGalleryOnly() {
  const screen = document.getElementById('startScreen');
  screen.classList.add('gallery-only');
  document.getElementById('serverStatusBadge').textContent = 'Galería';
  const warning = document.getElementById('entryError');
  warning.textContent = 'No se pudo iniciar la vista 3D. Para jugar, usa un navegador compatible con WebGL 2 y activa la aceleración gráfica.';
  warning.classList.remove('hidden');
  const retry = document.getElementById('btnStartGame');
  retry.textContent = 'Reintentar';
  retry.className = 'btn-gold';
  retry.onclick = () => location.reload();
}
