'use strict';
// Die Kontaktseite nutzt weiterhin den Versand, den E-Mail-Entwurf und die Kopierfunktion aus seite.js.
(() => {
  const box = document.querySelector('.quote');
  if (!box) return;
  const form = box.querySelector('#request');
  const get = selector => box.querySelector(selector);
  const all = selector => Array.from(box.querySelectorAll(selector));
  const pages = all('.quote-page');
  const steps = all('.quote-steps button');
  const next = get('.quote-next'), back = get('.quote-back');
  const send = get('.quote-send'), restart = get('.quote-restart');
  const service = form.elements.service, message = form.elements.message;
  const date = get('#quote-start'), dateBox = get('.quote-date');
  const notes = get('#quote-details');
  const labels = new Map(Array.from(service.options, opt => [opt.value,opt.text]));
  const categories = {
    einfahrt: ['pflasterarbeiten','entwaesserung','baggerarbeiten','abbrucharbeiten'],
    terrasse: ['terrassenbau','pflasterarbeiten','abbrucharbeiten','entwaesserung'],
    wege: ['wege-und-treppen','pflasterarbeiten','entwaesserung','abbrucharbeiten'],
    zaun: ['zaunbau','baggerarbeiten','abbrucharbeiten'],
    garten: ['gruenpflege','gruenschnitt','entwaesserung','baggerarbeiten'],
    erdarbeiten: ['baggerarbeiten','abbrucharbeiten','entwaesserung'],
    mehrere: [...labels.keys()].filter(k => k!=='ortstermin' && k!=='all'),
    beratung: []
  };
  const hints = {
    einfahrt: 'Zum Beispiel Belag, Zufahrt oder gewünschtes Pflastermuster',
    terrasse: 'Welche Platten wünschen Sie sich? Gibt es einen alten Belag?',
    wege: 'Zum Beispiel Länge des Weges, Stufen oder Höhenunterschiede',
    zaun: 'Zum Beispiel Zaunhöhe, Material, Tore und vorhandener Zaun',
    garten: 'Welche Arbeiten wünschen Sie sich und wie oft?',
    erdarbeiten: 'Was soll entfernt werden? Wie breit ist die Zufahrt?',
    mehrere: 'Welche Flächen gehören dazu und was soll sich ändern?',
    beratung: 'Worüber möchten Sie mit uns sprechen?'
  };
  const iconFor = new Map();
  document.querySelectorAll('#leistungen-menu li a').forEach(link => {
    const slug = link.getAttribute('href').split('/').pop().replace(/\.html$/,'');
    iconFor.set(slug,link.querySelector('svg'));
  });
  iconFor.set('ortstermin',get('[value="datum"] + span svg'));
  const checkDate = () => {
    const d = new Date();
    date.min = [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  };
  const selected = name => get('input[name="'+name+'"]:checked');
  const textOf = input => input?.nextElementSibling.textContent.trim() || '';
  const checkedServices = () => all('input[name="arbeit"]:checked').map(node=>node.value);
  const element = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  };
  let step = 0, currentArea = '', sending = false;
  function makeChoice(name, value, title, checked, icon) {
    const label = element('label','choice');
    const input = element('input');
    input.type = name === 'arbeit' ? 'checkbox' : 'radio';
    input.name = name;
    input.value = value;
    input.checked = checked;
    const body = element('span','choice-body');
    if (icon) body.append(icon.cloneNode(true));
    if (value === 'all') {
      const symbol = document.createElementNS('http://www.w3.org/2000/svg','svg');
      symbol.setAttribute('class','icon');
      symbol.setAttribute('aria-hidden','true');
      const use = document.createElementNS(symbol.namespaceURI,'use');
      use.setAttribute('href','#messages');
      symbol.append(use);
      body.append(symbol);
    }
    body.append(element('span','',title));
    label.append(input,body);
    return label;
  }
  function changeArea(area, initial = '') {
    if (area === currentArea) return;
    currentArea = area;
    const keys = [...categories[area],'ortstermin','all'];
    const choices = keys.map(key => makeChoice('arbeit',key,
      key === 'all' ? 'Allgemeine Anfrage' : key === 'ortstermin' ? 'Beratung vor Ort' : labels.get(key),
      key === initial, iconFor.get(key)));
    if (area === 'beratung') choices.forEach(label => label.querySelector('input').type = 'radio');
    get('.service-choices').replaceChildren(...choices);
    get('#service-hint').textContent = area === 'beratung'
      ? 'Wünschen Sie einen Termin vor Ort oder haben Sie eine Frage?'
      : 'Sie können mehrere Leistungen auswählen.';
    let units = ['Bis 25 m²','Über 25 bis 75 m²','Über 75 m²','Noch offen'];
    let heading = 'Wie groß ist die Fläche?';
    if (area === 'zaun') {
      heading = 'Wie lang soll der Zaun sein?';
      units = ['Bis 10 m','Über 10 bis 30 m','Über 30 m','Noch offen'];
    } else if (['mehrere','beratung','wege','erdarbeiten'].includes(area)) {
      heading = 'Was haben Sie vor?';
      units = ['Neu anlegen','Bestehendes ändern','Mehrere Arbeiten','Noch offen'];
      if (area === 'erdarbeiten') units = ['Aushub','Rückbau','Beides','Noch offen'];
    }
    get('#quote-scale').textContent = heading;
    get('#quote-scale-help').textContent = heading==='Was haben Sie vor?'
      ? 'Wenn Sie unsicher sind, wählen Sie „Noch offen“.'
      : 'Eine grobe Schätzung reicht aus.';
    get('.size-choices').replaceChildren(...units.map(v=>makeChoice('umfang',v,v,false)));
    notes.placeholder = hints[area];
  }
  function validStep() {
    if (step === 0) return !!selected('bereich');
    if (step === 1) return checkedServices().length > 0;
    if (step === 2) return !!selected('umfang');
    if (step === 3) return !!selected('zeit') && (date.disabled || !!date.value);
    return true;
  }
  function updateNext() {
    const wantDate = selected('zeit')?.value === 'datum';
    dateBox.hidden = !wantDate;
    date.disabled = !wantDate;
    next.disabled = !validStep();
  }
  function summarize() {
    const picked = checkedServices();
    const timing = date.disabled ? textOf(selected('zeit')) :
      date.value.split('-').reverse().join('.') + ' (Wunschtermin)';
    const rows = [
      ['Bereich',textOf(selected('bereich'))],
      ['Leistung',picked.map(v=>v==='ortstermin'?'Beratung vor Ort':labels.get(v)).join(', ')],
      ['Umfang',selected('umfang').value],
      ['Termin',timing]
    ];
    if (notes.value.trim()) rows.push(['Hinweis',notes.value.trim()]);
    const summary = get('.quote-review dl');
    summary.replaceChildren();
    rows.forEach(([key,value]) => {
      const row = element('div');
      row.append(element('dt','',key),element('dd','',value));
      summary.append(row);
    });
    // Der PHP-Endpunkt erwartet genau eine vorhandene Leistung. Der Text enthält die gesamte Auswahl.
    service.value = picked.length === 1 ? picked[0] : 'all';
    message.value = rows.filter(([key]) => key !== 'Leistung' || picked.length > 1)
      .map(row => row.join(': ')).join('\n');
  }
  function display(index, focus = true) {
    step = index;
    const contact = step === 4;
    const done = step === 5;
    pages.forEach((page,i) => {
      page.hidden = i !== step;
      page.disabled = page.hidden;
    });
    steps.forEach((btn,i) => {
      btn.disabled = done || i >= step;
      if (i===step) btn.setAttribute('aria-current','step');
      else btn.removeAttribute('aria-current');
      btn.classList.toggle('is-complete',i<step);
    });
    box.style.setProperty('--progress',Math.min(step+1,5)*20+'%');
    get('.quote-controls').hidden = done;
    get('.quote-delivery').hidden = !contact;
    restart.hidden = !done;
    send.hidden = !contact;
    back.hidden = !step;
    next.hidden = contact;
    if (step === 3) checkDate();
    updateNext();
    if (contact) summarize();
    if (!done) {
      get('output').replaceChildren();
      get('#fallback').hidden = true;
    }
    if (!focus) return;
    if (!done) pages[step].querySelector('h3').focus({preventScroll:true});
    const bounds = box.getBoundingClientRect();
    const top = document.querySelector('header').getBoundingClientRect().height + 12;
    if (bounds.top < top || bounds.bottom > innerHeight - 8) {
      box.scrollIntoView({block:'start',behavior:'instant'});
    }
  }
  function forward() {
    if (step >= 4 || !validStep()) return;
    if (step === 3 && !date.disabled) {
      checkDate();
      if (!date.reportValidity()) return;
    }
    display(step+1);
  }
  function jump(index) {
    if (index < 0 || index >= step || step === 5 || (sending && send.disabled)) return;
    display(index);
  }
  form.addEventListener('change', event => {
    const item = event.target;
    if (item.name==='bereich') changeArea(item.value);
    if (item.name==='arbeit' && item.checked) {
      for (const other of all('[name="arbeit"]')) {
        if (other !== item && (item.value==='all' || other.value==='all')) other.checked=false;
      }
    }
    updateNext();
  });
  date.addEventListener('input',updateNext);
  next.addEventListener('click',forward);
  back.addEventListener('click',()=>jump(step-1));
  steps.forEach((btn,i)=>btn.addEventListener('click',()=>jump(i)));
  form.addEventListener('keydown',event=>{
    if (step<4 && event.key==='Enter' && event.target.tagName==='INPUT' && !event.isComposing) {
      event.preventDefault();
      forward();
    }
  });
  form.addEventListener('submit', event=>{
    if (step!==4) {
      event.preventDefault();
      event.stopImmediatePropagation();
      forward();
    } else {
      sending = !send.disabled;
      summarize();
    }
  },true);
  // seite.js setzt das Formular erst nach bestätigtem Versand zurück.
  form.addEventListener('reset',()=>{
    queueMicrotask(()=>{
      currentArea='';
      get('.service-choices').replaceChildren();
      get('.size-choices').replaceChildren();
      get('.quote-review dl').replaceChildren();
      display(sending ? 5 : 0);
      sending = false;
    });
  });
  restart.addEventListener('click',()=>display(0));
  const preset = service.value;
  const areaFor = {
    'pflasterarbeiten':'einfahrt','terrassenbau':'terrasse','wege-und-treppen':'wege','zaunbau':'zaun',
    'gruenpflege':'garten','gruenschnitt':'garten','abbrucharbeiten':'erdarbeiten',
    'baggerarbeiten':'erdarbeiten','entwaesserung':'einfahrt','ortstermin':'beratung'
  };
  if (areaFor[preset]) {
    const area = areaFor[preset];
    get('[name="bereich"][value="'+area+'"]').checked = true;
    changeArea(area,preset);
  } else if (selected('bereich')) {
    changeArea(selected('bereich').value);
  }
  display(0,false);
  form.hidden = false;
  if ('IntersectionObserver' in window) {
    const watcher = new IntersectionObserver(([entry])=>{
      document.body.classList.toggle('quote-in-view',entry.isIntersecting);
    });
    watcher.observe(box);
  }
})();
