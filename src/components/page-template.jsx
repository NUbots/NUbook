import React, { useState } from 'react'
import PropTypes from 'prop-types'
import { graphql } from 'gatsby'

import { BibReferencesContext } from './markdown/references/context'

import Layout from './layout'
import SEO from './seo'

const PageTemplate = (props) => {
  const [usedReferenceIds, setUsedReferenceIds] = useState(new Set())

  function addUsedReference(referenceId) {
    setUsedReferenceIds(
      (previousReferences) => new Set([...previousReferences, referenceId])
    )
  }

  const referencesContext = {
    references: props.pageContext.references,
    usedReferenceIds,
    addUsedReference,
  }

  return (
    <BibReferencesContext.Provider value={referencesContext}>
      <Layout
        pageContext={props.pageContext}
        data={props.data}
        contributions={props.data.mdx.childNUbookContributions || {}}
      >
        {props.children}
      </Layout>
    </BibReferencesContext.Provider>
  )
}

PageTemplate.propTypes = {
  data: PropTypes.shape({
    mdx: PropTypes.shape({
      id: PropTypes.string.isRequired,
      tableOfContents: PropTypes.object,
      frontmatter: PropTypes.shape({
        section: PropTypes.string,
        chapter: PropTypes.string,
        title: PropTypes.string,
        description: PropTypes.string,
        keywords: PropTypes.arrayOf(PropTypes.string),
        slug: PropTypes.string,
        hidden: PropTypes.bool,
      }).isRequired,
      childNUbookContributions: PropTypes.shape({
        authors: PropTypes.arrayOf(
          PropTypes.shape({
            name: PropTypes.string.isRequired,
            username: PropTypes.string,
          })
        ).isRequired,
        lastCommit: PropTypes.shape({
          date: PropTypes.string.isRequired,
          hash: PropTypes.string.isRequired,
        }),
      }),
    }).isRequired,
  }).isRequired,
  pageContext: PropTypes.object.isRequired,
  children: PropTypes.node,
}

export default PageTemplate

const PageHead = ({ data }) => {
  const { title, description, keywords, hidden } = data.mdx.frontmatter

  return (
    <SEO
      title={title}
      description={description}
      keywords={keywords || []}
      noIndex={hidden}
    />
  )
}

PageHead.propTypes = {
  data: PageTemplate.propTypes.data,
}

// Gatsby strips the `Head` export from some bundles, so it must not be referenced
// anywhere else in this file (e.g. by assigning `Head.propTypes`)
export const Head = (props) => <PageHead {...props} />

export const query = graphql`
  query ($id: String!) {
    mdx(id: { eq: $id }) {
      id
      tableOfContents(maxDepth: 3)
      frontmatter {
        section
        chapter
        title
        description
        keywords
        slug
        hidden
      }
      childNUbookContributions {
        authors {
          name
          username
        }
        lastCommit {
          date
          hash
        }
      }
    }
  }
`
