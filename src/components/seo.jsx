import React from 'react'
import PropTypes from 'prop-types'
import { useStaticQuery, graphql } from 'gatsby'

/**
 * Page title and meta tags. Render this from a page's `Head` export
 * (see https://www.gatsbyjs.com/docs/reference/built-in-components/gatsby-head/).
 */
function SEO({ description, keywords = [], title, noIndex = false }) {
  const { site } = useStaticQuery(graphql`
    query DefaultSEOQuery {
      site {
        siteMetadata {
          title
          description
          keywords
        }
      }
    }
  `)

  const metaDescription = description || site.siteMetadata.description
  const pageKeywords =
    keywords.length > 0 ? keywords : site.siteMetadata.keywords

  return (
    <>
      <title>{`${title} | ${site.siteMetadata.title}`}</title>
      <meta name='description' content={metaDescription} />
      <meta property='og:title' content={title} />
      <meta property='og:description' content={metaDescription} />
      <meta property='og:type' content='website' />
      <meta name='twitter:card' content='summary' />
      <meta name='twitter:title' content={title} />
      <meta name='twitter:description' content={metaDescription} />
      {pageKeywords.length > 0 && (
        <meta name='keywords' content={pageKeywords.join(', ')} />
      )}
      {noIndex && <meta name='robots' content='noindex,nofollow' />}
    </>
  )
}

SEO.propTypes = {
  description: PropTypes.string,
  keywords: PropTypes.arrayOf(PropTypes.string),
  title: PropTypes.string.isRequired,
  noIndex: PropTypes.bool,
}

export default SEO
