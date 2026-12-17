import React from 'react'
import PropTypes from 'prop-types'

import LinkIcon from './link.svg'
import * as style from './heading.module.css'

export function createHeading(HeadingType) {
  const Heading = ({ children }) => {
    const [anchor, ...title] = children
    // The id is on the heading itself so Pagefind can link search results to it
    return (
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
