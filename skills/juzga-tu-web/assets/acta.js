// Solo mueve lo que ya está escrito en la página: no pone HTML nuevo con datos del juicio.
(() => {
  const $ = (s, d = document) => d.querySelector(s), $$ = (s, d = document) => [...d.querySelectorAll(s)];
  const casos = $$('.caso'), lista = $('#lista'), nota = $('.nota'), ORDEN = ['critica', 'alta', 'media', 'baja'], LETRA = { critica: 'F', alta: 'D', media: 'C', baja: 'B' };
  const pon = (tag, texto, clase) => { const x = document.createElement(tag); x.textContent = texto; if (clase) x.className = clase; return x; };
  const abierto = c => c.dataset.abierto === '1';
  let actual = null, ambito = '', jurado = false; const votos = new Map(), hechas = new Set();
  $$('[data-js]').forEach(x => { x.hidden = false; });

  const acerto = c => votos.get(c) === (c.dataset.v !== 'absuelta');
  const color = c => jurado && !votos.has(c) ? 'nada' : abierto(c) && !hechas.has(c) ? c.dataset.g : 'libre';
  const boton = new Map(casos.map((c, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.append(pon('small', ''), pon('span', $('h3', c).textContent));
    b.onclick = () => { abre(c); if (innerWidth <= 900) c.scrollIntoView({ block: 'start' }); }; lista.append(b); return [c, b];
  }));

  casos.forEach((c, i) => {
    c.dataset.i = i; const partes = $$('section', c), barra = pon('div', '', 'pasos'); barra.setAttribute('role', 'tablist'); c.classList.add('con-pasos');
    partes.forEach((p, k) => {
      const b = pon('button', $('h4', p).textContent); b.type = 'button'; b.id = `p${i}-${k}`; p.id = `s${i}-${k}`;
      b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', p.id); p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id);
      b.onclick = () => paso(c, k);
      b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = [...barra.children].filter(x => !x.hidden), s = n[(n.indexOf(b) + d + n.length) % n.length]; s.click(); s.focus(); } };
      barra.append(b);
    });
    partes[0].before(barra); paso(c, 0);
    $('.copiar', c).onclick = async e => {
      const t = c.dataset.pedido, b = e.currentTarget, antes = b.textContent; let bien = true;
      try { await navigator.clipboard.writeText(t); } catch { const a = pon('textarea', ''); a.value = t; document.body.append(a); a.select(); bien = document.execCommand('copy'); a.remove(); }
      b.textContent = bien ? 'Copiado: pégalo en tu IA' : 'No se pudo copiar'; setTimeout(() => { b.textContent = antes; }, 2500);
    };
    const s = $('.simula', c); if (s) s.onchange = () => { s.checked ? hechas.add(c) : hechas.delete(c); pinta(); };
    $$('.voto button', c).forEach(b => { b.onclick = () => { votos.set(c, b.dataset.v === '1'); c.classList.add('golpe'); pinta(); }; });
  });

  function paso(c, k) { $$('section', c).forEach((p, i) => { p.hidden = i !== k; }); $$('.pasos button', c).forEach((b, i) => { b.setAttribute('aria-selected', i === k); b.tabIndex = i === k ? 0 : -1; }); }
  function abre(c) { actual = c; casos.forEach(x => { x.hidden = x !== c; }); boton.forEach((b, x) => b.setAttribute('aria-current', x === c)); }

  function pinta() {
    const q = $('#busca').value.trim().toLowerCase(), f = $('#filtro').value;
    const ven = casos.filter(c => (!ambito || c.dataset.a === ambito) && (!q || c.textContent.toLowerCase().includes(q)) && (jurado || !f || (f === 'libre' ? !abierto(c) : abierto(c) && c.dataset.g === f)));
    boton.forEach((b, c) => {
      b.hidden = !ven.includes(c); b.className = `${color(c)}${hechas.has(c) ? ' hecha' : ''}`;
      b.firstChild.textContent = jurado && !votos.has(c) ? 'Falta tu voto' : `${c.dataset.grave} · ${c.dataset.sello}`;
    });
    casos.forEach(c => {
      const tapado = jurado && !votos.has(c), v = $('.voto', c); c.classList.remove(...ORDEN, 'libre', 'nada'); c.classList.add(color(c));
      $('.sello', c).hidden = $('.grave', c).hidden = $('.acciones', c).hidden = tapado; v.hidden = !jurado; $$('button', v).forEach(b => { b.hidden = !tapado; });
      $$('.pasos button', c).forEach((b, k) => { b.hidden = tapado && $$('section', c)[k].dataset.p === 'arreglo'; });
      if (tapado && $('section[data-p=arreglo]:not([hidden])', c)) paso(c, 0);
      $('p', v).textContent = tapado ? 'Lee la acusación, la defensa y la prueba. ¿Es culpable?' : acerto(c) ? 'Coincidiste con el veredicto.' : 'El veredicto fue otro. Mira la defensa y la prueba.';
    });
    const quedan = casos.filter(c => abierto(c) && !hechas.has(c)), peor = ORDEN.find(g => quedan.some(c => c.dataset.g === g)), l = peor ? LETRA[peor] : 'A', oculta = jurado && votos.size < casos.length;
    nota.textContent = oculta ? '?' : l; nota.className = `nota ${oculta ? 'X' : l}`; nota.setAttribute('aria-label', oculta ? 'Nota tapada' : `Nota ${l}`);
    $('#aviso').textContent = jurado ? `Llevas ${votos.size} de ${casos.length} votos. Coincidiste en ${casos.filter(c => votos.has(c) && acerto(c)).length}.` : hechas.size ? `Simulación: con ${hechas.size === 1 ? 'ese arreglo' : `esos ${hechas.size} arreglos`} la nota sería ${l}. Para cerrarlas de verdad hay que repetir el ataque.` : `${ven.length} de ${casos.length} casos a la vista.`;
    $$('#mapa>*').forEach(b => { if (b.dataset.a) b.setAttribute('aria-pressed', b.dataset.a === ambito); b.dataset.c ??= b.className; b.className = jurado ? 'nada' : b.dataset.c; $('b', b).hidden = jurado; });
    $('#filtro').disabled = jurado; $('#jurado').textContent = jurado ? 'Salir del jurado' : 'Jugar de jurado'; $('#limpia').hidden = !(ambito || q || f && !jurado);
    if (!ven.includes(actual)) ven.length ? abre(ven[0]) : casos.forEach(c => { c.hidden = true; }); else abre(actual);
    $('#vacio').hidden = ven.length > 0;
  }
  $('#busca').oninput = $('#filtro').onchange = pinta;
  $$('#mapa button').forEach(b => { b.onclick = () => { ambito = ambito === b.dataset.a ? '' : b.dataset.a; pinta(); $('.sala').scrollIntoView({ block: 'nearest' }); }; });
  $('#limpia').onclick = () => { ambito = ''; $('#busca').value = $('#filtro').value = ''; pinta(); };
  $('#jurado').onclick = () => { jurado = !jurado; votos.clear(); hechas.clear(); ambito = ''; $('#busca').value = $('#filtro').value = ''; $$('.simula').forEach(s => { s.checked = false; }); casos.forEach(c => c.classList.remove('golpe')); actual = null; casos.forEach(c => paso(c, 0));
    // Por orden alfabético: el orden normal deja las absueltas al final y delata la respuesta.
    casos.sort((a, b) => jurado ? $('h3', a).textContent.localeCompare($('h3', b).textContent) : a.dataset.i - b.dataset.i); lista.append(...casos.map(c => boton.get(c))); pinta(); };
  pinta();
})();
