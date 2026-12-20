import React, { useEffect, useRef } from 'react'
import './search.module.css'

// Results loaded up front to group by chapter; any after these follow in relevance order
const MAX_GROUPED_RESULTS = 50
const MAX_SECTION_HITS = 3
// Characters kept before an excerpt's first highlight, so the highlight isn't cut off
const CONTEXT_LENGTH = 24

// DocSearch's icons: a hash for heading hits, lines for text hits, and the enter arrow
const iconAttributes = `width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"`
const HIT_ICONS = `<svg class="nb-hit-icon nb-hit-icon-heading" ${iconAttributes}><path d="M13 13h4-4V8H7v5h6v4-4H7V8H3h4V3v5h6V3v5h4-4v5zm-6 0v4-4H3h4z"/></svg>
  <svg class="nb-hit-icon nb-hit-icon-text" ${iconAttributes}><path d="M17 5H3h14zm0 5H3h14zm0 5H3h14z"/></svg>`
const SELECT_ICON = `<svg class="nb-hit-select-icon" ${iconAttributes}><path d="M18 3v4c0 2-2 4-4 4H2"/><path d="M8 17l-6-6 6-6"/></svg>`

const linkTarget = `{{#if options.link_target}} target="{{ options.link_target }}"{{/if}}{{#if eq(options.link_target, "_blank")}} rel="noopener"{{/if}}`

// A page's hits (the page, then its sections) in one list, so they can be reordered by orderHits
const RESULT_TEMPLATE = `<li class="pf-result" data-chapter="{{ meta.chapter | default('') }}">
  {{#if meta.chapter}}
  <p class="nb-result-chapter">{{ meta.chapter }}</p>
  {{/if}}
  <ul class="nb-hits">
    <li class="pf-result-card nb-hit-box" data-nb-title="{{ meta.title }}">
      ${HIT_ICONS}
      <a class="pf-result-link nb-hit" href="{{ meta.url | default(url) | safeUrl }}"${linkTarget}>
        {{#if excerpt}}
        <span class="nb-hit-text">{{+ excerpt +}}</span>
        <span class="nb-hit-path">{{ meta.title }}</span>
        {{/if}}
        {{#if not(excerpt)}}
        <span class="nb-hit-text">{{ meta.title }}</span>
        {{/if}}
      </a>
      ${SELECT_ICON}
    </li>
    {{#each sub_results as sub}}
    <li class="pf-heading-chip nb-hit-box" data-nb-title="{{ sub.title }}">
      ${HIT_ICONS}
      <a class="pf-heading-link nb-hit" href="{{ sub.url | safeUrl }}"${linkTarget}>
        {{#if sub.excerpt}}
        <span class="nb-hit-text">{{+ sub.excerpt +}}</span>
        {{/if}}
        {{#if not(sub.excerpt)}}
        <span class="nb-hit-text">{{ sub.title }}</span>
        {{/if}}
        <span class="nb-hit-path">{{ meta.title }}</span>
      </a>
      ${SELECT_ICON}
    </li>
    {{/each}}
  </ul>
</li>`

// Pagefind's default modal layout, with our template, placeholder and empty message
// The header is plain markup, as <pagefind-modal-header> wraps its content again each time the modal moves it
const MODAL_CONTENT = `
  <div class="pf-modal-header">
    <div class="pf-modal-header-content">
      <pagefind-input placeholder="Search NUbook..."></pagefind-input>
    </div>
    <button type="button" class="pf-modal-close" aria-label="Close">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5L5 15M5 5l10 10"/></svg>
    </button>
  </div>
  <pagefind-modal-body>
    <pagefind-summary default-message="No recent searches"></pagefind-summary>
    <pagefind-results max-sub-results="${MAX_SECTION_HITS}">
      <script type="text/pagefind-template">${RESULT_TEMPLATE}</script>
    </pagefind-results>
  </pagefind-modal-body>
  <pagefind-modal-footer><pagefind-keyboard-hints></pagefind-keyboard-hints></pagefind-modal-footer>
`

const getInstance = () =>
  window.PagefindComponents?.getInstanceManager().getInstance('default')

const searchTerms = (instance) =>
  (instance?.searchTerm ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)

const anyTerm = (terms) =>
  terms.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')

const stripTags = (html = '') => html.replace(/<[^>]+>/g, '')

// 4: heading starts with a term, 3: heading contains one, 2: a sentence in the text starts with one, 1: other
// (Pagefind puts a full stop after each heading, so text straight after a heading counts as a new sentence)
function hitScore(title = '', text = '', terms) {
  const heading = title.trim().toLowerCase()
  if (terms.some((term) => heading.startsWith(term))) return 4
  if (terms.some((term) => heading.includes(term))) return 3
  return new RegExp(`[.!?:]\\s+(${anyTerm(terms)})`, 'i').test(text) ? 2 : 1
}

// Groups results by chapter, ordering chapters and the pages in them by their best hit
async function groupByChapter(results, terms) {
  const head = results.slice(0, MAX_GROUPED_RESULTS)
  const pages = await Promise.all(head.map((result) => result.data()))

  const chapters = new Map()
  head.forEach((result, i) => {
    const { meta = {}, excerpt, sub_results: sections = [] } = pages[i]
    const score = Math.max(
      hitScore(meta.title, stripTags(excerpt), terms),
      ...sections.map((s) => hitScore(s.title, stripTags(s.excerpt), terms))
    )
    if (!chapters.has(meta.chapter)) chapters.set(meta.chapter, [])
    chapters.get(meta.chapter).push({ result, score })
  })

  const best = (chapter) => Math.max(...chapter.map(({ score }) => score))
  return [
    ...[...chapters.values()]
      .sort((a, b) => best(b) - best(a))
      .flatMap((chapter) =>
        chapter.sort((a, b) => b.score - a.score).map(({ result }) => result)
      ),
    ...results.slice(MAX_GROUPED_RESULTS),
  ]
}

// Pagefind can't be configured to order results, so its results dispatch and section selection are wrapped
function customiseResults(instance) {
  if (!instance || instance.nbCustomised) return
  instance.nbCustomised = true

  const dispatch = instance.__dispatch__.bind(instance)
  instance.__dispatch__ = (event, ...args) => {
    const [searchResult] = args
    if (event !== 'results' || !searchResult?.results?.length) {
      return dispatch(event, ...args)
    }

    // Drop results from a search that a newer one replaced while they were grouped
    const searchId = instance.__searchID__
    groupByChapter(searchResult.results, searchTerms(instance))
      .catch(() => searchResult.results)
      .then((results) => {
        if (instance.__searchID__ === searchId) {
          dispatch(event, { ...searchResult, results }, ...args.slice(1))
        }
      })
  }

  // Pagefind shows the sections with the most matches; show the best hits first instead
  instance.getDisplaySubResults = (page, max) => {
    const terms = searchTerms(instance)
    const score = (s) => hitScore(s.title, stripTags(s.excerpt), terms)
    const matches = (s) => s.locations?.length ?? 0
    return (page.sub_results ?? [])
      .filter((s) => s.url !== (page.meta?.url ?? page.url))
      .sort((a, b) => score(b) - score(a) || matches(b) - matches(a))
      .slice(0, max)
  }
}

// Replaces an element's contents with text, highlighting the search terms in it
function setHighlightedText(element, text, terms) {
  element.replaceChildren()
  // Splitting on a capturing group puts the matches at the odd indices
  text.split(new RegExp(`(${anyTerm(terms)})`, 'i')).forEach((part, i) => {
    if (i % 2) {
      const mark = document.createElement('mark')
      mark.setAttribute('data-nb-exact', '')
      mark.textContent = part
      element.append(mark)
    } else if (part) {
      element.append(part)
    }
  })
}

// Orders each page's hits best first, drops repeated text and shows heading hits as just the heading
function orderHits(results, terms) {
  for (const list of results.querySelectorAll('.nb-hits:not([data-nb-done])')) {
    list.setAttribute('data-nb-done', '')

    const seen = new Set()
    const hits = [...list.children]
      .map((element) => {
        const title = element.getAttribute('data-nb-title')
        const text = element.querySelector('.nb-hit-text')
        return {
          element,
          title,
          text,
          score: hitScore(title, text.textContent, terms),
        }
      })
      .sort((a, b) => b.score - a.score)
      .filter(({ element, text }) => {
        const repeated = seen.has(text.textContent)
        seen.add(text.textContent)
        if (repeated) element.remove()
        return !repeated
      })

    for (const { element, title, text, score } of hits) {
      element.toggleAttribute('data-nb-heading', score >= 3)
      if (score >= 3) {
        setHighlightedText(text, title.replace(/\.$/, ''), terms)
        // A page title hit doesn't need the page name below it
        if (element.matches('.pf-result-card')) {
          element.querySelector('.nb-hit-path')?.remove()
        }
      }
    }
    list.append(...hits.map(({ element }) => element))
  }
}

// Pagefind highlights whole words, so this narrows each highlight to just the search term
function highlightExactMatches(results, terms) {
  for (const mark of results.querySelectorAll('mark:not([data-nb-exact])')) {
    const exact = document.createElement('span')
    setHighlightedText(exact, mark.textContent, terms)
    mark.replaceWith(...exact.childNodes)
  }
}

// Starts each new excerpt shortly before its first highlight, so the highlight fits on the line
function showFirstHighlight(results) {
  for (const mark of results.querySelectorAll(
    '.nb-hit-text:not([data-nb-done]) > mark:first-of-type'
  )) {
    const before = []
    for (let node = mark.previousSibling; node; node = node.previousSibling) {
      before.unshift(node)
    }
    const text = before.map((node) => node.textContent).join('')
    if (text.length <= CONTEXT_LENGTH) continue

    before.forEach((node) => node.remove())
    mark.before(`… ${text.slice(-CONTEXT_LENGTH).replace(/^\S*\s+/, '')}`)
  }
}

// Shortens text that overflows its line at a word, ending with " …" (CSS can only cut mid-word)
function fitToLine(results) {
  for (const text of results.querySelectorAll(
    '.nb-hit-text:not([data-nb-done])'
  )) {
    text.setAttribute('data-nb-done', '')
    if (text.scrollWidth <= text.clientWidth) continue

    const ellipsis = document.createTextNode(' …')
    text.append(ellipsis)
    while (text.scrollWidth > text.clientWidth && ellipsis.previousSibling) {
      const last = ellipsis.previousSibling
      const shortened =
        last.nodeType === Node.TEXT_NODE
          ? last.textContent.replace(/\s*\S+\s*$/, '')
          : ''
      if (shortened && shortened !== last.textContent)
        last.textContent = shortened
      else last.remove()
    }
  }
}

// Tidies new results, shows each chapter heading once, and keeps a hit active for Enter to open
function updateResults(modal) {
  const results = modal.querySelector('.pf-results')
  if (!results) return

  const terms = searchTerms(getInstance())
  if (terms.length) {
    orderHits(results, terms)
    highlightExactMatches(results, terms)
    showFirstHighlight(results)
    fitToLine(results)
  }

  let previousChapter
  for (const result of results.querySelectorAll(':scope > .pf-result')) {
    const chapter = result.getAttribute('data-chapter')
    result.toggleAttribute('data-nb-same-chapter', chapter === previousChapter)
    previousChapter = chapter
  }

  const selected = results.querySelector('[data-pf-selected]')
  const first = results.querySelector('.nb-hit')
  for (const hit of results.querySelectorAll('.nb-hit')) {
    hit.toggleAttribute('data-nb-active', !selected && hit === first)
  }
}

// The modal, created once and kept for the life of the page. Pagefind opens the first modal
// registered with it and never forgets one, so a new modal for each page navigation (when the
// header remounts) would leave the trigger trying to open a modal that's no longer in the page.
let modal = null

// Creates the modal in <body> if it doesn't exist yet. As a modal <dialog>, it's shown on top
// of the page wherever it is in the document.
function ensureModal() {
  if (modal) return modal

  modal = document.createElement('pagefind-modal')
  modal.setAttribute('reset-on-close', '')
  modal.innerHTML = MODAL_CONTENT
  document.body.appendChild(modal)

  customElements
    .whenDefined('pagefind-modal')
    .then(() => customiseResults(getInstance()))

  const observer = new MutationObserver(() => updateResults(modal))
  observer.observe(modal, {
    subtree: true,
    childList: true,
    attributeFilter: ['data-pf-selected'],
  })

  modal.addEventListener('click', (event) => {
    if (event.target.closest('.pf-modal-close')) modal.close()
  })

  // Enter in the search input opens the active hit
  modal.addEventListener('keydown', (event) => {
    const active = modal.querySelector('[data-nb-active]')
    if (event.key === 'Enter' && event.target.matches('.pf-input') && active) {
      event.preventDefault()
      active.click()
    }
  })

  return modal
}

const Search = () => {
  const triggerRef = useRef(null)

  // Pagefind's web components mutate their own children as soon as they're
  // upgraded (e.g. pagefind-modal adds an internal <dialog>). If React
  // renders them via JSX, that mutation happens before/during hydration and
  // React "corrects" it by tearing the mutated children back out, breaking
  // them. So they're created imperatively after hydration: the trigger in an
  // empty wrapper div that React never diffs into, and the modal in <body>.
  useEffect(() => {
    ensureModal()

    const triggerEl = triggerRef.current
    const trigger = document.createElement('pagefind-modal-trigger')
    trigger.setAttribute('placeholder', 'Search')
    trigger.setAttribute('shortcut', 'mod+k')
    triggerEl.appendChild(trigger)

    return () => {
      triggerEl.removeChild(trigger)
    }
  }, [])

  return <div ref={triggerRef} />
}

export default Search
