/*eslint-env node */
/*eslint-env es6 */

const path = require('path')

const nubookBibliography = require('./build-plugins/gatsby-transformer-nubook-bibliography/transformer.js')
const nubookContributionsPlugin = require('./build-plugins/gatsby-transformer-nubook-contributions')
const { createMenu, sortByFilePath } = require('./build-plugins/nubook-menu')

/**
 * Entry point for NUbook-specific GraphQL data extension and customisation.
 */
exports.onCreateNode = async (
  { node, ...otherFirstParams },
  ...otherParams
) => {
  // Use the custom gatsby-transformer-nubook-contributions plugin to add
  // NUbook contribution data (authors and last commit) to MDX page nodes
  if (node.internal.type === `Mdx`) {
    await nubookContributionsPlugin.onCreateNode(
      { node, ...otherFirstParams },
      ...otherParams
    )
  }
  // Create a bibliography node for each .bib file
  else if (node.ext === `.bib`) {
    await nubookBibliography.createBibNode(
      { node, ...otherFirstParams },
      ...otherParams
    )
  }
}

/**
 * Add the `nubookMenu` root query field, which gives the NUbook menu (sections,
 * chapters and pages) built from all MDX pages. Components get it with the
 * `useMenu()` hook, as a static query whose result is shared by all pages.
 */
exports.createResolvers = ({ createResolvers }) => {
  createResolvers({
    Query: {
      nubookMenu: {
        type: 'JSON',
        resolve: async (source, args, context) => {
          const { entries } = await context.nodeModel.findAll({ type: 'Mdx' })
          return createMenu(sortByFilePath(Array.from(entries)))
        },
      },
    },
  })
}

/**
 * Create the site pages from MDX files in /src/book
 */
exports.createPages = async ({ graphql, actions, reporter }) => {
  // Get the MDX pages
  const mdxResults = await graphql(`
    query {
      allMdx {
        nodes {
          id
          internal {
            contentFilePath
          }
          frontmatter {
            section
            chapter
            title
            description
            slug
            references
            hidden
          }
        }
      }
    }
  `)

  // Panic and abort on query error
  if (mdxResults.errors) {
    reporter.panicOnBuild(
      '🚨  ERROR: Loading "createPages" query for all MDX files'
    )
  }

  // Get the Bibtex bibliographies, a map where the keys are MDX file paths
  // (relative to src/book), and the values are the bibliography content
  const allBibliographies = await getAllBibliographies(graphql, reporter)

  // Get all MDX files, sorted by file path (this is why we have the numeric prefixes)
  const posts = sortByFilePath(mdxResults.data.allMdx.nodes)
    .map((node) => ({
      ...node,
      fileAbsolutePath: node.internal.contentFilePath,
    }))
    .map((node, index, nodes) => ({
      node,
      next: nodes[index + 1] ?? null,
      previous: nodes[index - 1] ?? null,
    }))

  const templatePath = path.resolve('./src/components/page-template.jsx')

  // Create a page for each MDX file
  posts.forEach(({ node, next, previous }, index) => {
    const nextPage = getNext(next, posts, index)
    const previousPage = getPrevious(previous, posts, index)

    const bibliography = getBibliographyForPage(allBibliographies, node)

    actions.createPage({
      path: node.frontmatter.slug,
      component: `${templatePath}?__contentFilePath=${node.fileAbsolutePath}`,
      context: {
        mdxPath: path
          .relative(__dirname, node.fileAbsolutePath)
          .split(path.sep)
          .join(path.posix.sep),
        id: node.id,
        next: nextPage ? nextPage.frontmatter : null,
        previous: previousPage ? previousPage.frontmatter : null,
        references: bibliography,
        hidden: node.frontmatter.hidden,
      },
    })
  })
}

/**
 *
 * Get the Bibtex bibliography for all pages in NUbook. Returns a map where the
 * keys are MDX file paths (relative to src/book), and the values are the
 * bibliographies for the file, created in the custom plugin
 * `gatsby-transformer-nubook-bibliography`.
 */
async function getAllBibliographies(graphql, reporter) {
  // Get all the NUbookBibliography nodes via GraphQL: these are created in
  // `gatsby-transformer-nubook-bibliography` and registered with Gatsby
  // in `gatsby-node.js`
  const bibResults = await graphql(`
    query {
      allNUbookBibliography {
        nodes {
          bibFileRelativePath
          bibliography {
            id
            title
            citation
            reference
          }
        }
      }
    }
  `)

  // Panic and abort on query error
  if (bibResults.errors) {
    reporter.panicOnBuild(
      '🚨  ERROR: Loading query for all NUbookBibliography nodes'
    )
    return {}
  }

  // Create the map of bibliography files in Nubook: each key is the path
  // to the bib file, and each value is the parsed bibliography content
  const allBibliographies = {}

  for (const bibNode of bibResults.data.allNUbookBibliography.nodes) {
    // Convert the list of bibliography entries into a map where the keys are
    // the reference ids, and the values are the bibliography content
    const bibliographyMap = {}
    for (const bibliography of bibNode.bibliography) {
      bibliographyMap[bibliography.id] = bibliography
    }

    allBibliographies[bibNode.bibFileRelativePath] = bibliographyMap
  }

  return allBibliographies
}

/**
 * Get the bibliography data for the given MDX page node from the
 * given map containing the bibliographies of all pages in NUbook.
 */
function getBibliographyForPage(allBibliographies, pageNode) {
  // Compute the path to this page's bibliography.bib file
  // (relative to the `src/book` directory)
  const basename = path
    .basename(pageNode.fileAbsolutePath)
    .replace(path.extname(pageNode.fileAbsolutePath), '')

  const bibFilePath = path.posix.join(
    path.dirname(pageNode.fileAbsolutePath),
    pageNode.frontmatter.references ?? `${basename}.bib`
  )

  const [, bibFileRelative] = bibFilePath.split('src/book/')

  return allBibliographies[bibFileRelative] ?? null
}

/**
 * Get the next node, skipping any nodes in the chain that are hidden
 */
function getNext(nextNode, posts, index) {
  if (!nextNode) {
    return null
  }

  if (!nextNode.frontmatter.hidden) {
    return nextNode
  }

  const next = posts[index + 1]

  if (!next) {
    return null
  }

  return getNext(next.node, posts, index + 1)
}

/**
 * Get the previous node, skipping any nodes in the chain that are hidden
 */
function getPrevious(previousNode, posts, index) {
  if (!previousNode) {
    return null
  }

  if (!previousNode.frontmatter.hidden) {
    return previousNode
  }

  const previous = posts[index - 1]

  if (!previous) {
    return null
  }

  return getPrevious(previous.node, posts, index - 1)
}

/**
 * Customise the webpack config.
 */
exports.onCreateWebpackConfig = ({ stage, actions, getConfig, plugins }) => {
  disableMiniCssExtractPluginOrder({ stage, actions, getConfig, plugins })
}

/**
 * Replace MiniCssExtractPlugin with a new instance that has the `ignoreOrder`
 * option set. With Tailwind and CSS modules, we have non-colliding and
 * namespaced class names across files respectively. That means we can
 * safely ignore the order warnings from MiniCssExtractPlugin.
 * See https://webpack.js.org/plugins/mini-css-extract-plugin/#remove-order-warnings
 */
function disableMiniCssExtractPluginOrder({
  stage,
  actions,
  getConfig,
  plugins,
}) {
  const config = getConfig()

  const miniCssExtractPluginIndex = config.plugins.findIndex(
    (plugin) => plugin.constructor.name === 'MiniCssExtractPlugin'
  )

  if (miniCssExtractPluginIndex > -1) {
    if (stage === 'build-javascript') {
      config.plugins[miniCssExtractPluginIndex] = plugins.extractText({
        filename: `[name].[contenthash].css`,
        chunkFilename: `[name].[contenthash].css`,
        ignoreOrder: true,
      })
    } else {
      config.plugins[miniCssExtractPluginIndex] = plugins.extractText({
        filename: `[name].css`,
        chunkFilename: `[id].css`,
        ignoreOrder: true,
      })
    }
  }

  actions.replaceWebpackConfig(config)
}
