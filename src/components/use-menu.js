import { useStaticQuery, graphql } from 'gatsby'

/**
 * Get the NUbook menu (sections, chapters and pages). The menu is built in
 * gatsby-node.js, and the static query result is shared by all pages.
 */
export function useMenu() {
  const data = useStaticQuery(graphql`
    query NUbookMenu {
      nubookMenu
    }
  `)

  return data.nubookMenu
}
