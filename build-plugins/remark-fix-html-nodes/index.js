/* eslint-env node */

const visit = require('unist-util-visit')

/**
 * This is a gatsby-remark plugin that removes `children: undefined` from HTML nodes, which gatsby-plugin-mdx can't compile. Some plugins (like gatsby-remark-graphviz) create HTML nodes this way, so this must run after them.
 */
module.exports = function remarkFixHtmlNodes({ markdownAST }) {
  visit(markdownAST, 'html', (node) => {
    if ('children' in node && node.children === undefined) {
      delete node.children
    }
  })
}
