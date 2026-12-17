import React from 'react'
import PropTypes from 'prop-types'

import LinkIcon from './link.svg'
import * as style from './heading.module.css'

export function createHeading(HeadingType) {
  const Heading = ({ children }) => {
    const [anchor, ...title] = children
    return (
      // The id is on the heading itself (offset below the fixed header with
      // scroll-margin-top) so Pagefind can link search results to it
      <HeadingType
        id={anchor.props.href.replace('#', '')}
        className={style.heading}
      >
        <a data-anchor href={anchor.props.href}>
          <LinkIcon />
        </a>
        {title}
      </HeadingType>
    )
  }

  Heading.propTypes = {
    children: PropTypes.node.isRequired,
  }

  return Heading
}
