'use strict';
(() => {
  const offline = typeof previewData !== 'undefined';
  // Über file:// gibt es keinen Server, der Verzeichnislinks auflöst.
  if (!offline && location.protocol === 'file:') {
    function restoreFileLinks(root) {
      root.querySelectorAll('a[href]').forEach(a => {
        const path = a.getAttribute('href');
        if (/^(?!\/|[a-z]+:)[^?#]*\/(?=[?#]|$)/i.test(path)) {
          a.setAttribute('href', path.replace(/^[^?#]+/, part => part + 'index.html'));
        }
      });
      root.querySelectorAll('template').forEach(t => restoreFileLinks(t.content));
    }
    restoreFileLinks(document);
  }
  const base = document.body.dataset.root || '';
  const src = (code, compact=false) => offline ? previewData.images[code] : base+'bilder/'+code+(compact ? '-sm' : '')+'.webp';
  const $ = (selector, root=document) => root.querySelector(selector);
  const $$ = (selector, root=document) => [...root.querySelectorAll(selector)];
  const loop = (n,length) => (n%length+length)%length;
  function setArrows(id, move) {
    $$('#' + id + ' button').forEach((button, i) => button.addEventListener('click', () => move(i ? 1 : -1)));
  }
  function swipe(element, move) {
    let point;
    element.addEventListener('touchstart', event => {
      point = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive:true});
    element.addEventListener('touchend', event => {
      if (!point) return;
      const dx = event.changedTouches[0].clientX - point.clientX;
      const dy = event.changedTouches[0].clientY - point.clientY;
      if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy)*1.6) move(dx < 0 ? 1 : -1);
      point = null;
    }, {passive:true});
    element.addEventListener('touchcancel', () => {point = null}, {passive:true});
  }
  
  // Nur Inhalte im Seitenkörper und im Footer. Die Startseiten-Diashow läuft eigenständig.
  function setupScrollReveal(signal) {
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    if(reduced.matches || !('IntersectionObserver' in window))return;
    const pending=new Map();
    const observer=new IntersectionObserver(entries=>{
      const order=new Map();
      for(const entry of entries){
        if(!entry.isIntersecting)continue;
        const el=entry.target;
        const item=pending.get(el);
        if(!item)continue;
        observer.unobserve(el);
        pending.delete(el);
        el.classList.remove('reveal-pending');
        if(el.matches(':focus-within') || entry.boundingClientRect.bottom<0)continue;
        // Nur gleichzeitig sichtbare Geschwister zeitlich staffeln.
        const parent=el.parentElement;
        const index=order.get(parent)||0;
        order.set(parent,index+1);
        const delay=(index%item.cycle)*item.interval;
        if(delay)el.style.setProperty('--reveal-delay',delay+'ms');
        el.dataset.reveal=item.direction;
        const finish=event=>{
          if(event.target!==el || event.animationName!=='reveal-motion')return;
          el.removeEventListener('animationend',finish);
          el.removeEventListener('animationcancel',finish);
          delete el.dataset.reveal;
          el.style.removeProperty('--reveal-delay');
        };
        el.addEventListener('animationend',finish);
        el.addEventListener('animationcancel',finish);
      }
    },{rootMargin:'0px 0px -24px 0px'});
    function watch(selector,direction='up',interval=0,cycle=4){
      const item={direction,interval,cycle};
      for(const el of $$(selector)){
        if(el.closest('.hero,dialog,header') || pending.has(el))continue;
        pending.set(el,item);
        observer.observe(el);
      }
    }
    // Startseite
    watch('.reasons li','up',110);
    watch('#leistungen .section-head>*, #leistungen>.btn, .process .section-head>*','up',95);
    watch('.service-grid .service, .review-card','up',95,3);
    watch('.windrose, .compare-headings, .compare-picker','left',100);
    watch('.split-content>div, .compare-stage','right');
    watch('.process ol li, .about-values li','up',100);
    watch('.reviews-heading, .review-score, .review-bottom, .garden-contact .wrap');
    // Übersicht, Betrieb und Leistungen. Aufeinanderfolgende Zeilen wechseln die Seiten.
    watch('.portfolio-banner>img, .service-cover','fade');
    watch('.portfolio-banner>.wrap, .service-copy, .about-values h2');
    watch('.overview-row:nth-child(odd) .overview-photo, .overview-row:nth-child(even) .overview-info, .service-scope>div','left');
    watch('.overview-row:nth-child(even) .overview-photo, .overview-row:nth-child(odd) .overview-info, .story-text','right');
    watch('.scope-list li','right',135,3);
    watch('.photo-block .section-head, .series-head, .related .section-head');
    watch('.service-row button, .detail-photos figure, .work-card','up',95,3);
    // Projekte und Galerie, auch nachträglich eingeblendete Bilder
    watch('.list-intro .page-head, .filterrow, .group-title, .project-heading, .similar-heading');
    watch('.portfolio-card, .showcase-shot, .album-tiles button','up',75);
    watch('.extra-control, .reference #vergleich .section-head, .reference #vergleich .compare');
    watch('.design-notes>div','left');
    watch('.design-notes .spec-sheet','right');
    // Fragen, Kontakt und Rechtliches
    watch('.faq .wrap>div:first-child>*, .faq-lists h2','left',75);
    watch('.questions details','right',100);
    watch('.inquiry-text, .inquiry-info, .legal-page aside','left',95);
    watch('.inquiry-form','right');
    watch('.legal-page article>*','up',75);
    watch('.overview-contact>.wrap, .service-booking>.wrap, .endcall>.wrap');
    watch('.footer-top>*, .footer-bottom','up',80);
    // Ohne Skript und bei reduzierter Bewegung bleiben alle Inhalte sichtbar.
    const stop=()=>{
      observer.disconnect();
      for(const el of pending.keys())el.classList.remove('reveal-pending');
      pending.clear();
    };
    signal.addEventListener('abort',stop,{once:true});
    reduced.addEventListener?.('change',stop,{once:true,signal});
    for(const el of pending.keys())el.classList.add('reveal-pending');
  }

  function setupReviews(reviews,opts){
    const track=$('.review-list',reviews);
    const cards=$$('.review-card',track);
    const buttons=$('.review-nav',reviews);
    const status=$('#review-status',reviews);
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    if(cards.length<2)return;

    const count=cards.length;
    const cardAt=slot=>cards[loop(start+slot,count)];
    let start=0, first=0, shown=0, last=0, step=1, width=0;
    let timer, settled, drag=null, touching=false, keyboard=false;
    let inView=!('IntersectionObserver' in window);

    function restart(){
      clearTimeout(timer);
      if(!last || !inView || document.hidden || reduce.matches || drag || touching || keyboard)return;
      timer=setTimeout(()=>move(1,false),3000);
    }

    // Am Rand die Karten umsortieren. Die sichtbaren Beiträge bleiben an Ort und Stelle.
    function center(index){
      first=Math.floor(last/2);
      start=loop(index-first,count);
      cards.forEach((card,i)=>{card.style.order=loop(i-start,count)});
      step=cardAt(1).offsetLeft-cardAt(0).offsetLeft || 1;
      track.scrollTo({left:cardAt(first).offsetLeft,behavior:'instant'});
    }
    function layout(){
      const columns=Number(getComputedStyle(track).getPropertyValue('--shown')) || 1;
      if(width===track.clientWidth && columns===shown)return;
      width=track.clientWidth;
      shown=Math.min(count,columns);
      last=count-shown;
      buttons.hidden=!last;
      track.classList.toggle('has-controls',last>0);
      track.tabIndex=last ? 0 : -1;
      center(start+first);
      restart();
    }
    function move(delta,announce=true){
      if(!last || drag)return;
      if(first+delta<0 || first+delta>last)center(start+first);
      first=loop(first+delta,last+1);
      const target=cardAt(first);
      if(announce && delta){
        const incoming=delta>0 ? cardAt(first+shown-1) : target;
        status.textContent=$('blockquote',incoming).textContent;
      }
      track.scrollTo({left:target.offsetLeft,behavior:reduce.matches?'instant':'smooth'});
      restart();
    }
    function sync(){
      if(drag)return;
      first=Math.max(0,Math.min(last,Math.round(track.scrollLeft/step)));
      if(last>1 && (first===0 || first===last))center(start+first);
    }
    if('onscrollend' in track){
      track.addEventListener('scrollend',sync,opts);
    }else{
      track.addEventListener('scroll',()=>{
        clearTimeout(settled);
        settled=setTimeout(sync,130);
      },{...opts,passive:true});
    }
    $$('button',buttons).forEach((button,i)=>{
      button.addEventListener('click',()=>move(i ? 1 : -1),opts);
    });
    reviews.addEventListener('keydown',event=>{
      if(event.altKey || event.ctrlKey || event.metaKey || !event.target.closest('.review-nav,.review-list'))return;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      event.preventDefault();
      keyboard=true;
      if(event.key==='Home' || event.key==='End'){
        center(event.key==='Home'?0:last);
        status.textContent=$('blockquote',cardAt(first)).textContent;
        restart();
      }else move(event.key==='ArrowRight'?1:-1);
    },opts);
    reviews.addEventListener('focusin',event=>{
      keyboard=event.target.matches(':focus-visible');
      restart();
    },opts);
    reviews.addEventListener('focusout',()=>{keyboard=false;restart()},opts);

    // Touch und Trackpad scrollen nativ. Mit der Maus lässt sich die Reihe direkt ziehen.
    track.addEventListener('touchstart',()=>{touching=true;restart()},{...opts,passive:true});
    const releaseTouch=event=>{touching=event.touches.length>0;restart()};
    track.addEventListener('touchend',releaseTouch,{...opts,passive:true});
    track.addEventListener('touchcancel',releaseTouch,{...opts,passive:true});
    track.addEventListener('wheel',event=>{if(event.deltaX)restart()},{...opts,passive:true});
    track.addEventListener('pointerdown',event=>{
      if(!last || event.pointerType!=='mouse' || event.button!==0)return;
      event.preventDefault();
      keyboard=false;
      drag={id:event.pointerId,x:event.clientX,left:track.scrollLeft};
      track.setPointerCapture(event.pointerId);
      track.classList.add('is-dragging');
      restart();
    },opts);
    track.addEventListener('pointermove',event=>{
      if(drag && event.pointerId===drag.id)track.scrollLeft=drag.left+drag.x-event.clientX;
    },opts);
    function releaseMouse(event){
      if(!drag || event.pointerId!==drag.id)return;
      const dx=drag.x-event.clientX;
      const delta=event.type==='pointerup' && Math.abs(dx)>Math.min(step*.2,48) ? Math.sign(dx) : 0;
      drag=null;
      track.classList.remove('is-dragging');
      move(delta);
    }
    for(const name of ['pointerup','pointercancel','lostpointercapture'])track.addEventListener(name,releaseMouse,opts);

    if('IntersectionObserver' in window){
      const observer=new IntersectionObserver(([entry])=>{
        inView=entry.isIntersecting && entry.intersectionRatio>=.25;
        restart();
      },{threshold:.25});
      observer.observe(track);
      opts.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
    }
    document.addEventListener('visibilitychange',restart,opts);
    reduce.addEventListener?.('change',restart,opts);
    window.addEventListener('resize',layout,opts);
    opts.signal.addEventListener('abort',()=>{clearTimeout(timer);clearTimeout(settled)},{once:true});
    layout();
  }

  let controller;
  function setup(fragment=location.hash) {
    if(controller)controller.abort();
    controller = new AbortController();
    const opts = {signal:controller.signal};
    const params = new URLSearchParams(offline ? fragment.split('?')[1] : location.search);
    const menu = $('.menu');
    const nav = $('#hauptmenu');
    const group = $('.services-nav', nav);
    const expand = $('.services-toggle', group);
    const list = $('.services-popover', group);
    const links = $$('a', list);
    const compact = matchMedia('(max-width:960px)');
    const allServices = $('.services-all', list);
    // Links, Reihenfolge und kompakte Navigation der bestehenden Seiten beibehalten.
    if (!$('.services-intro', allServices)) {
      const intro = document.createElement('div');
      intro.className = 'services-intro';
      const label = document.createElement('span');
      label.className = 'kicker';
      label.textContent = 'Unsere Expertise';
      const title = document.createElement('strong');
      title.textContent = 'Garten- und Landschaftsbau in Berlin und Umgebung.';
      intro.append(label, title);
      allServices.prepend(intro);
      const more = document.createElement('span');
      more.className = 'services-more';
      more.textContent = ' ansehen';
      $('a', allServices).insertBefore(more, $('.icon', allServices));
    }
    let closeTimer, openedByHover = false;
    function showServices(open, hover = false) {
      clearTimeout(closeTimer);
      openedByHover = open && hover;
      list.hidden = !open;
      expand.setAttribute('aria-expanded', String(open));
      if (open) list.scrollTop = 0;
    }
    function toggle(state) {
      showServices(false);
      nav.classList.toggle('open',state);
      menu.setAttribute('aria-expanded',String(state));
      menu.setAttribute('aria-label',state ? 'Menü schließen':'Menü öffnen');
      if (state) nav.scrollTop = 0;
    }
    group.addEventListener('pointerenter', event => {
      clearTimeout(closeTimer);
      if (event.pointerType === 'mouse' && !compact.matches && list.hidden) showServices(true, true);
    }, opts);
    group.addEventListener('pointerleave', event => {
      if (event.pointerType !== 'mouse' || compact.matches) return;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        if (!group.matches(':hover') && !list.contains(document.activeElement)) showServices(false);
      }, 160);
    }, opts);
    opts.signal.addEventListener('abort', () => clearTimeout(closeTimer), {once:true});
    expand.addEventListener('click', event => {
      // Der erste Mausklick auf den Pfeil hält das durch Hover geöffnete Menü offen.
      showServices(list.hidden || (openedByHover && event.detail > 0));
    }, opts);
    group.addEventListener('focusout', event => {
      if (!group.contains(event.relatedTarget)) showServices(false);
    }, opts);
    group.addEventListener('keydown', event => {
      const at = links.indexOf(event.target);
      if (!compact.matches && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        const count = links.length - 1;
        if (at < 0 || at >= count) return;
        event.preventDefault();
        const step = Math.ceil(count / 3);
        links[loop(at + (event.key === 'ArrowRight' ? step : -step), count)].focus();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (list.hidden) showServices(true);
      links[at < 0 ? (direction > 0 ? 0 : links.length - 1) : loop(at + direction,links.length)].focus();
    }, opts);
    menu.addEventListener('click', event => {
      const open = !nav.classList.contains('open');
      toggle(open);
      if (open && event.detail === 0) $('a', nav).focus();
    }, opts);
    nav.addEventListener('focusout', event => {
      if (nav.classList.contains('open') && event.relatedTarget &&
          !nav.contains(event.relatedTarget) && event.relatedTarget !== menu) toggle(false);
    }, opts);
    document.addEventListener('click', event => {
      if (menu.contains(event.target) || expand.contains(event.target)) return;
      if (!nav.contains(event.target) || event.target.closest('a')) toggle(false);
    }, opts);
    document.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return;
      if (!list.hidden) {
        const returnFocus = list.contains(document.activeElement);
        showServices(false);
        if (returnFocus) expand.focus();
      } else if (nav.classList.contains('open')) {
        toggle(false);
        menu.focus();
      }
    }, opts);
    compact.addEventListener('change', () => toggle(false), opts);
    window.addEventListener('pageshow', event => {if (event.persisted) toggle(false)}, opts);
    if($('.hero')) {
      const hero=$('.hero');
      const panels=$$('.hero-panel',hero);
      const photos=$$('.backdrops img',hero);
      const details=$('#hero-topic');
      const tabs=$$('.hero-tabs button',hero);
      const bars=tabs.map(tab=>$('span',tab));
      const togglePlay=$('.hero-toggle',hero);
      const counter=$('#hero-index',hero);
      const status=$('#slidetext',hero);
      const reduced=matchMedia('(prefers-reduced-motion: reduce)');
      const interval=4000;
      let current=0, requested=0, elapsed=0, startedAt=0, frame=0;
      let paused=reduced.matches, inView=true, manual=false, hovering=false;
      function paint(value){
        bars[current].style.transform='translateY(-50%) scaleX('+value+')';
        // Der Zoom bleibt beim Poolmotiv, auch wenn sich die Reihenfolge ändert.
        if(photos[current].classList.contains('hero-pool')){
          photos[current].style.transform=reduced.matches?'none':'scale('+(1.035+.024*value)+')';
        }
      }
      function tick(time){
        if(!startedAt)startedAt=time;
        const progress=Math.min(1,(elapsed+time-startedAt)/interval);
        paint(progress);
        if(progress<1){
          frame=requestAnimationFrame(tick);
        }else{
          startedAt=0;
          elapsed=0;
          select(current+1,false);
        }
      }
      function syncClock(reset=false){
        cancelAnimationFrame(frame);
        if(startedAt)elapsed+=Math.max(0,performance.now()-startedAt);
        startedAt=0;
        if(reset)elapsed=0;
        if(requested===current)paint(Math.min(1,elapsed/interval));
        if(!paused && !hovering && !details.open && !document.hidden && inView && requested===current){
          frame=requestAnimationFrame(tick);
        }
      }
      function setPaused(state){
        paused=state;
        togglePlay.setAttribute('aria-pressed',String(state));
        togglePlay.setAttribute('aria-label',state?'Automatischen Wechsel starten':'Automatischen Wechsel pausieren');
        syncClock();
      }
      async function commit(){
        const target=requested;
        const img=photos[target];
        if(target===current){ syncClock(true);return; }
        if(img.decode && !reduced.matches){
          try{ await img.decode(); }catch{}
          if(target!==requested || target===current || opts.signal.aborted || details.open)return;
        }
        if(!img.complete || !img.naturalWidth)return;
        panels.forEach((panel,index)=>{
          const active=index===requested;
          photos[index].classList.toggle('current',active);
          photos[index].setAttribute('aria-hidden',String(!active));
          panel.classList.toggle('active',active);
          panel.toggleAttribute('inert',!active);
          panel.setAttribute('aria-hidden',String(!active));
          tabs[index].setAttribute('aria-pressed',String(active));
          if(!active)bars[index].style.removeProperty('transform');
        });
        current=requested;
        counter.textContent=String(current+1).padStart(2,'0');
        if(manual)status.textContent=panels[current].getAttribute('aria-label');
        syncClock(true);
      }
      function select(index,announce=true){
        requested=loop(index,panels.length);
        manual=announce;
        syncClock(true);
        const img=photos[requested];
        if(!img.complete)return;
        if(img.naturalWidth)commit();
        else skipMissing();
      }
      function skipMissing(){
        const usable=panels.findIndex((panel,index)=>{
          const img=photos[index];
          return index!==current && index!==requested && img.complete && img.naturalWidth>0;
        });
        requested=usable<0 ? current : usable;
        if(usable<0)setPaused(true);
        else commit();
      }
      function move(delta){select(requested+delta)}
      tabs.forEach((tab,index)=>tab.addEventListener('click',()=>select(index),opts));
      panels.forEach((panel,index)=>{
        const img=photos[index];
        img.addEventListener('load',()=>{if(requested===index && current!==index)commit()},opts);
        img.addEventListener('error',()=>{if(requested===index)skipMissing()},opts);
      });
      setArrows('hero-nav',move);
      swipe(hero,move);
      $('.hero-nav',hero).hidden=false;
      togglePlay.addEventListener('click',()=>setPaused(!paused),opts);
      hero.addEventListener('keydown',e=>{
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
          e.preventDefault();
          setPaused(true);
          const moveFocus=e.target.closest('.hero-panel, .hero-tabs');
          move(e.key==='ArrowRight'?1:-1);
          if(moveFocus)tabs[requested].focus({preventScroll:true});
        }
      },opts);
      hero.addEventListener('focusin',e=>{
        if(e.target!==togglePlay && e.target.matches(':focus-visible'))setPaused(true);
      },opts);
      document.addEventListener('visibilitychange',()=>syncClock(),opts);
      if(reduced.addEventListener)reduced.addEventListener('change',e=>{if(e.matches)setPaused(true)},opts);
      if('IntersectionObserver' in window){
        const observer=new IntersectionObserver(entries=>{
          inView=entries[0].isIntersecting;
          syncClock();
        });
        observer.observe(hero);
        controller.signal.addEventListener('abort',()=>observer.disconnect(),{once:true});
      }
      controller.signal.addEventListener('abort',()=>cancelAnimationFrame(frame),{once:true});
      $$('.hero-tags, .hero-links',hero).forEach(group=>{
        group.addEventListener('pointerenter',e=>{
          if(e.pointerType==='mouse'){ hovering=true; syncClock(); }
        },opts);
        group.addEventListener('pointerleave',()=>{hovering=false;syncClock()},opts);
      });
      if(typeof details.showModal==='function'){
        const slot=$('.topic-slot',details);
        const closer=$('.close',details);
        $$('.hero-tag',hero).forEach(link=>link.addEventListener('click',event=>{
          if(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
          const item=$('#topic-'+link.dataset.topic);
          if(!item)return;
          event.preventDefault();
          requested=current;
          slot.replaceChildren(item.content.cloneNode(true));
          details.setAttribute('aria-labelledby','topic-title-'+link.dataset.topic);
          if(!details.open)details.showModal();
          details.scrollTop=0;
          syncClock();
        },opts));
        closer.addEventListener('click',()=>details.close(),opts);
        details.addEventListener('click',event=>{if(event.target===details)details.close()},opts);
        details.addEventListener('close',()=>{slot.replaceChildren();syncClock(true)},opts);
      }
      setPaused(paused);
    }
    const reviews=$('#bewertungen');
    if(reviews)setupReviews(reviews,opts);
    const comparison=$('#vergleich');
    if(comparison){
      const picker=$('.compare-picker',comparison);
      const frames=$$('.compare',comparison);
      const updateFrame=(frame,position)=>{
        if(frame.hidden || !frame.clientWidth)return;
        const range=$('input[type="range"]',frame);
        const before=$('.before',frame);
        const after=$('.after',frame);
        const part=Number(range.value);
        const percent=position??part;
        const divider=frame.clientWidth*percent/100;
        const showBefore=divider>=before.offsetLeft+before.offsetWidth+6;
        const showAfter=divider<=after.offsetLeft-6;
        frame.style.setProperty('--pct',percent+'%');
        before.style.opacity=showBefore?'1':'0';
        after.style.opacity=showAfter?'1':'0';
        range.setAttribute('aria-valuetext',before.textContent+' '+part+' Prozent, '+after.textContent+' '+(100-part)+' Prozent');
      };
      const desktop=window.matchMedia('(min-width:961px)');
      for(const frame of frames){
        const range=$('input[type="range"]',frame);
        range.addEventListener('input',()=>updateFrame(frame),opts);
        const nativeTouch='ontouchstart' in window;
        if(!window.PointerEvent && !nativeTouch)continue;
        frame.classList.add('is-interactive');
        const grip=$('.compare-grip',frame);
        let drag=null,paint=0;
        function draw(){
          paint=0;
          // Auch während der Einblendung zählt die aktuelle Position des Bildes.
          const rect=frame.getBoundingClientRect();
          if(!rect.width)return;
          const percent=Math.max(0,Math.min(100,(drag.x-rect.left-drag.offset)*100/rect.width));
          range.value=String(Math.round(percent));
          updateFrame(frame,percent);
        }
        function start(point,mouse=false){
          // Am Trennstrich sofort greifen, auch bei einer zunächst senkrechten Bewegung.
          const onGrip=point.target===grip && !mouse;
          const offset=onGrip ? point.clientX-grip.getBoundingClientRect().left-grip.offsetWidth/2 : 0;
          drag={id:point.identifier??point.pointerId,touch:point.identifier!=null,
            x:point.clientX,startX:point.clientX,startY:point.clientY,
            offset,active:onGrip||mouse,tap:true};
          if(mouse)draw();
        }
        function move(point){
          if(!drag.active){
            const dx=Math.abs(point.clientX-drag.startX),dy=Math.abs(point.clientY-drag.startY);
            if(Math.max(dx,dy)<3)return;
            drag.tap=false;
            if(dx<dy*.65)return;
            drag.active=true;
          }
          drag.x=point.clientX;
          if(!paint)paint=requestAnimationFrame(draw);
        }
        function finish(point){
          if(paint)cancelAnimationFrame(paint);
          paint=0;
          if(point && (drag.active || drag.tap)){
            drag.x=point.clientX;
            draw();
          }
          drag=null;
        }
        // Touch bleibt dem Startziel zugeordnet, auch außerhalb des Bildes.
        frame.addEventListener('touchstart',event=>{
          if(event.touches.length!==1)return;
          if(drag?.touch)finish(null);
          if(!drag)start(event.touches[0]);
        },{...opts,passive:true});
        frame.addEventListener('touchmove',event=>{
          if(!drag?.touch)return;
          const finger=Array.from(event.changedTouches).find(t=>t.identifier===drag.id);
          if(!finger)return;
          move(finger);
          if(drag.active && event.cancelable)event.preventDefault();
        },{...opts,passive:false});
        function endTouch(event){
          if(!drag?.touch)return;
          const finger=Array.from(event.changedTouches).find(t=>t.identifier===drag.id);
          if(finger)finish(event.type==='touchend'?finger:null);
          else if(!event.touches.length)finish(null);
        }
        for(const name of ['touchend','touchcancel'])frame.addEventListener(name,endTouch,{...opts,passive:true});
        frame.addEventListener('pointerdown',event=>{
          if(drag || !event.isPrimary || event.button!==0 || (nativeTouch && event.pointerType==='touch'))return;
          frame.setPointerCapture(event.pointerId);
          const mouse=event.pointerType==='mouse';
          if(mouse){
            event.preventDefault();
            range.focus({preventScroll:true});
          }
          start(event,mouse);
        },opts);
        frame.addEventListener('pointermove',event=>{
          if(drag && !drag.touch && event.pointerId===drag.id)move(event);
        },opts);
        function endPointer(event){
          if(!drag || drag.touch || event.pointerId!==drag.id)return;
          if(event.type==='lostpointercapture' && event.target!==frame)return;
          finish(event.type==='pointerup'?event:null);
        }
        for(const name of ['pointerup','pointercancel','lostpointercapture'])frame.addEventListener(name,endPointer,opts);
        opts.signal.addEventListener('abort',()=>finish(null),{once:true});
      }
      if(picker){
        const choices=$$('button',picker).map(button=>{
          const [titleId,frameId]=button.getAttribute('aria-controls').split(' ');
          return {button,title:$('#'+titleId,comparison),frame:$('#'+frameId,comparison)};
        });
        function prepare(choice){
          const imgs=$$('img',choice.frame);
          for(const img of imgs){
            img.loading='eager';
            img.decoding='sync';
          }
          return imgs;
        }
        function prepareDesktop(){
          if(!desktop.matches)return;
          const rect=comparison.getBoundingClientRect();
          if(rect.top<window.innerHeight+600 && rect.bottom>-600)choices.forEach(prepare);
        }
        if('IntersectionObserver' in window){
          const nearby=new IntersectionObserver(entries=>{
            if(entries.some(entry=>entry.isIntersecting))prepareDesktop();
          },{rootMargin:'600px 0px'});
          nearby.observe(comparison);
          controller.signal.addEventListener('abort',()=>nearby.disconnect(),{once:true});
        }
        if(desktop.addEventListener)desktop.addEventListener('change',prepareDesktop,opts);
        prepareDesktop();
        let revision=0;
        async function selectProject(selected){
          const request=++revision;
          if(desktop.matches && selected.frame.hidden){
            picker.setAttribute('aria-busy','true');
            const images=prepare(selected);
            await Promise.all(images.map(img=>img.decode ? img.decode().catch(()=>{}) : undefined));
            if(opts.signal.aborted || request!==revision)return;
          }
          picker.removeAttribute('aria-busy');
          for(const choice of choices){
            const active=choice===selected;
            choice.button.setAttribute('aria-pressed',String(active));
            choice.title.setAttribute('aria-hidden',String(!active));
            choice.frame.hidden=!active;
          }
          updateFrame(selected.frame);
        }
        choices.forEach((choice,index)=>{
          choice.button.addEventListener('click',()=>selectProject(choice),opts);
          choice.button.addEventListener('keydown',event=>{
            const destinations={ArrowLeft:loop(index-1,choices.length),ArrowRight:loop(index+1,choices.length),Home:0,End:choices.length-1};
            const next=choices[destinations[event.key]];
            if(!next)return;
            event.preventDefault();
            next.button.focus();
            selectProject(next);
          },opts);
        });
        picker.hidden=false;
      }
      const refresh=()=>frames.forEach(frame=>updateFrame(frame));
      window.addEventListener('resize',refresh,opts);
      window.addEventListener('pageshow',refresh,opts);
      document.fonts.ready.then(refresh);
      refresh();
    }
    $$('.questions details').forEach(el => el.addEventListener('toggle',()=>{
      if(el.open) $$('details[open]', el.parentElement).forEach(other=>{if(other!==el)other.open=false});
    }));
    const grid=$('#filtered-items');
    if(grid){
      const filters=$$('[data-filter]');
      const items=$$('[data-album],[data-categories]',grid);
      const scope=offline?fragment.split('?')[0]:location.pathname;
      function apply(category){
        const all=category==='all';
        for(const button of filters){
          button.setAttribute('aria-pressed',String(button.dataset.filter===category));
        }
        let visible=0;
        for(const item of items){
          const tags=item.dataset.album||item.dataset.categories;
          item.hidden=!all && !tags.split(' ').includes(category);
          if(!item.hidden) visible++;
        }
        grid.classList.toggle('single-match',visible===1);
        grid.classList.toggle('two-matches',visible===2);
      }
      function restoreFilter(){
        let saved='all';
        try{if(history.state?.filterScope===scope)saved=history.state.category;}catch{}
        apply(filters.some(button=>button.dataset.filter===saved)?saved:'all');
      }
      for(const button of filters) button.addEventListener('click',()=>{
        const category=button.dataset.filter;
        apply(category);
        try{history.replaceState({...history.state,filterScope:scope,category},'')}catch{}
      });
      window.addEventListener('pageshow',restoreFilter,opts);
      restoreFilter();
    }
    const reveal=$('.reveal-photos');
    if(reveal){
      const extra=$('#more-images');
      reveal.addEventListener('click',()=>{
        const opening=extra.hidden;
        extra.hidden=!opening;
        reveal.setAttribute('aria-expanded',String(opening));
        $('span',reveal).textContent=opening?'Weniger Bilder':'Weitere Bilder';
      });
    }
    const filter = $('.series-filter');
    if(filter){
      const select = $('select', filter);
      const groups = $$('.service-series');
      function filterSeries() {
        groups.forEach((group, i) => {
          group.hidden = select.value !== 'all' && select.value !== String(i);
        });
      }
      filter.hidden = false;
      select.addEventListener('change', filterSeries);
      window.addEventListener('pageshow', filterSeries, opts);
      filterSeries();
    }
    const viewer=$('.viewer');
    if(viewer){
      let set=[], at=0, label='';
      function change(delta){
        at=loop(at+delta,set.length);
        const pic=$('img',viewer);
        const caption=set[at].closest('.service-lead')
          ? $('img',set[at]).alt
          : set[at].closest('.service-series')?.querySelector('h3')?.textContent || label;
        pic.alt=$('img',set[at])?.alt || caption;
        pic.src=offline ? src(set[at].dataset.zoom) : $('img',set[at]).src;
        const heading=$('.viewbar strong',viewer);
        if(heading)heading.textContent=set[at].dataset.caption || caption;
        const credit=$('.viewbar small',viewer);
        if(credit)credit.textContent=set[at].dataset.credit || '© SteinRex GaLaBau';
        $('#viewer-arrows',viewer).hidden=set.length<2;
      }
      $$('[data-zoom]').forEach(tile=>tile.addEventListener('click',()=>{
        const scope=tile.closest('[data-view]')||$('[data-view]')||tile.parentElement;
        set=$$('[data-zoom]',scope).filter(t=>!t.closest('.service-series[hidden]'));
        at=set.findIndex(t=>t.dataset.zoom===tile.dataset.zoom);
        if(at<0){set=[tile];at=0;}
        label=scope.dataset.name||$('h1').textContent;
        change(0);viewer.showModal();
      }));
      setArrows('viewer-arrows',change);
      swipe(viewer,change);
      $('[data-close]',viewer).addEventListener('click',()=>viewer.close());
      viewer.addEventListener('click',e=>{if(e.target===viewer)viewer.close()});
      viewer.addEventListener('keydown',e=>{
        if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();change(e.key==='ArrowRight'?1:-1)}
      });
    }
    const form=$('#request');
    if(form) setupContact(form,params);
    setupScrollReveal(opts.signal);
  }
  function setupContact(form,params) {
    const output=$('output',form), fallback=$('#fallback');
    const project=portfolio.project.find(p=>p.path==='projekte/'+params.get('projekt'));
    let reference=project?.name||'';
    if(reference){$('.ref-note').hidden=false;$('.ref-note span').textContent=reference;}
    const field=form.elements.service;
    if([...field.options].some(o=>o.value===params.get('leistung')))field.value=params.get('leistung');
    const message=form.elements.message;
    const standardHint=message.placeholder;
    const serviceHints={"abbrucharbeiten":"Was soll entfernt werden? Nennen Sie uns den Belag, die ungefähre Fläche und die Breite des Zugangs.","gruenpflege":"Welche Flächen sollen wir pflegen? Für eine Anfrage zur Baumpflege beschreiben Sie bitte den Baum, seinen Standort und Ihr Anliegen.","gruenschnitt":"Wie lang und hoch ist die Hecke? Beschreiben Sie den gewünschten Schnitt und ob das Schnittgut abgeholt werden soll."};
    function updateHint(){
      message.placeholder=serviceHints[field.value] || standardHint;
    }
    field.addEventListener('change',updateHint);
    form.addEventListener('reset',()=>queueMicrotask(updateHint));
    updateHint();
    const dataForSend=()=>({...Object.fromEntries(new FormData(form)),service:field.selectedOptions[0].textContent,reference});
    function prepareMail() {
      const data=dataForSend();
      const subject = 'Projektanfrage – ' + data.service + ' in ' + data.place.trim();
      const text = ['Guten Tag SteinRex,','','Leistung: '+data.service, 'Projektort: '+data.place.trim(),'E-Mail: '+data.email];
      if(data.phone)text.push('Telefon: '+data.phone.trim());
      if(reference)text.push('Referenz: '+reference);
      text.push('',data.message.trim(),'','Freundliche Grüße',data.name.trim());
      return {subject,body:text.join('\r\n')};
    }
    function feedback(text,help=false){
      output.textContent=text;
      if(help)fallback.hidden=false;
      output.focus({preventScroll:true});
      output.scrollIntoView({block:'nearest'});
    }
    form.addEventListener('input',()=>{output.replaceChildren()});
    const send=$('button[type="submit"]',form);
    let direct=false;
    const endpoint=base+'kontakt.php';
    const liveDomains=['https://steinrex-galabau.de','https://www.steinrex-galabau.de'];
    function switchDelivery(enabled) {
      direct=enabled;
      $('#sendText').textContent=enabled?'Anfrage senden':'E-Mail vorbereiten';
      $('#mailHint').textContent=enabled?'Ihre Angaben werden direkt an SteinRex übermittelt.':'Ihr E-Mail-Programm öffnet den Entwurf. Dort können Sie Bilder ergänzen und die Anfrage absenden.';
    }
    if(!offline && liveDomains.includes(location.origin)){
      send.disabled=true;
      (async()=>{
        try{
          const probe=await fetch(endpoint,{cache:'no-store',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(4500)});
          if(probe.ok && (await probe.json()).status==='ready')switchDelivery(true);
        }catch{}
        finally{send.disabled=false;}
      })();
    }
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(send.disabled)return;
      if(!direct){
        const {subject,body}=prepareMail();
        feedback('Kein E-Mail-Programm geöffnet? Kopieren Sie den Text und senden Sie ihn direkt an uns.',true);
        location.href='mailto:info@steinrex-galabau.de?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
        return;
      }
      send.disabled=true;
      output.textContent='Ihre Anfrage wird übermittelt …';
      try{
        const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(dataForSend()),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
        const result=await response.json();
        if(response.ok && result.status==='sent'){
          form.reset();reference='';$('.ref-note').hidden=true;
          feedback('Vielen Dank! Ihre Anfrage wurde für den E-Mail-Versand angenommen.');
        }else if(result.status==='invalid'){
          feedback('Überprüfen Sie bitte die Eingaben und Ihre E-Mail-Adresse.');
        }else{
          switchDelivery(false);
          feedback('Der direkte Versand ist gerade nicht möglich. Nutzen Sie den E-Mail-Entwurf oder melden Sie sich direkt bei uns.',true);
        }
      }catch{
        switchDelivery(false);
        feedback('Wir konnten den Versand nicht bestätigen. Bitte fragen Sie telefonisch nach oder öffnen Sie einen E-Mail-Entwurf.',true);
      }finally{send.disabled=false;}
    });
    $('#copy').addEventListener('click',async () => {
    if(!form.reportValidity()) return;
    const data = prepareMail();
    const message = data.subject+'\n\n'+data.body;
    try {
      await navigator.clipboard.writeText(message);
      output.textContent = 'Text kopiert. Sie können ihn jetzt in eine E-Mail an info@steinrex-galabau.de einfügen.';
    } catch {
      const fallback = document.createElement('textarea');
      fallback.value = message;
      fallback.setAttribute('aria-label','Anfragetext zum Kopieren');
      fallback.readOnly=true;
      output.textContent='Markierten Text kopieren und an info@steinrex-galabau.de senden.';
      output.append(fallback);
      fallback.select();
    }
  });

  }
  if(offline){
    let activeFragment;
    function render(fragment){
      const first=activeFragment===undefined;
      activeFragment=fragment;
      const toServices=fragment==='#leistungen';
      if(!first && toServices && $('#leistungen')){
        $('#leistungen').scrollIntoView({block:'start'});
        return;
      }
      const key=fragment.startsWith('#/')?fragment.slice(2).split('?')[0]:'';
      const route=Object.prototype.hasOwnProperty.call(previewData.pages,key)?key:'';
      const page=previewData.pages[route];
      document.title=page.title;
      if(!first || route || !$('#mount .home'))$('#mount').innerHTML=page.content;
      $$('img[data-code]:not([src]),img[data-thumbnail]').forEach(image=>image.src=src(image.dataset.code));
      setup(fragment);
      if(toServices){
        const section=$('#leistungen');
        section.scrollIntoView({block:'start',behavior:'instant'});
        section.focus({preventScroll:true});
      }else window.scrollTo({top:0,behavior:'instant'});
    }
    document.addEventListener('click',e=>{
      const a=e.target.closest('a');
      if(!a||e.defaultPrevented)return;
      if(a.hash==='#start'||a.hash==='#inhalt'||a.hash==='#fotos'||a.closest('.service-index')){
        e.preventDefault();const node=$(a.hash);node.scrollIntoView({block:'start'});if(a.hash!=='#start')node.focus({preventScroll:true});
      }else if(a.hash.startsWith('#/')||a.hash==='#leistungen'){
        if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
        e.preventDefault();
        const next=a.getAttribute('href');
        if(next===activeFragment && next!=='#leistungen'){
          window.scrollTo({top:0,behavior:'smooth'});
          return;
        }
        if(next!==activeFragment){
          try{history.pushState(null,'',next);}catch{}
        }
        render(next);
      }
    });
    const restore=()=>{if(activeFragment!==location.hash)render(location.hash)};
    window.addEventListener('popstate',restore);
    window.addEventListener('hashchange',restore);
    render(location.hash);
  }else setup();
})();

