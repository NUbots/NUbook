import { useStaticQuery, graphql } from 'gatsby'

/**
 * Get the NUbook menu (sections, chapters and pages), which is built in gatsby-node.js.
 */
export function useMenu() {
  const data = useStaticQuery(graphql`
    query NUbookMenu {
      nubookMenu
    }
  `)

  return data.nubookMenu
}
