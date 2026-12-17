// The browser reference workload (OpenSpec change perf-relative-browser-budgets, D1):
// fixed work of the same kind as the app's in a browser, timed in every desktop and
// phone-profile run on a blank page of the same browser and CPU throttling, before the
// app loads. Its time says how fast this runner is for that kind of work, so the
// desktop and phone time limits are scaled by it, as the server's are by
// internal/perf/reference_test.go. It never changes with the app: the rows, the sort,
// the search and the elements are its own. A change to it resets the baselines in
// scripts/perf/budgets.json in the same pull request.

/**
 * Runs in the page (Playwright serialises it, so it uses nothing from outside):
 * `rounds` rounds of building 2,000 task-like rows, sorting, searching and a JSON
 * round trip of them, then drawing them as a list and laying it out. Answers the
 * median round, in ms.
 */
export function browserReference(rounds) {
  const times = []
  for (let r = 0; r < rounds; r++) {
    let seed = 1
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    const t0 = performance.now()
    const rows = []
    for (let i = 0; i < 2000; i++) {
      rows.push({
        id: `row-${String(i).padStart(5, '0')}`,
        title: `Row ${i} ${Math.floor(rand() * 1e9).toString(36)} ${Math.floor(rand() * 1e9).toString(36)}`,
        pos: Math.floor(rand() * 1e6),
        due: rand() < 0.3 ? `2026-${String(1 + Math.floor(rand() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rand() * 28)).padStart(2, '0')}` : null,
        labels: rand() < 0.4 ? [`label-${Math.floor(rand() * 40)}`] : [],
      })
    }
    rows.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.pos - b.pos || a.id.localeCompare(b.id))
    const back = JSON.parse(JSON.stringify(rows))
    const found = back.filter((x) => x.title.toLowerCase().includes('a'))
    const ul = document.createElement('ul')
    for (const x of back) {
      const li = document.createElement('li')
      li.dataset.id = x.id
      li.style.display = 'flex'
      const title = document.createElement('span')
      title.textContent = x.title
      li.append(title)
      if (x.due) {
        const due = document.createElement('span')
        due.textContent = x.due
        li.append(due)
      }
      for (const l of x.labels) {
        const label = document.createElement('span')
        label.textContent = l
        li.append(label)
      }
      ul.append(li)
    }
    document.body.append(ul)
    const height = ul.getBoundingClientRect().height + ul.lastElementChild.getBoundingClientRect().top
    ul.remove()
    if (!(height > 0) || found.length === 0) throw new Error('the browser reference drew nothing')
    times.push(performance.now() - t0)
  }
  const s = times.sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
