// The supporter page (OpenSpec change supporting-member, design D5 and D9).
// The address of the person's OpenTodo and their account's code arrive in the
// fragment, which browsers do not send, and stay in this tab. Text is only
// ever written as text, and nothing is opened without a press.
'use strict'

const SPONSORS = 'https://github.com/sponsors/pixari'
const COFFEE = 'https://buymeacoffee.com/pixari'

const EN = {
  title: 'Support OpenTodo',
  github: 'GitHub', githubGo: 'Continue with GitHub',
  coffee: 'Buy Me a Coffee', email: 'The email you paid with', emailGo: 'Redeem',
  waitTitle: 'Your badge is on its way',
  waitGithub: 'Choose any amount on GitHub Sponsors, then come back. This page notices by itself.',
  openGithub: 'Open GitHub Sponsors',
  mailTitle: 'Check your email', waitCoffee: 'If this address has a payment, the link to your badge arrives in a few minutes. If you have not supported yet, use the same address on Buy Me a Coffee within the hour.',
  openCoffee: 'Open Buy Me a Coffee',
  late: 'Buy Me a Coffee is not answering right now. I keep trying for an hour.',
  slow: 'GitHub is not answering right now. I keep trying.',
  paused: 'Still nothing from GitHub.', again: 'Check again',
  linkTitle: 'Thank you for supporting OpenTodo', linkGo: 'Get my badge',
  readyTitle: 'Your badge is ready', goesTo: 'Continue only if this is your OpenTodo:', open: 'Open', copy: 'Copy the key instead', copied: 'Copied. Paste it in Settings, under About.',
  soon: 'Not open yet. Come back soon.',
  start: 'Open this page from your OpenTodo: Settings, then About.',
  used: 'This link was already used, or is older than 30 minutes. Ask for a new one from your OpenTodo.',
  busy: 'Too many attempts. Try again in an hour.', retry: 'The sign-in did not work. Try again.',
  badEmail: 'Check the email address.', error: 'Something went wrong. Try again.',
  help: 'Something not working? Write to me', privacy: 'Privacy',
  kept: 'Used only to find your payment and forgotten here within the hour. Lettermint, which delivers the email, keeps it for 28 days.',
}
const IT = {
  title: 'Sostieni OpenTodo',
  github: 'GitHub', githubGo: 'Continua con GitHub',
  coffee: 'Buy Me a Coffee', email: 'L’email con cui hai pagato', emailGo: 'Riscatta',
  waitTitle: 'Il tuo badge sta arrivando',
  waitGithub: 'Scegli un importo qualsiasi su GitHub Sponsors, poi torna qui. Questa pagina se ne accorge da sola.',
  openGithub: 'Apri GitHub Sponsors',
  mailTitle: 'Controlla la tua email', waitCoffee: 'Se da questo indirizzo c’è un pagamento, il link al tuo badge arriva in pochi minuti. Se non hai ancora sostenuto, usa lo stesso indirizzo su Buy Me a Coffee entro un’ora.',
  openCoffee: 'Apri Buy Me a Coffee',
  late: 'Buy Me a Coffee ora non risponde. Continuo a provare per un’ora.',
  slow: 'GitHub ora non risponde. Continuo a provare.',
  paused: 'Ancora niente da GitHub.', again: 'Controlla di nuovo',
  linkTitle: 'Grazie per aver sostenuto OpenTodo', linkGo: 'Prendi il mio badge',
  readyTitle: 'Il tuo badge è pronto', goesTo: 'Continua solo se questo è il tuo OpenTodo:', open: 'Apri', copy: 'Copia invece la chiave', copied: 'Copiata. Incollala nelle Impostazioni, sotto Informazioni.',
  soon: 'Non è ancora aperto. Torna presto.',
  start: 'Apri questa pagina dal tuo OpenTodo: Impostazioni, poi Informazioni.',
  used: 'Questo link è già stato usato, o ha più di 30 minuti. Chiedine uno nuovo dal tuo OpenTodo.',
  busy: 'Troppi tentativi. Riprova tra un’ora.', retry: 'L’accesso non è riuscito. Riprova.',
  badEmail: 'Controlla l’indirizzo email.', error: 'Qualcosa è andato storto. Riprova.',
  help: 'Qualcosa non funziona? Scrivimi', privacy: 'Privacy',
  kept: 'Serve solo a trovare il pagamento e qui viene dimenticata entro un’ora. Lettermint, che consegna l’email, la conserva per 28 giorni.',
}
const lang = (navigator.language || 'en').toLowerCase().startsWith('it') ? 'it' : 'en'
const T = lang === 'it' ? IT : EN

const $ = (id) => document.getElementById(id)
function el(tag, props, ...children) {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...children)
  return e
}
const button = (text, onclick, quiet) => el('button', { type: 'button', className: quiet ? 'button quiet' : 'button', textContent: text, onclick })
const outside = (text, href) => el('a', { className: 'button', href, target: '_blank', rel: 'noopener noreferrer', textContent: text })
const say = (text) => { $('note').textContent = text }

let timer
function show(title, ...children) {
  clearTimeout(timer)
  document.title = title
  $('title').textContent = title
  $('view').replaceChildren(...children)
  say('')
  $('title').focus()
}

/** The origin of an http or https address, or null: nothing else may receive a key. */
function originOf(raw) {
  try {
    const u = new URL(raw)
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.origin === raw ? u.origin : null
  } catch { return null }
}

async function post(path, body) {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    return { ...(await res.json()), status: res.status }
  } catch { return { status: 0 } }
}

function ready(key, from) {
  const to = originOf(from)
  if (!to) return show(T.title, el('p', { textContent: T.start }))
  const copy = button(T.copy, async () => {
    try { await navigator.clipboard.writeText(key); say(T.copied) } catch { say(key) }
  }, true)
  show(T.readyTitle, el('section', {}, el('p', { textContent: T.goesTo }), el('p', { className: 'address', textContent: to }),
    el('a', { className: 'button', href: `${to}/settings/about#supporter=${encodeURIComponent(key)}`, textContent: `${T.open} ${new URL(to).host}` }), copy))
}

// ---- GitHub: this page asks again until the support shows up ----
const QUICK = 30, LAST = 60 // every 10 seconds for five minutes, then every 30, then on a press
function waitGithub(me) {
  let shown = false
  const wait = () => {
    if (shown) return
    shown = true
    show(T.waitTitle, el('section', {}, el('p', { textContent: T.waitGithub }), outside(T.openGithub, SPONSORS)))
  }
  const ask = async (n) => {
    const r = await post('/api/check', { account: me.account })
    if (r.key) return ready(r.key, me.from)
    if (r.status === 401) return start(me, n > 0 ? '' : T.retry)
    wait()
    say(r.status === 200 ? '' : T.slow)
    if (n >= LAST) {
      say(T.paused)
      $('view').append(button(T.again, () => waitGithub(me), true))
      return
    }
    timer = setTimeout(() => ask(n + 1), n < QUICK ? 10_000 : 30_000)
  }
  ask(0)
}

function waitCoffee(late) {
  show(T.mailTitle, el('section', {}, el('p', { textContent: T.waitCoffee }), outside(T.openCoffee, COFFEE)))
  if (late) say(T.late)
}

function start(me, note) {
  const input = el('input', { type: 'email', id: 'email', name: 'email', autocomplete: 'email', required: true, maxLength: 254 })
  const go = el('button', { type: 'submit', className: 'button', textContent: T.emailGo })
  const form = el('form', { noValidate: true }, el('label', { htmlFor: 'email', textContent: T.email }), input, go,
    el('p', { className: 'small' }, T.kept + ' ', el('a', { href: $('privacy').href, textContent: T.privacy })))
  form.onsubmit = async (e) => {
    e.preventDefault()
    go.disabled = true
    const r = await post('/api/email', { email: input.value.trim(), account: me.account, from: me.from, lang })
    go.disabled = false
    if (r.status === 202) return waitCoffee(r.late)
    say(r.error === 'invalid_email' ? T.badEmail : r.error === 'busy' ? T.busy : T.error)
    if (r.error === 'invalid_email') { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', 'note'); input.focus() }
  }
  const ways = document.documentElement.dataset.ways.split(' ')
  const github = el('section', {}, el('h2', { textContent: T.github }), el('a', { className: 'button', href: '/github', textContent: T.githubGo }))
  const offered = [...(ways.includes('github') ? [github] : []), ...(ways.includes('coffee') ? [el('section', {}, el('h2', { textContent: T.coffee }), form)] : [])]
  show(T.title, ...(offered.length ? offered : [el('p', { textContent: T.soon })]))
  if (note) say(note)
}

function openLink(link) {
  const go = button(T.linkGo, async () => {
    go.disabled = true
    const r = await post('/api/link', { link })
    if (r.key) return ready(r.key, r.from)
    if (r.error === 'link_used') return show(T.title, el('p', { textContent: T.used }))
    go.disabled = false
    say(r.error === 'busy' ? T.busy : T.error)
  })
  show(T.linkTitle, el('section', {}, go))
}

// ---- What this tab was opened for ----
document.documentElement.lang = lang
$('help').textContent = T.help
$('privacy').textContent = T.privacy
const given = new URLSearchParams(location.hash.slice(1))
const query = new URLSearchParams(location.search)
history.replaceState(null, '', '/')
let me = null
if (given.has('from')) {
  me = { from: originOf(given.get('from') ?? ''), account: given.get('account') ?? '' }
  if (!me.from || !/^[A-Za-z0-9_-]{43}$/.test(me.account)) me = null
  if (me) sessionStorage.setItem('me', JSON.stringify(me))
  else sessionStorage.removeItem('me')
} else {
  try { me = JSON.parse(sessionStorage.getItem('me') ?? 'null') } catch { /* nothing kept */ }
}
// The code lets me make the key by hand for whoever writes.
if (me) $('help').href = `mailto:info@open-todo.app?subject=${encodeURIComponent('OpenTodo badge')}&body=${encodeURIComponent(`\n\nAccount: ${me.account}`)}`
if (given.has('link')) openLink(given.get('link'))
else if (!me) show(T.title, el('p', { textContent: T.start }))
else if (query.has('github')) waitGithub(me)
else start(me, query.has('busy') ? T.busy : query.has('retry') ? T.retry : '')
