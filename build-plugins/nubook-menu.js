/*eslint-env node */
/*eslint-env es6 */

const fs = require('fs')
const path = require('path')

const bookRoot = path.join(__dirname, '..', 'src', 'book')
const defaultSectionIconPath = path.join(
  __dirname,
  '..',
  'src',
  'components',
  'sidebar',
  'default-icon.svg'
)

/**
 * Create the NUbook menu (sections, chapters and pages) from the given MDX nodes,
 * which must be sorted by file path.
 */
exports.createMenu = function createMenu(mdxNodes) {
  const menu = []

  for (const node of mdxNodes) {
    const section = findOrCreateSection(menu, node)
    const chapter = findOrCreateChapter(section, node)

    chapter.pages.push({
      title: node.frontmatter.title,
      slug: node.frontmatter.slug,
      hidden: node.frontmatter.hidden,
    })
  }

  // Hide sections and chapters in the menu if all their content is hidden
  menu.forEach((section) => {
    section.chapters.forEach((chapter) => {
      chapter.hidden = chapter.pages.every((page) => page.hidden)
    })

    section.hidden = section.chapters.every((chapter) => chapter.hidden)
  })

  return menu
}

/**
 * Sort the given MDX nodes by file path (this is why we have the numeric prefixes).
 */
exports.sortByFilePath = function sortByFilePath(mdxNodes) {
  return [...mdxNodes].sort((a, b) => {
    const pathA = a.internal.contentFilePath
    const pathB = b.internal.contentFilePath
    return pathA < pathB ? -1 : pathA > pathB ? 1 : 0
  })
}

/**
 * Get the section in the given menu that the given node belongs to,
 * or create a new section if not found.
 */
function findOrCreateSection(menu, node) {
  const section = menu.find(
    (section) => section.title === node.frontmatter.section
  )

  if (section) {
    return section
  }

  const sectionRoot = getSectionRoot(node.internal.contentFilePath)
  const sectionIconPath = path.join(sectionRoot, 'icon.svg')
  const iconPath = fs.existsSync(sectionIconPath)
    ? sectionIconPath
    : defaultSectionIconPath

  const newSection = {
    title: node.frontmatter.section,
    slug: node.frontmatter.slug,
    chapters: [],
    iconSvg: fs.existsSync(iconPath) ? fs.readFileSync(iconPath, 'utf8') : null,
  }

  menu.push(newSection)

  return newSection
}

/**
 * Get the top-level section directory for the given MDX file.
 */
function getSectionRoot(fileAbsolutePath) {
  const relativePath = path.relative(bookRoot, fileAbsolutePath)
  const [sectionFolder] = relativePath.split(path.sep)

  return path.join(bookRoot, sectionFolder)
}

/**
 * Get the chapter in the given section that the given node belongs to,
 * or create a new chapter if not found.
 */
function findOrCreateChapter(section, node) {
  const chapter = section.chapters.find(
    (chapter) => chapter.title === node.frontmatter.chapter
  )

  if (chapter) {
    return chapter
  }

  const newChapter = {
    title: node.frontmatter.chapter,
    slug: node.frontmatter.slug,
    pages: [],
  }

  section.chapters.push(newChapter)

  return newChapter
}
