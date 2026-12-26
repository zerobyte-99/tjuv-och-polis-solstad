/** Swedish screens and HUD. Reads the simulation and sends it intents. */
import balance from '../content/balance.json' with { type: 'json' }
import { ic } from './icons'
import { sole, tyre, print, symbol, symbolName, drum, fan, duck, dots, statue, mapPiece, elbow, pipeEnd, portrait } from './art'
import { drawMap } from './map'
import { accessories, type View } from '../view/view'
import { paints, paintNames } from '../art/vehicles'
import { missionList, caseById, isOpen, lockReason, unlocks, type CaseId } from '../cases/unlocks'
import { officerNames, officerUnlock, vehicleNames, uniforms, rides, type Sim } from '../sim/sim'
import { badges, secrets, districtNames, placeNames, suspectNames, type District, type PlaceId } from '../world/layout'
import { speak, type Sound } from '../audio/audio'
import type { Officer, Build, Ride } from '../sim/state'
import type { Vehicle } from '../game/rules'

export interface Host { sim: Sim; view: View; sound: Sound; saveNow(): void; reset(): void }
const $ = <E extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as E
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const btn = (a: string, text: string, icon = '', cls = '', attr = '') => `<button type="button" data-a="${a}" class="${cls}" ${attr}>${icon ? ic(icon) : ''}${text}</button>`
const round = (a: string, icon: string, title: string, cls = 'dark') => btn(a, '', icon, 'circle ' + cls, `title="${title}" aria-label="${title}"`)
const meters = (r: number, s: number) => `<div class="stat">${[['Resurser', r], ['Trygghet', s]].map(([k, v]) => `<div>${k}<b>${v}%</b><span class="track"><i style="width:${v}%"></i></span></div>`).join('')}</div>`
const MEDALS: Record<string, [string, string]> = {
  first: ['Första fångsten', 'Fånga din första tjuv'], careful: ['Försiktig förare', 'Kör 600 meter utan att krocka'], explorer: ['Hela Solstad', 'Besök alla fem stadsdelarna'], collector: ['Märkessamlare', 'Hitta tio stjärnmärken'],
  dog: ['Hundvän', 'Klappa hunden fem gånger'], helper: ['Hjälpreda', 'Hjälp till tre gånger'], detective: ['Detektiv', 'Lös fem uppdrag'], secret: ['Hemlighetsjägare', 'Hitta alla fem hemligheter'],
}
const TIPS: Record<string, [string, string]> = {
  station: ['walk', 'Tryck på Fri patrull. Du får välja själv!'], move: ['walk', 'Dra här för att gå eller köra.'], car: ['car', 'Gå nära bilen och tryck på Kör.'],
  call: ['radio', 'När radion blinkar finns det ett larm.'], task: ['pin', 'Följ pilarna till den gula markeringen.'],
}
const UNBLOCKING = new Set(['offer'])

export class UI {
  screen = ''
  private arg = ''
  private hudKey = ''
  private lastMap = 0
  private noteTimer = 0
  private opener: HTMLElement | null = null
  private screenKey = ''
  private lastPuzzle = ''
  private seqTimers: number[] = []
  private showClue = false
  keyboard = new Set<string>()
  stick = [0, 0]
  braking = false

  constructor(private host: Host) {
    document.addEventListener('click', this.onClick)
    document.addEventListener('input', this.onInput)
    document.addEventListener('keydown', this.onDialogKey)
  }
  dispose() {
    document.removeEventListener('click', this.onClick)
    document.removeEventListener('input', this.onInput)
    document.removeEventListener('keydown', this.onDialogKey)
    this.seqTimers.forEach(clearTimeout)
    clearTimeout(this.noteTimer)
  }
  get sim() { return this.host.sim }
  get blocking() { return !!this.screen && !UNBLOCKING.has(this.screen) }
  clearInput() {
    this.keyboard.clear()
    this.stick = [0, 0]
    this.braking = false
    const knob = $('.stick i')
    if (knob) knob.style.transform = ''
  }
  note(text: string) {
    const n = $('#note')
    n.textContent = text
    n.classList.remove('hidden')
    clearTimeout(this.noteTimer)
    this.noteTimer = window.setTimeout(() => n.classList.add('hidden'), 3200)
    speak(text, this.sim.s.settings.speech && !this.sim.s.settings.muted)
  }

  // ---------- HUD ----------
  private signature() {
    const s = this.sim.s
    return JSON.stringify([s.scene, s.officer, s.city, s.hearts, s.settings.muted, s.active, this.sim.actions().map(a => a.id + a.label), s.siren, s.dispatch.live?.phase, s.settings.tipsSeen, s.recover > 0, this.tip(), s.vehicle, s.hp[s.vehicle] <= 0, s.active ? s.cases[s.active]?.stage : -1])
  }
  private tip(): string {
    const s = this.sim.s
    if (s.scene === 'garage') return ''
    const want = s.scene === 'station' ? ['station'] : [s.dispatch.live ? 'call' : '', s.active ? 'task' : '', !s.seated ? 'car' : '', 'move']
    return want.find(t => t && !s.settings.tipsSeen.includes(t)) ?? ''
  }
  private hud() {
    const sim = this.sim, s = sim.s, p = $('#hud')
    const hearts = Array.from({ length: 3 }, (_, i) => `<span class="${i < s.hearts ? '' : 'lost'}">${ic('heart')}</span>`).join('')
    p.innerHTML = `<div class="top">${btn('characters', `${portrait(s.officer)}<div><strong>${officerNames[s.officer]}</strong><span class="hp" aria-label="${s.hearts} av 3 hjärtan">${hearts}</span></div>`, '', 'profile dark', `aria-label="Välj polis. ${officerNames[s.officer]}, ${s.hearts} av 3 hjärtan"`)}<div class="right"><span class="pill points" aria-label="Poäng">${ic('star')}<span id="points">${s.city.points}</span></span>${s.scene !== 'station' ? round('station', 'home', 'Till stationen') : ''}${round('sound', s.settings.muted ? 'mute' : 'volume', s.settings.muted ? 'Sätt på ljud' : 'Stäng av ljud')}${round('menu', 'menu', 'Paus och meny')}</div></div>`
    const tip = this.tip()
    const tipHtml = tip && !s.recover ? `<div class="tip tip-${tip}" role="note">${ic(TIPS[tip][0])}<span>${TIPS[tip][1]}</span>${btn('tip:' + tip, 'OK', '', 'gold')}</div>` : ''
    const pad = sim.actions()
    const actionButton = (a: { id: string; label: string; icon: string; primary?: boolean }) => btn('act:' + a.id, `<span>${a.label}</span>`, a.icon, `${a.primary ? 'gold' : ''} ${a.id === 'siren' && s.siren ? 'blue active' : ''}`, a.id === 'siren' ? `aria-pressed="${s.siren}"` : a.id === 'brake' ? 'data-hold="brake"' : '')
    if (s.scene === 'station') {
      const c = s.active ? caseById(s.active) : null
      const use = pad.find(a => a.id === 'use')
      this.context('station', `<div class="info">${ic('pin')}<span>Solstads polisstation</span></div>
        ${use ? `<div class="stationUse">${btn('act:use', use.label, use.icon, 'blue')}</div>` : ''}
        <div class="nav">${c ? btn('resume', `Fortsätt: ${esc(c.title)}`, 'search', 'resume') : ''}${btn('garage', 'Verkstad', 'wrench')}${btn('patrol', 'Fri patrull', 'car', 'gold')}${btn('cases', 'Uppdrag', 'clipboard')}</div>
        ${tipHtml}`)
    } else if (s.scene === 'city') {
      const live = s.dispatch.live
      this.context('city', `<div class="meters">${meters(s.city.resources, s.city.safety)}</div>
        <button type="button" class="map" data-a="map" aria-label="Öppna stadskartan"><canvas width="240" height="240" id="mini"></canvas><span>${ic('plus')}</span></button>
        <button type="button" class="goal" data-a="map" id="goal" hidden><span class="arrow" id="goalArrow">${ic('arrow')}</span><span id="goalText"></span></button>
        <div class="aim" id="aim" hidden></div><div class="stink" id="stink" hidden></div>
        <div class="mid"><span class="pill" id="speed"></span>${btn('radio', 'Radio', 'radio', live?.phase === 'offer' ? 'blink' : 'dark')}</div>
        ${tipHtml}
        ${s.recover > 0 ? '<div class="again">Vi provar igen!</div>' : ''}`)
      this.syncPad(pad.map(actionButton))
    } else this.garage()
    if (s.scene === 'city') this.dynamic()
  }
  /** Keep the stick (and any thumb on it) alive; only the parts around it are redrawn. */
  private context(scene: string, html: string) {
    const ui = $('#ui')
    if (ui.dataset.scene !== scene) {
      ui.dataset.scene = scene
      ui.innerHTML = `<div id="ctx"></div>${scene === 'city' ? '<div class="pad"></div>' : ''}<div class="stick ${scene === 'station' ? 'small-stick' : ''}" aria-label="${scene === 'station' ? 'Gå omkring på stationen' : 'Styr rörelsen'}"><i></i></div>`
      this.stick = [0, 0]
      this.bindStick()
    }
    $('#ctx').innerHTML = html
  }
  private syncPad(html: string[]) {
    const pad = $('.pad'), t = document.createElement('template')
    t.innerHTML = html.join('')
    const want = [...t.content.children] as HTMLElement[]
    for (const old of [...pad.children] as HTMLElement[]) if (!want.some(w => w.dataset.a === old.dataset.a)) old.remove()
    want.forEach((w, i) => {
      let el = [...pad.children].find(c => (c as HTMLElement).dataset.a === w.dataset.a) as HTMLElement | undefined
      if (!el) el = w
      else if (el.outerHTML !== w.outerHTML) { el.className = w.className; el.innerHTML = w.innerHTML; const p = w.getAttribute('aria-pressed'); if (p !== null) el.setAttribute('aria-pressed', p) }
      if (pad.children[i] !== el) pad.insertBefore(el, pad.children[i] ?? null)
    })
  }
  private bindStick() {
    const j = $('.stick')
    if (!j) return
    const knob = j.firstElementChild as HTMLElement
    let id = -1
    const move = (e: PointerEvent) => {
      const r = j.getBoundingClientRect(), x = e.clientX - r.left - r.width / 2, y = e.clientY - r.top - r.height / 2, h = r.width * 0.3, d = Math.max(h, Math.hypot(x, y))
      this.stick = [x / d, y / d]
      knob.style.transform = `translate(${this.stick[0] * h}px,${this.stick[1] * h}px)`
    }
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.stick = [0, 0]; knob.style.transform = '' }
    j.onpointerdown = e => { id = e.pointerId; j.setPointerCapture(id); move(e); e.preventDefault() }
    j.onpointermove = e => { if (e.pointerId === id) move(e) }
    j.onpointerup = end; j.onpointercancel = end; j.onlostpointercapture = end
  }
  private dynamic() {
    const sim = this.sim, s = sim.s, view = this.host.view
    const text = (id: string, v: string) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v }
    const speedo = document.getElementById('speed')
    if (speedo) speedo.dataset.ride = s.seated ? s.vehicle : 'foot'
    text('speed', s.seated ? `${Math.round(Math.abs(s.speed) * 3.6)} km/h${s.hp[s.vehicle] < sim.stats().maxHp ? ` · ${Math.round(s.hp[s.vehicle] / sim.stats().maxHp * 100)}% helt` : ''}` : 'Till fots')
    const stink = document.getElementById('stink')
    if (stink) {
      const left = sim.stink()
      stink.hidden = !left || s.seated
      if (!stink.hidden) { const v = `${ic('fruit')}<b>${left}</b> Durianlukt`; if (stink.dataset.v !== String(left)) { stink.innerHTML = v; stink.dataset.v = String(left) } }
    }
    const goal = document.getElementById('goal') as HTMLButtonElement | null, aim = document.getElementById('aim')
    if (!goal || !aim) return
    const g = sim.guide()
    goal.hidden = !g
    aim.hidden = !g
    if (!g) return
    const live = s.dispatch.live
    let label = g.label
    if (live) label = live.phase === 'offer' ? `Nytt larm · ${Math.ceil(live.left)} s` : `${g.label} · ${Math.ceil(live.left)} s${sim.getaway() && live.heat >= 1 ? ` · Stopp ${Math.floor(live.heat)}%` : ''}`
    else if (s.active) label = g.label === 'Helikoptern' || g.label === 'Motorcykeln' ? `Gå till ${g.label.toLowerCase()}` : caseById(s.active).objectives[s.cases[s.active]!.stage].instruction
    text('goalText', `${label} · ${Math.ceil(g.dist)} m`)
    // Screen direction of the next waypoint, relative to the camera.
    const dx = g.wx - s.pos.x, dz = g.wz - s.pos.z, o = view.orbit
    const sx = dx * Math.cos(o) - dz * Math.sin(o), up = -dx * Math.sin(o) - dz * Math.cos(o)
    $('#goalArrow').style.transform = `rotate(${Math.atan2(sx, up) - Math.PI / 2}rad)`
    const len = Math.hypot(dx, dz) || 1
    goal.dataset.dx = (dx / len).toFixed(3); goal.dataset.dz = (dz / len).toFixed(3); goal.dataset.dist = g.dist.toFixed(1)
    const q = view.project(g, s.stageKind === 'airCollect' ? 27 : sim.airborne ? 8 : sim.actor('thiefout')?.elite || sim.actor('thief')?.elite ? 9 : 6)
    const W = innerWidth, H = innerHeight
    let px = q.behind ? W - q.x : q.x, py = q.behind ? H : q.y
    const off = px < 40 || px > W - 40 || py < (H < 520 ? 100 : 190) || py > H - 150
    px = Math.max(70, Math.min(W - 70, px)); py = Math.max(H < 520 ? 150 : W < 610 ? 250 : 195, Math.min(H - (H < 520 ? 120 : W < 610 ? 300 : 180), py))
    const r = $('#ui').getBoundingClientRect()
    aim.style.left = `${px - r.left}px`; aim.style.top = `${py - r.top}px`
    aim.className = 'aim' + (live ? '' : ' task')
    text('aim', g.dist < 5 ? (live ? 'Fånga!' : 'Här!') : `${Math.ceil(g.dist)} m`)
    aim.classList.toggle('edge', off)
  }

  update(now: number) {
    const s = this.sim.s
    const key = this.signature()
    if (key !== this.hudKey) { this.hudKey = key; this.hud() }
    if (s.scene === 'city') this.dynamic()
    const live = s.dispatch.live
    if (this.screen === 'offer') {
      if (!live || live.phase !== 'offer') this.close()
      else if (live.age > balance.dispatch.collapseSeconds && this.arg !== 'kept') { this.close(); this.note('Larmet väntar. Tryck på Radio.') }
      else { const t = document.getElementById('ttl'); if (t) t.textContent = String(Math.ceil(live.left)) }
    }
    const puzzle = s.puzzle
    if (puzzle && this.screen !== 'puzzle') this.open('puzzle')
    else if (!puzzle && this.screen === 'puzzle') this.close()
    else if (puzzle && JSON.stringify([puzzle.input, puzzle.fails]) !== this.lastPuzzle) this.render()
    if (now - this.lastMap > 90) {
      this.lastMap = now
      const mini = document.getElementById('mini') as HTMLCanvasElement | null
      if (mini) drawMap(mini, this.sim, true)
      const big = document.getElementById('big') as HTMLCanvasElement | null
      if (big) drawMap(big, this.sim, false)
    }
  }

  // ---------- screens ----------
  open(screen: string, arg = '') {
    if (!this.screen) this.opener = document.activeElement as HTMLElement
    this.screen = screen
    this.arg = arg
    this.screenKey = ''
    this.showClue = false
    this.clearInput()
    if (screen === 'offer') this.opener = null
    this.render()
    const d = $('#veil [role=dialog]')
    ;(d?.querySelector<HTMLElement>('[data-focus]') ?? d?.querySelector<HTMLElement>('button'))?.focus({ preventScroll: true })
  }
  close() {
    const was = this.screen
    this.screen = ''
    $('#veil').innerHTML = ''
    this.seqTimers.forEach(clearTimeout)
    this.clearInput()
    if (was === 'puzzle') this.sim.closePuzzle()
    if (this.opener?.isConnected) this.opener.focus({ preventScroll: true })
    this.hudKey = ''
  }
  private modal(title: string, body: string, cls = '', closable = true) {
    const veil = $('#veil'), scroll = veil.querySelector('.box')?.scrollTop ?? 0
    const same = this.screenKey === this.screen
    veil.innerHTML = `<div class="cover ${this.screen === 'offer' ? 'soft' : ''}"><section role="dialog" aria-modal="true" aria-labelledby="dlg" class="box ${cls}"><div class="row"><h2 id="dlg">${title}</h2>${closable ? round('close', 'close', 'Stäng', '') : ''}</div>${body}</section></div>`
    if (same) veil.querySelector('.box')!.scrollTop = scroll
    this.screenKey = this.screen
  }
  private render() {
    const sim = this.sim, s = sim.s, back = `<div class="flex">${btn('close', 'Tillbaka', 'arrow', 'blue', 'data-focus')}</div>`
    const bigmap = '<div class="bigmap"><canvas id="big" width="640" height="640" aria-label="Karta över Solstad. Blå pil är du."></canvas></div>'
    const live = s.dispatch.live
    switch (this.screen) {
      case 'offer': {
        if (!live) return
        const c = sim.call(live.call)
        this.modal(`Larm vid ${placeNames[c.place as PlaceId].toLowerCase()}!`, `${bigmap}<div class="transmit">${ic('radio')}<div><b>POLISRADIO · ${suspectNames[c.suspect].toUpperCase()}</b>${c.message}</div></div>${sim.actor('thief')?.elite ? '<p class="warn"><strong>STORTJUV!</strong> Stor, snabb och hal. Dubbla poäng.</p>' : ''}<p class="stolen">Stulet: <strong>${c.loot}</strong> · Flyr ${'ride' in c ? `med ${rides[c.ride as Ride].name}` : 'till fots'}</p><div class="legend"><b>▲ Du</b><strong>● Tjuven</strong></div><div class="flex">${btn('decline', 'Avstå')}${btn('accept', 'Jaga! +120', 'star', 'gold', 'data-focus')}</div><div class="counter">Jaga: +120 poäng, +5 resurser, +7 trygghet.<br>Avstå eller vänta ut larmet: −8 resurser, −5 trygghet · <span id="ttl">${Math.ceil(live.left)}</span> s</div>`, 'dispatch')
        $('.dispatch .row').insertAdjacentHTML('afterbegin', `<span class="beacon ${s.settings.reducedMotion ? 'steady' : ''}">${ic('siren')}</span>`)
        return
      }
      case 'radio':
        return this.modal('Polisradion', `<div class="transmit">${ic('radio')}<div><b>RADIOCENTRALEN</b>${live ? `${suspectNames[sim.call(live.call).suspect]} flyr! Följ den röda markeringen.` : s.active ? 'Du är på ett uppdrag. Ropa på hjälp om du behöver.' : 'Lugnt i Solstad. Du kan patrullera fritt.'}</div></div>${bigmap}<div class="flex">${live ? btn('abandon', 'Avbryt jakt') + btn('tool:radio', 'Be om hjälp', 'radio', 'blue') : s.active ? btn('tool:radio', 'Be om hjälp', 'radio', 'blue') : btn('demo', 'Prova ett larm', 'siren', 'gold')}</div>${!live && !s.active ? '<p class="small">Ett riktigt larm: du får +120 poäng om du fångar tjuven. Avstår du kostar det resurser och trygghet.</p>' : live ? '<p class="small">Avbryter du kostar det 8 resurser och 5 trygghet.</p>' : ''}`, 'dispatch')
      case 'map': {
        const g = sim.guide()
        return this.modal('Solstad', `${bigmap}<div class="legend"><b>▲ Du</b>${live ? '<strong>● Tjuven</strong>' : '<span>● Mål</span>'}<span class="route">┅ Vägen dit</span></div><p class="small" role="status">${g ? `${esc(g.label)}: ${Math.ceil(g.dist)} meter bort.` : 'Inget mål just nu. Kör vart du vill!'}</p>${meters(s.city.resources, s.city.safety)}${back}`, 'mapbox')
      }
      case 'menu':
        return this.modal('Paus', `<div class="menu">${btn('patrol', 'Fri patrull', 'map', '', 'data-focus')}${btn('garage', 'Verkstad', 'wrench')}${btn('cases', 'Uppdrag', 'clipboard')}${btn('characters', 'Välj polis', 'person')}${btn('station', 'Station', 'home')}${btn('medals', 'Medaljer', 'star')}${btn('help', 'Hjälp', 'search')}${btn('settings', 'Inställningar', 'wrench')}${s.scene === 'city' ? btn('recentre', 'Räta upp kameran', 'rotate') + btn('unstick', 'Hjälp mig loss', 'walk') : ''}</div>${meters(s.city.resources, s.city.safety)}${back}`)
      case 'help':
        return this.modal('Hjälp', `<ul class="help">
          <li>${ic('walk')}<span><b>Dra här för att gå.</b> Spaken nere till vänster styr. På dator: WASD eller piltangenterna.</span></li>
          <li>${ic('car')}<span><b>Tryck på bilen.</b> Gå nära och tryck Kör eller Flyg. Tangent E.</span></li>
          <li>${ic('brake')}<span><b>Broms.</b> Håll inne för att stanna och sedan backa. Skift på dator.</span></li>
          <li>${ic('cuffs')}<span><b>Fånga.</b> Stanna bilen, gå nära tjuven och tryck Fånga. Tangent F.</span></li>
          <li>${ic('spike')}<span><b>Biljakt.</b> Slå på sirenen och häng efter. Tryck Spikmatta eller Vägspärr för att stoppa. Mot motorcykel och moped går det också att spraya nära.</span></li>
          <li>${ic('fart')}<span><b>Durianprutt och spray.</b> Gör tjuven långsam, till fots och i biljakt. Tangenterna Q (prutt) och X (spray).</span></li>
          <li>${ic('star')}<span><b>Stortjuvar.</b> Ibland kommer en stor och snabb tjuv. Den slingrar sig loss en gång, så fånga två gånger. Dubbla poäng!</span></li>
          <li>${ic('radio')}<span><b>Radio.</b> Tangent R. Karta: M. Siren: mellanslag. Tuta: H. Paus: Esc.</span></li>
          <li>${ic('rotate')}<span><b>Titta runt.</b> Dra i bilden. Rulla för att zooma.</span></li>
          <li>${ic('pin')}<span><b>Du får välja själv!</b> Du måste inte ta något uppdrag.</span></li></ul>
          <div class="demo" aria-hidden="true"><i></i></div><div class="flex">${btn('tips', 'Visa tipsen igen')}${btn('close', 'Tillbaka', 'arrow', 'blue', 'data-focus')}</div>`)
      case 'settings': {
        const t = s.settings, range = (k: 'music'|'effects', label: string) => `<label class="range">${label}<input type="range" min="0" max="1" step="0.1" value="${t[k]}" data-set="${k}" aria-label="${label}"></label>`
        const toggle = (k: 'muted'|'reducedMotion'|'speech', label: string) => btn('flag:' + k, label, t[k] ? 'check' : '', t[k] ? 'chosen' : '', `aria-pressed="${t[k]}"`)
        return this.modal('Inställningar', `${range('music', 'Musik')}${range('effects', 'Ljudeffekter')}<div class="chipset">${toggle('muted', 'Allt ljud av')}${toggle('reducedMotion', 'Lugnare rörelser')}${toggle('speech', 'Läs upp på svenska')}</div><p class="small">Uppläsning fungerar bara om enheten har en svensk röst. All text syns alltid.</p><div class="flex">${btn('confirmReset', 'Börja om från början')}${btn('close', 'Klar', 'check', 'blue', 'data-focus')}</div>`)
      }
      case 'confirmReset':
        return this.modal('Börja om?', `<p>Poäng, medaljer, uppdrag och fordon nollställs. Det går inte att ångra.</p><div class="flex">${btn('close', 'Nej, behåll', 'arrow', 'blue', 'data-focus')}${btn('reset', 'Ja, börja om')}</div>`)
      case 'characters':
        return this.modal('Välj polis', `<div class="officers">${(Object.keys(officerNames) as Officer[]).map(o => sim.officerOpen(o) ? btn('officer:' + o, portrait(o) + `<span>${officerNames[o]}</span>`, '', `option ${s.officer === o ? 'chosen' : ''}`, `aria-pressed="${s.officer === o}"`) : `<div class="option locked">${ic('lock')}<span>${officerNames[o]}</span><small>Lös ${officerUnlock[o]} uppdrag</small></div>`).join('')}</div><h3>Uniform</h3><div class="split">${uniforms.map((u, i) => sim.doneCount() >= u.cases ? btn('uniform:' + i, u.name, '', s.uniform === i ? 'chosen' : '', `aria-pressed="${s.uniform === i}"`) : btn('note:Lös ' + u.cases + ' uppdrag för att få uniformen ' + u.name + '.', u.name, 'lock', 'locked', 'aria-disabled="true"')).join('')}</div><p class="small">Alla poliser är lika snabba och starka.</p>${back}`)
      case 'tools':
        return this.modal('Utrustning', `<div class="menu">${btn('tool:cuffs', 'Handbojor', 'cuffs', '', 'data-focus')}${btn('tool:radio', 'Komradio', 'radio')}${btn('tool:spike', 'Spikmatta', 'spike')}${btn('tool:spray', 'Pepparspray', 'spray')}${btn('tool:prank', 'Durianprutt', 'fart')}</div><p class="small">Handbojor: nära tjuven. Spikmatta: i en grön zon, eller be en kollega medan du kör. Pepparspray: en ofarlig puff i spelet, stoppar också den som kör motorcykel eller moped. Pepparspray och durianprutt gör en flyende tjuv långsam.</p>${back}`)
      case 'cases': return this.cases()
      case 'brief': {
        const m = caseById(this.arg), cs = s.cases[m.id]
        const stage = cs && cs.stage < m.objectives.length ? cs.stage : 0
        return this.modal(m.title, `<p>${m.brief}</p>${m.suspect ? `<p class="small">Misstänkt: ${suspectNames[m.suspect]}</p>` : ''}<p class="small">${m.objectives.length} steg · ${m.points} poäng · Belöning: ${m.unlock}</p>
          ${live ? '<p class="warn">Du jagar en tjuv just nu. Gör klart jakten, eller avbryt den (−8 resurser, −5 trygghet).</p>' : ''}
          <div class="flex">${btn('cases', 'Tillbaka', 'arrow')}${live ? btn('close', 'Gör klart jakten', '', 'blue') + btn('startAbandon:' + m.id, 'Avbryt jakten och börja', '', 'gold') : btn('start:' + m.id, cs?.done && stage === 0 ? 'Spela igen' : stage ? 'Fortsätt' : 'Ta uppdraget', 'search', 'gold', 'data-focus')}</div>`)
      }
      case 'ending': {
        const [id, mode] = this.arg.split(':'), m = caseById(id), cs = s.cases[m.id]!
        return this.modal('Uppdraget klart!', `<div class="party" aria-hidden="true">${[0, 1, 2, 3, 4].map(() => ic('star')).join('')}</div><div class="scene" aria-hidden="true">${portrait(s.officer)}<span class="gift">${ic('check')}</span>${m.suspect ? `<span class="thief">${ic('person')}</span>` : `<span class="thief happy">${ic('heart')}</span>`}</div><p class="closing">“${m.closingLine}”</p>
          ${mode === 'first' ? `<p><strong>+${m.points} poäng</strong><br>Ny belöning: <strong>${m.unlock}</strong><br><span class="small">${unlocks[m.id].where}</span></p>` : '<p>Bra spelat igen!</p>'}
          <p class="small">Tid: ${Math.round(cs.time)} s${cs.bestTime !== null ? ` · Bästa tid: ${Math.round(cs.bestTime)} s` : ''}${cs.bestScore ? ` · Bästa poäng utan hjälp: ${cs.bestScore}` : ''} · Titel: ${sim.rank()}</p>
          <div class="flex">${btn('station', 'Till stationen', 'home')}${btn('close', 'Fri patrull', 'car', 'gold', 'data-focus')}</div>`)
      }
      case 'caught': {
        const [callId, boss] = this.arg.split(':'), c = sim.call(callId)
        return this.modal('Fångad!', `<div class="party" aria-hidden="true">${[0, 1, 2].map(() => ic('star')).join('')}</div><p class="closing">${suspectNames[c.suspect]}: ”Hoppsan! Här får ni tillbaka ${c.loot}.”</p><p>Tack för hjälpen!</p><p><strong>${boss ? 'Du fångade en stortjuv! +240 poäng' : '+120 poäng'} · +5 resurser · +7 trygghet</strong></p>${meters(s.city.resources, s.city.safety)}<div class="flex">${btn('close', 'Fortsätt patrullera', 'car', 'gold', 'data-focus')}</div>`)
      }
      case 'medals': {
        const area = (a: District) => { const n = badges.filter(b => b.area === a && s.collected.includes(b.id)).length; return `<li><span>${districtNames[a]}</span><b>${n}/5 ${ic('star')}</b></li>` }
        const best = missionList.filter(m => s.cases[m.id]?.done).map(m => `<li><span>${m.title}</span><b>${Math.round(s.cases[m.id]!.bestTime ?? 0)} s${s.cases[m.id]!.bestScore ? ` · ${s.cases[m.id]!.bestScore} p` : ''}</b></li>`).join('')
        return this.modal('Medaljer', `<p><strong>${sim.rank()}</strong> · ${sim.doneCount()} av 20 uppdrag</p><ul class="medals">${Object.entries(MEDALS).map(([k, [n, d]]) => `<li class="${s.medals.includes(k) ? 'got' : ''}">${ic(s.medals.includes(k) ? 'star' : 'lock')}<span><b>${n}</b><br>${d}</span></li>`).join('')}</ul><h3>Stjärnmärken</h3><ul class="list">${(Object.keys(districtNames) as District[]).map(area).join('')}</ul><h3>Hemligheter ${s.secrets.length}/5</h3><p class="small">${secrets.filter(x => s.secrets.includes(x.id)).map(x => x.name).join(' · ') || 'Leta i varje stadsdel.'}</p>${best ? `<h3>Dina rekord</h3><ul class="list">${best}</ul>` : ''}${back}`)
      }
      case 'lab': {
        const solved = missionList.filter(m => s.cases[m.id]?.done)
        return this.modal('Ledtrådslabbet', `<p>Träna på gamla ledtrådar. Tryck på rätt bild.</p>${this.labPuzzle()}<p class="small">Bevis från ${solved.length} lösta fall finns här.</p><div class="cards">${solved.slice(0, 12).map(m => `<span>${ic('search')}${m.title}</span>`).join('')}</div>${back}`)
      }
      case 'bay':
        return this.modal('Fordonshallen', `<p>Välj fordon att visa i verkstaden.</p><div class="menu">${(['car', 'bike', 'heli'] as Vehicle[]).map(v => btn('show:' + v, vehicleNames[v], v)).join('')}</div>${back}`)
      case 'dogcorner':
        return this.modal('Hundhörnan', `<p>Hunden har fått en kompis!</p><div class="flex">${btn('bark', 'Kasta bollen', 'heart', 'gold', 'data-focus')}${btn('close', 'Tillbaka', 'arrow')}</div>`)
      case 'puzzle': return this.puzzle()
    }
  }
  private cases() {
    const sim = this.sim, s = sim.s
    const card = (m: (typeof missionList)[number], i: number) => {
      const cs = s.cases[m.id], open = isOpen(m.id, sim.isDone), active = s.active === m.id
      const going = !!cs && cs.stage > 0 && cs.stage < m.objectives.length
      const status = active ? 'Pågår nu' : going ? `Pausad · steg ${cs!.stage + 1} av ${m.objectives.length}` : cs?.done ? 'Klar' : open ? 'Ny' : lockReason(m.id)
      return `<li>${btn(open ? 'brief:' + m.id : 'locked:' + m.id, `<span class="num">${i + 1}</span><span class="what"><b>${m.title}</b><small>${status}</small></span>`, !open ? 'lock' : cs?.done ? 'check' : 'search', `case ${open ? '' : 'locked'} ${cs?.done ? 'done' : ''} ${active ? 'chosen' : ''}`, open ? '' : 'aria-disabled="true"')}</li>`
    }
    this.modal('Uppdragstavlan', `<p class="small">Fri patrull går alltid bra. Uppdrag väljer du själv.</p><ol class="cases">${missionList.map(card).join('')}</ol><div class="flex">${s.active ? btn('pause', 'Pausa uppdraget', 'pause') : ''}${btn('patrol', 'Fri patrull', 'car', 'gold', 'data-focus')}</div>`, 'wide')
  }
  private labTarget = 0
  private labPuzzle() {
    const art = [sole, tyre, print][Math.floor(this.labTarget / 3) % 3], want = this.labTarget % 3
    return `<div class="pattern">${art(want)}</div><div class="flex">${[2, 0, 1].map(i => btn('lab:' + i, art(i), '', 'option', `aria-label="Bild ${i + 1}"`)).join('')}</div>`
  }

  // ---------- puzzles ----------
  private puzzle() {
    const sim = this.sim, s = sim.s, p = s.puzzle
    if (!p || !s.active) return
    this.lastPuzzle = JSON.stringify([p.input, p.fails])
    const m = caseById(s.active), o = m.objectives[s.cases[s.active]!.stage]
    const hint = p.fails >= 2, guided = p.fails >= 3
    const next = p.type === 'circuit' ? p.input.findIndex((v, i) => v !== p.answer[i]) : p.answer[p.input.length]
    const mark = (i: number) => (guided && i === next ? 'guided' : hint && i === next ? 'hinted' : '')
    const options = (draw: (i: number) => string, name: (i: number) => string, list = p.options) => `<div class="flex options">${list.map(i => btn('answer:' + i, draw(i), '', `option ${mark(i)}`, `aria-label="${name(i)}" data-option="${i}"`)).join('')}</div>`
    let title = 'Kluring', body = ''
    if (p.type === 'print' || p.type === 'tread' || p.type === 'fingerprint') {
      const art = p.type === 'print' ? sole : p.type === 'tread' ? tyre : print
      title = p.type === 'print' ? 'Vilken sko passar?' : p.type === 'tread' ? 'Vilket däck passar?' : 'Vilket avtryck passar?'
      body = `<p>Spåret ser ut så här:</p><div class="pattern" data-want="${p.answer[0]}">${art(p.answer[0])}</div>${options(art, i => `Val ${p.options.indexOf(i) + 1}`)}`
    } else if (p.type === 'match' && m.id === 'M04') {
      title = 'Para ihop paketen'
      body = `<p>Tryck på samma bild som paketet med pilen.</p><div class="pattern row3">${p.answer.map((a, i) => `<span class="${i === p.input.length ? 'now' : i < p.input.length ? 'ok' : ''}">${symbol(a)}</span>`).join('')}</div>${options(symbol, i => symbolName[i])}`
    } else if (p.type === 'match' && m.id === 'M19') {
      title = 'Sätt ihop kartan'
      body = `<p>Vilken bit passar ihop med din?</p><div class="pattern">${mapPiece(p.answer[0], true)}</div>${options(i => mapPiece(i, false), i => `Kartbit ${p.options.indexOf(i) + 1}`)}`
    } else if (p.type === 'match') {
      title = 'Rätt skugga'
      body = `<p>Vilken staty passar skuggan?</p><div class="pattern">${statue(p.answer[0], true)}</div>${options(i => statue(i, false), i => `Staty ${p.options.indexOf(i) + 1}`)}`
    } else if (p.type === 'count') {
      title = 'Räkna ankorna'
      body = `<div class="ducks">${Array.from({ length: p.answer[0] }, duck).join('')}</div>${options(i => `<b>${i}</b>${dots(i)}`, i => `${i} stycken`)}`
    } else if (p.type === 'sequence') {
      const art = m.id === 'M06' ? fan : m.id === 'M10' ? drum : symbol
      title = m.id === 'M06' ? 'Fläktarnas symboler' : m.id === 'M10' ? 'Tre trumslag' : 'Kalles signal'
      body = `<p>Titta och upprepa i samma ordning.</p><div class="pattern row3 clue ${p.showing || this.showClue ? 'play' : 'hide'}">${p.answer.map((a, i) => `<span style="animation-delay:${i * 0.6}s">${art(a)}</span>`).join('')}</div><div class="taps" role="status">${p.input.map(a => art(a)).join('') || 'Din tur!'}</div>${options(art, i => `Knapp ${i + 1}`)}<div class="flex">${btn('clue', 'Visa igen', 'rotate')}</div>`
    } else if (p.type === 'code') {
      title = 'Bildlåset'
      body = `<p>${m.id === 'M08' ? 'Bokmärket visar tre bilder.' : 'Ledtråden visar tre bilder.'} Tryck in dem i samma ordning.</p><div class="pattern row3 ${p.input.length && !this.showClue && !hint ? 'hide' : ''}">${p.answer.map(symbol).join('')}</div><div class="taps" role="status">${p.input.map(symbol).join('') || 'Tre bilder'}</div>${options(symbol, i => symbolName[i])}<div class="flex">${btn('clue', 'Visa ledtråden', 'search')}</div>`
    } else {
      title = 'Led strömmen'
      const tile = (i: number) => btn('answer:' + i, elbow(p.input[i]), '', `option tile ${mark(i)} ${p.input[i] === p.answer[i] ? 'right' : ''}`, `aria-label="Vrid rör ${i + 1}" data-option="${i}" data-rot="${p.input[i]}"`)
      body = `<p>Vrid rören så att strömmen når lampan.</p><div class="circuit"><span>${pipeEnd(false, false)}</span>${tile(0)}<span>${pipeEnd(true, false)}</span><span></span>${tile(1)}${tile(2)}</div>${hint ? '<p class="small">Gröna ramar är rätt. Vrid den lysande.</p>' : ''}<div class="flex">${btn('hint', 'Hjälp mig', 'search')}</div>`
    }
    this.modal(title, `<p class="task">${o.instruction}</p>${body}${guided ? '<p class="warn">Tryck på rutan som lyser.</p>' : ''}`, 'puzzle')
    if (p.type === 'sequence' && p.showing) {
      this.seqTimers.forEach(clearTimeout)
      this.seqTimers = p.answer.map((a, i) => window.setTimeout(() => this.host.sound.sfx(['tick', 'bell', 'bump'][a]), i * 600))
      this.seqTimers.push(window.setTimeout(() => { p.showing = false; $('.clue')?.classList.replace('play', 'hide') }, 3200))
    }
  }

  // ---------- garage ----------
  private garage() {
    const sim = this.sim, s = sim.s, v = s.vehicle, b = s.builds[v], stats = sim.stats(), flags = accessories(sim)
    const scroll = $('.scroll')?.scrollTop ?? 0
    const opt = <K extends keyof Build>(key: K, labels: (string | null)[], values?: unknown[]) => `<div class="split">${labels.map((n, i) => { const val = values ? values[i] : i; return n === null ? '' : btn(`set:${key}:${i}`, n, '', b[key] === val ? 'chosen' : '', `aria-pressed="${b[key] === val}"`) }).join('')}</div>`
    const toggle = (key: keyof Build, label: string, icon: string) => btn('toggle:' + key, label, icon, b[key] ? 'chosen' : '', `aria-pressed="${!!b[key]}"`)
    const special = { car: ['Spoiler', 'Räddningsräcke'], bike: ['Sidoväskor', 'Terrängdäck'], heli: ['Flottörer', 'Vinsch'] }[v]
    const paintCount = flags.has('limePaint') ? 7 : 6
    const compare = (key: 'armor'|'turbo', i: number) => { const armor = key === 'armor' ? i as 0|1|2 : b.armor, turbo = key === 'turbo' ? !!i : b.turbo; const a = balance.armor[armor], base = balance.vehicles[v]; return `${Math.round(base.speedMps * a.speed * (turbo ? 1.1 : 1) * 3.6)} km/h · ${(base.accelMps2 * a.acceleration * (turbo ? 1.15 : 1)).toFixed(1)} m/s² · ${a.hp} tålighet` }
    const bar = (label: string, value: number, max: number, shown: string) => `<div>${label}<b>${shown}</b><span class="track"><i style="width:${Math.round(value / max * 100)}%"></i></span></div>`
    $('#ui').dataset.scene = 'garage'
    $('#ui').innerHTML = `<div class="garageTitle"><b>${vehicleNames[v]}</b><span>Dra för att snurra fordonet</span></div>
      <div class="types">${(['car', 'bike', 'heli'] as Vehicle[]).map(t => btn('show:' + t, t === 'car' ? 'Polisbil' : t === 'bike' ? 'Motorcykel' : 'Helikopter', t, t === v ? 'gold' : 'dark', `aria-pressed="${t === v}"`)).join('')}</div>
      <section class="shop" aria-label="Verkstaden"><h2>Verkstaden</h2>
      <div class="stat three">${bar('Toppfart', stats.topSpeed, 22, `${Math.round(stats.topSpeed * 3.6)} km/h`)}${bar('Acceleration', stats.acceleration, 12, `${stats.acceleration.toFixed(1)} m/s²`)}${bar('Tålighet', stats.maxHp, 250, `${s.hp[v]}/${stats.maxHp}`)}</div>
      <div class="scroll">
      <h3>Lack</h3><div class="swatches">${paints.slice(0, paintCount).map((c, i) => btn('set:paint:' + i, '', '', b.paint === i ? 'chosen' : '', `style="background:${c}" aria-label="${paintNames[i]}" aria-pressed="${b.paint === i}"`)).join('')}</div>
      <h3>Pansar <small>ändrar fart och tålighet</small></h3>${opt('armor', ['Utan', 'Lätt', 'Tungt'])}<p class="compare">${[0, 1, 2].map(i => `<span>${['Utan', 'Lätt', 'Tungt'][i]}: ${compare('armor', i)}</span>`).join('')}</p>
      <h3>Motor <small>ändrar fart</small></h3>${opt('turbo', ['Standard', 'Turbo'], [false, true])}<p class="compare">${[0, 1].map(i => `<span>${['Standard', 'Turbo'][i]}: ${compare('turbo', i)}</span>`).join('')}</p>
      <h3>Stilpaket <small>bara utseende</small></h3>${opt('style', ['Patrull', 'Sport', 'Äventyr'])}
      <h3>Ljusramp</h3>${opt('lightbar', ['Klassisk', 'Sex lampor', flags.has('starBar') ? 'Stjärnor' : null])}
      <h3>${v === 'heli' ? 'Rotorspetsar' : 'Fälgar'}</h3>${opt('trim', ['Silver', 'Guld', 'Mörk'])}
      <h3>Dekaler</h3>${opt('decal', ['Inga', 'Stjärnor', 'Rutor'])}
      <h3>Tuta</h3>${opt('horn', ['Polis', flags.has('duckHorn') ? 'Anka' : null, flags.has('bellHorn') ? 'Cykelklocka' : null, flags.has('drumHorn') ? 'Trumma' : null])}<div class="split">${btn('honk', 'Provtuta', 'horn')}</div>
      <h3>Tillbehör</h3><div class="chipset">${toggle('lamps', 'Extraljus', 'siren')}${toggle('flag', 'Flagga', 'flag')}${toggle('duck', 'Polisanka', 'duck')}${toggle('radar', 'Radar', 'radio')}${toggle('extraA', special[0], v)}${toggle('extraB', special[1], v)}</div>
      <div class="split extra">${btn('undo', 'Ångra', 'rotate', '', this.undoStack.length ? '' : 'disabled')}${btn('resetBuild', 'Återställ', 'close')}${s.hp[v] < stats.maxHp ? btn('repair', 'Laga', 'wrench', 'blue') : ''}</div>
      <div class="sub">Delarna sparas för varje fordon.</div></div>
      ${btn('deploy', v === 'heli' ? 'Flyg ut' : 'Kör ut', 'arrow', 'gold')}</section>`
    $('.scroll').scrollTop = scroll
  }
  private undoStack: { v: Vehicle; build: Build }[] = []
  private change(mutate: () => void) {
    const s = this.sim.s
    this.undoStack.push({ v: s.vehicle, build: { ...s.builds[s.vehicle] } })
    if (this.undoStack.length > 20) this.undoStack.shift()
    mutate()
    this.hudKey = ''
    this.garageDirty = true
  }
  private garageDirty = false

  // ---------- intents ----------
  private onClick = (e: Event) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-a]')
    if (!el || (el as HTMLButtonElement).disabled) return
    this.act(el.dataset.a!)
  }
  private onInput = (e: Event) => {
    const el = e.target as HTMLInputElement
    const k = el.dataset?.set as 'music'|'effects'|undefined
    if (!k) return
    this.sim.s.settings[k] = Number(el.value)
    this.host.sound.mix(this.sim.s.settings)
    this.sim.save()
  }
  /** Keep keyboard focus inside the topmost dialog. */
  private onDialogKey = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || !this.screen) return
    const items = [...document.querySelectorAll<HTMLElement>('#veil button, #veil input')].filter(x => x.offsetParent !== null)
    if (!items.length) return
    const i = items.indexOf(document.activeElement as HTMLElement)
    e.preventDefault()
    items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length].focus()
  }
  act(a: string) {
    const sim = this.sim, s = sim.s, [cmd, x, y] = a.split(':')
    this.host.sound.unlock(s.settings)
    if (cmd !== 'act') this.host.sound.sfx('click')
    const redraw = () => { this.hudKey = ''; if (this.screen) this.render() }
    switch (cmd) {
      case 'close': return this.close()
      case 'act': if (x !== 'brake') { sim.act(x); this.hudKey = '' } return
      case 'patrol': this.close(); if (s.active) sim.pauseCase(); sim.patrol(); this.entered(); return
      case 'resume': this.close(); if (s.active) { sim.patrol() } this.entered(); return
      case 'station': this.close(); sim.toStation(); return this.entered()
      case 'garage': this.close(); sim.toGarage(); this.undoStack = []; return this.entered()
      case 'deploy': sim.deploy(s.vehicle); return this.entered()
      case 'cases': return this.open('cases')
      case 'brief': return this.open('brief', x)
      case 'locked': return this.note(lockReason(x as CaseId))
      case 'start': case 'startAbandon': this.close(); sim.startCase(x as CaseId, cmd === 'startAbandon'); this.entered(); this.note(caseById(x).objectives[sim.s.cases[x as CaseId]!.stage].instruction); return
      case 'pause': sim.pauseCase(); return redraw()
      case 'radio': if (s.dispatch.live?.phase === 'offer') return this.open('offer', 'kept'); return this.open('radio')
      case 'map': if (s.dispatch.live?.phase === 'offer') return this.open('offer', 'kept'); return this.open('map')
      case 'demo': this.close(); sim.trigger(); return
      case 'accept': this.close(); sim.accept(); return
      case 'decline': this.close(); sim.resolve('escaped', 'declined'); return
      case 'abandon': this.close(); sim.resolve('escaped', 'abandoned'); return
      case 'tool': this.close(); sim.useTool(x as 'cuffs'); return
      case 'answer': sim.answer(Number(x)); if (s.puzzle) this.render(); else this.close(); return
      case 'clue': this.showClue = true; if (s.puzzle?.type === 'sequence') { s.puzzle.showing = true; s.puzzle.input = [] } return this.render()
      case 'hint': sim.hint(); return this.render()
      case 'menu': return this.open('menu')
      case 'help': case 'settings': case 'medals': case 'confirmReset': case 'characters': return this.open(cmd)
      case 'officer': s.officer = x as Officer; sim.save(); return this.close()
      case 'uniform': s.uniform = Number(x) as 0|1|2; sim.save(); return redraw()
      case 'note': return this.note(x)
      case 'sound': s.settings.muted = !s.settings.muted; this.host.sound.mix(s.settings); sim.save(); this.hudKey = ''; return
      case 'flag': { const k = x as 'muted'|'reducedMotion'|'speech'; s.settings[k] = !s.settings[k]; this.host.sound.mix(s.settings); document.body.classList.toggle('calm', s.settings.reducedMotion); sim.save(); return redraw() }
      case 'reset': this.close(); return this.host.reset()
      case 'recentre': this.host.view.recentre(); return this.close()
      case 'unstick': this.close(); this.unstick(); return
      case 'tip': s.settings.tipsSeen.push(x); sim.save(); this.hudKey = ''; return
      case 'tips': s.settings.tipsSeen = []; sim.save(); return this.close()
      case 'bark': this.host.sound.sfx('bark'); return this.note('Vov vov! Bra fångat!')
      case 'lab': { if (Number(x) === this.labTarget % 3) { this.labTarget++; this.host.sound.sfx('cheer'); this.note('Rätt!') } else this.note('Titta en gång till.'); return this.render() }
      case 'show': if (s.scene !== 'garage') { this.close(); sim.toGarage() } s.vehicle = x as Vehicle; sim.save(); this.hudKey = ''; this.garageDirty = true; break
      case 'set': {
        const key = x as keyof Build, i = Number(y)
        this.change(() => sim.setBuild(s.vehicle, key, (key === 'turbo' ? i === 1 : i) as never)); break
      }
      case 'toggle': this.change(() => sim.setBuild(s.vehicle, x as keyof Build, !s.builds[s.vehicle][x as keyof Build] as never)); break
      case 'undo': { const u = this.undoStack.pop(); if (u) { s.vehicle = u.v; for (const [k, val] of Object.entries(u.build)) if (s.builds[u.v][k as keyof Build] !== val) sim.setBuild(u.v, k as keyof Build, val as never) } this.garageDirty = true; break }
      case 'resetBuild': this.change(() => { for (const [k, val] of Object.entries({ paint: 0, style: 0, armor: 1, turbo: false, lightbar: 0, trim: 0, decal: 0, horn: 0, lamps: true, flag: false, radar: false, duck: true, extraA: false, extraB: false })) sim.setBuild(s.vehicle, k as keyof Build, val as never) }); break
      case 'repair': sim.repair(); this.garageDirty = true; break
      case 'honk': this.host.sound.sfx('horn' + s.builds[s.vehicle].horn); return
    }
    if (this.garageDirty && s.scene === 'garage') { this.garageDirty = false; this.garage() }
  }
  private unstick() {
    const sim = this.sim, s = sim.s
    const spot = sim.freeSpot(s.pos, s.seated ? 2 : 0.8)
    // Move to the nearest open pavement, which is always connected to the street network.
    const near = sim.physics.free(spot, 2) ? spot : sim.freeSpot(spot, 2)
    s.pos.x = near.x; s.pos.z = near.z; s.speed = 0
    if (!s.seated) sim.act('fetch')
    this.note('Så där! Nu är du fri.')
  }
  private entered() {
    this.hudKey = ''
    this.host.view.recentre()
    this.host.view.cut()
    this.clearInput()
  }
}
