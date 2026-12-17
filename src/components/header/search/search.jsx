import React, { useEffect, useRef } from 'react'
import './search.css'

// How many results to load up front so they can be grouped by chapter.
// Results past this point are appended after the groups, in relevance order.
const MAX_GROUPED_RESULTS = 50

// How many section results to show for each page
const MAX_SECTION_HITS = 3

// How much of an excerpt to keep before its first highlight (at most this
// many words and characters), so the highlight isn't cut off when the
// excerpt is shortened to one line
const WORDS_BEFORE_HIGHLIGHT = 3
const CHARACTERS_BEFORE_HIGHLIGHT = 24

// Icons from DocSearch, which NUbook used before Pagefind: a hash for hits on
// a heading (or page title), lines for hits in a page's text, and an "enter"
// arrow shown on the hovered hit. Both left icons are rendered, and CSS shows
// the one that matches the hit (see orderHits below).
const iconAttributes = `width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"`
const HIT_ICONS = `<svg class="nb-hit-icon nb-hit-icon-heading" ${iconAttributes}><path d="M13 13h4-4V8H7v5h6v4-4H7V8H3h4V3v5h6V3v5h4-4v5zm-6 0v4-4H3h4z"/></svg>
  <svg class="nb-hit-icon nb-hit-icon-text" ${iconAttributes}><path d="M17 5H3h14zm0 5H3h14zm0 5H3h14z"/></svg>`
const SELECT_ICON = `<svg class="nb-hit-select-icon" ${iconAttributes}><path d="M18 3v4c0 2-2 4-4 4H2"/><path d="M8 17l-6-6 6-6"/></svg>`

const linkTarget = `{{#if options.link_target}} target="{{ options.link_target }}"{{/if}}{{#if eq(options.link_target, "_blank")}} rel="noopener"{{/if}}`

// Each page's hits (the page itself, then its sections) are laid out like
// DocSearch hits: an icon, the matching text with the page name in smaller
// text below it, and the enter arrow. The hits are in one list so heading
// hits can be moved above text hits. data-nb-title is the title checked
// against the search to tell heading hits from text hits.
//
// The chapter heading is hidden (by updateResults below) when the previous
// page is in the same chapter, so only the first page of each chapter shows it.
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

// The same layout as Pagefind's default modal, but with our result template,
// placeholder and empty-search message
const MODAL_CONTENT = `
  <pagefind-modal-header>
    <pagefind-input placeholder="Search NUbook..."></pagefind-input>
  </pagefind-modal-header>
  <pagefind-modal-body>
    <pagefind-summary default-message="No recent searches"></pagefind-summary>
    <pagefind-results max-sub-results="${MAX_SECTION_HITS}">
      <script type="text/pagefind-template">${RESULT_TEMPLATE}</script>
    </pagefind-results>
  </pagefind-modal-body>
  <pagefind-modal-footer><pagefind-keyboard-hints></pagefind-keyboard-hints></pagefind-modal-footer>
`

const getInstance = () =>
  window.PagefindComponents?.getInstanceManager?.().getInstance('default')

// The words of the current search
const searchTerms = (instance) =>
  (instance?.searchTerm || '').trim().toLowerCase().split(/\s+/).filter(Boolean)

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Matches any of the search words, case-insensitively
const termPattern = (terms) =>
  new RegExp(`(${terms.map(escapeRegExp).join('|')})`, 'gi')

const stripTags = (html) => (html || '').replace(/<[^>]+>/g, '')

// Whether a title contains any of the search words
const titleMatches = (title, terms) => {
  const lower = (title || '').toLowerCase()
  return terms.some((term) => lower.includes(term))
}

/*
  How good a hit is, used to order hits, sections and pages:
    4: its heading (or page title) starts with a search word
    3: its heading contains a search word elsewhere
    2: its text has a search word at the start of a sentence
    1: its text has a search word elsewhere
  Pagefind adds a full stop after each heading in its text, so a match just
  after a heading also counts as the start of a sentence.
*/
function hitScore(title, text, terms) {
  const lowerTitle = (title || '').trim().toLowerCase()
  if (terms.some((term) => lowerTitle.startsWith(term))) return 4
  if (titleMatches(lowerTitle, terms)) return 3
  const sentenceStart = new RegExp(
    `[.!?:]\\s+(${terms.map(escapeRegExp).join('|')})`,
    'i'
  )
  return sentenceStart.test(text || '') ? 2 : 1
}

// Reorders results so those in the same chapter are together. Chapters, and
// the pages within each chapter, are ordered by their best hit (see
// hitScore), then by relevance.
async function groupByChapter(results, terms) {
  const head = results.slice(0, MAX_GROUPED_RESULTS)
  const tail = results.slice(MAX_GROUPED_RESULTS)
  const data = await Promise.all(head.map((result) => result.data()))

  const groups = new Map()
  head.forEach((result, i) => {
    const page = data[i] || {}
    const chapter = page.meta?.chapter || ''
    if (!groups.has(chapter)) groups.set(chapter, [])

    const score = Math.max(
      hitScore(page.meta?.title, stripTags(page.excerpt), terms),
      ...(page.sub_results || []).map((sub) =>
        hitScore(sub.title, stripTags(sub.excerpt), terms)
      )
    )
    groups.get(chapter).push({ result, score })
  })

  const bestScore = (pages) => Math.max(...pages.map(({ score }) => score))
  const grouped = [...groups.values()]
    .sort((a, b) => bestScore(b) - bestScore(a))
    .flatMap((pages) =>
      pages.sort((a, b) => b.score - a.score).map(({ result }) => result)
    )
  return [...grouped, ...tail]
}

// Pagefind's component UI has no options for ordering results, so two of the
// instance's methods are wrapped:
//
// - Its event dispatch, to regroup results by chapter before they're handed
//   to the components. Searches that finish after a newer one has started
//   are dropped.
// - The choice of each page's section hits. Pagefind picks the sections with
//   the most matching words; this picks the best hits first (see hitScore),
//   then those with the most matching words.
function customiseResults(instance) {
  if (!instance || instance.nbCustomised) return
  instance.nbCustomised = true

  const dispatch = instance.__dispatch__.bind(instance)
  instance.__dispatch__ = (event, ...args) => {
    const [searchResult] = args
    if (event !== 'results' || !searchResult?.results?.length) {
      return dispatch(event, ...args)
    }

    const searchId = instance.__searchID__
    groupByChapter(searchResult.results, searchTerms(instance))
      .catch(() => searchResult.results)
      .then((results) => {
        if (instance.__searchID__ !== searchId) return
        dispatch(event, { ...searchResult, results }, ...args.slice(1))
      })
  }

  instance.getDisplaySubResults = (page, max = MAX_SECTION_HITS) => {
    if (!Array.isArray(page.sub_results)) return []
    const pageUrl = page.meta?.url || page.url
    const terms = searchTerms(instance)
    const score = (sub) => hitScore(sub.title, stripTags(sub.excerpt), terms)
    const matchCount = (sub) => sub.locations?.length ?? 0
    return page.sub_results
      .filter((sub) => sub.url !== pageUrl)
      .sort((a, b) => score(b) - score(a) || matchCount(b) - matchCount(a))
      .slice(0, max)
  }
}

// Fills an element with text, highlighting the search words in it
function setHighlightedText(element, text, terms) {
  element.replaceChildren()
  text.split(termPattern(terms)).forEach((part, i) => {
    // With a capturing group, split puts the matches at the odd indices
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

// Within each page:
// - Hits with the same text as a better hit on the page are removed (a
//   page's excerpt is sometimes the same as one of its sections').
// - Hits are ordered best first (see hitScore).
// - Heading hits (those whose heading or page title matches the search) are
//   marked for the hash icon, and show just the heading, without the full
//   stop Pagefind adds after it. A page title hit doesn't repeat the title
//   as the page name below it.
function orderHits(results, terms) {
  for (const list of results.querySelectorAll('.nb-hits:not([data-nb-done])')) {
    list.setAttribute('data-nb-done', '')
    const hits = [...list.children].map((element) => {
      const title = element.getAttribute('data-nb-title')
      const text = element.querySelector('.nb-hit-text')
      return {
        element,
        title,
        text,
        score: hitScore(title, text.textContent, terms),
      }
    })
    hits.sort((a, b) => b.score - a.score)

    const seen = new Set()
    const kept = hits.filter(({ element, text }) => {
      const content = text.textContent.trim()
      if (seen.has(content)) {
        element.remove()
        return false
      }
      seen.add(content)
      return true
    })

    for (const { element, title, text, score } of kept) {
      const isHeading = score >= 3
      element.toggleAttribute('data-nb-heading', isHeading)
      if (isHeading) {
        setHighlightedText(text, title.replace(/\.\s*$/, ''), terms)
        if (element.matches('.pf-result-card')) {
          element.querySelector('.nb-hit-path')?.remove()
        }
      }
    }
    list.append(...kept.map(({ element }) => element))
  }
}

// Pagefind highlights every whole word that matched the search, so a search
// for "test" highlights all of "testprogram.role". This narrows each
// highlight to just the searched-for text within it.
function highlightExactMatches(results, terms) {
  for (const mark of results.querySelectorAll('mark:not([data-nb-exact])')) {
    const exact = document.createElement('span')
    setHighlightedText(exact, mark.textContent, terms)
    mark.replaceWith(...exact.childNodes)
  }
}

// Excerpts are shortened to one line, which hides any highlight past the
// first few words. This drops the text before the first highlight, except
// for a few words of context, so the highlight is visible.
function showFirstHighlight(results) {
  for (const text of results.querySelectorAll(
    '.nb-hit-text:not([data-nb-done])'
  )) {
    text.setAttribute('data-nb-done', '')
    const mark = text.querySelector('mark')
    if (!mark) continue

    const before = []
    for (
      let node = text.firstChild;
      node && node !== mark;
      node = node.nextSibling
    ) {
      before.push(node)
    }
    const textBefore = before.map((node) => node.textContent).join('')
    const pattern = new RegExp(`(?:\\S+\\s+){0,${WORDS_BEFORE_HIGHLIGHT}}\\S*$`)
    const kept = textBefore
      .match(pattern)[0]
      .slice(-CHARACTERS_BEFORE_HIGHLIGHT)
    if (kept.length < textBefore.length) {
      before.forEach((node) => node.remove())
      mark.before(`… ${kept.trimStart()}`)
    }
  }
}

// Shortens text that doesn't fit on its line at a word boundary, ending it
// with " …" (CSS would cut mid-word with no space before the ellipsis).
// CSS truncation stays as a fallback if the modal is later resized.
function fitToLine(results) {
  for (const text of results.querySelectorAll(
    '.nb-hit-text:not([data-nb-fitted])'
  )) {
    text.setAttribute('data-nb-fitted', '')
    if (text.scrollWidth <= text.clientWidth) continue

    const ellipsis = document.createTextNode(' …')
    text.append(ellipsis)
    while (text.scrollWidth > text.clientWidth && ellipsis.previousSibling) {
      const last = ellipsis.previousSibling
      const shortened =
        last.nodeType === Node.TEXT_NODE
          ? last.textContent.replace(/\s*\S+\s*$/, '')
          : ''
      // Remove the node when there's no word left to take off its end
      if (shortened && shortened !== last.textContent) {
        last.textContent = shortened
      } else {
        last.remove()
      }
    }
  }
}

// Runs whenever the results change:
// - shows the chapter heading only on the first page of each chapter
// - marks the first hit as active when no hit is selected, so there is always
//   one active hit (which Enter in the search input opens)
// - orders and marks heading hits, and fixes up the highlights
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
    result.toggleAttribute(
      'data-nb-same-chapter',
      chapter !== null && chapter === previousChapter
    )
    previousChapter = chapter
  }

  const selected = results.querySelector('[data-pf-selected]')
  const first = results.querySelector('.nb-hit')
  for (const active of results.querySelectorAll('[data-nb-active]')) {
    if (active !== first || selected) active.removeAttribute('data-nb-active')
  }
  if (first && !selected) first.setAttribute('data-nb-active', '')
}

const Search = () => {
  const triggerRef = useRef(null)
  const modalRef = useRef(null)

  // Pagefind's web components mutate their own children as soon as they're
  // upgraded (e.g. pagefind-modal adds an internal <dialog>). If React
  // renders them via JSX, that mutation happens before/during hydration and
  // React "corrects" it by tearing the mutated children back out, breaking
  // the modal. So they're mounted imperatively into empty wrapper divs that
  // React never diffs into, after hydration has already settled.
  useEffect(() => {
    const triggerEl = triggerRef.current
    const modalEl = modalRef.current

    const trigger = document.createElement('pagefind-modal-trigger')
    trigger.setAttribute('placeholder', 'Search')
    trigger.setAttribute('shortcut', 'mod+k')
    triggerEl.appendChild(trigger)

    const modal = document.createElement('pagefind-modal')
    modal.setAttribute('reset-on-close', '')
    modal.innerHTML = MODAL_CONTENT
    modalEl.appendChild(modal)

    let cancelled = false
    customElements.whenDefined('pagefind-modal').then(() => {
      if (!cancelled) customiseResults(getInstance())
    })

    const observer = new MutationObserver(() => updateResults(modal))
    observer.observe(modal, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-pf-selected'],
    })

    const onKeyDown = (event) => {
      if (event.key !== 'Enter' || !event.target.matches?.('.pf-input')) return
      const active = modal.querySelector('[data-nb-active]')
      if (active) {
        event.preventDefault()
        active.click()
      }
    }
    modal.addEventListener('keydown', onKeyDown)

    return () => {
      cancelled = true
      observer.disconnect()
      modal.removeEventListener('keydown', onKeyDown)
      triggerEl.removeChild(trigger)
      modalEl.removeChild(modal)
    }
  }, [])

  return (
    <>
      <div ref={triggerRef} />
      <div ref={modalRef} />
    </>
  )
}

export default Search
