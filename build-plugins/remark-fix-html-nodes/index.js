/* eslint-env node */

const visit = require('unist-util-visit')

/**
 * This is a gatsby-remark plugin that removes the `children` key from raw HTML nodes when it's set
 * to `undefined`. Some plugins (like @josephuspaye/gatsby-remark-graphviz) create HTML nodes this
 * way, which breaks compilation with MDX 2 in gatsby-plugin-mdx. Must run after those plugins.
 */
module.exports = function remarkFixHtmlNodes({ markdownAST }) {
  visit(markdownAST, 'html', (node) => {
    if ('children' in node && node.children === undefined) {
      delete node.children
    }
  })
}
