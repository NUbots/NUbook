import React, { useEffect, useRef } from 'react'
import { withPrefix } from 'gatsby'

import { CHIPS } from './k1-parts'
import * as style from './k1-viewer.module.css'

// Interactive 3D model of the Booster K1, built from Booster's open meshes and URDF.
// three.js is loaded on demand so it only ships with pages that use this component.
const K1Viewer = () => {
  const rootRef = useRef(null)

  useEffect(() => {
    let api = null
    let cancelled = false
    const root = rootRef.current
    import('three')
      .then((THREE) =>
        import('./k1-scene').then(({ createK1Scene }) => [THREE, createK1Scene])
      )
      .then(([THREE, createK1Scene]) => {
        if (cancelled) return
        api = createK1Scene(THREE, root, withPrefix('/k1/meshes.json'))
      })
      .catch(() => {
        const loading = root.querySelector('[data-k1="loading"]')
        if (loading) loading.textContent = 'The 3D viewer could not load.'
      })
    return () => {
      cancelled = true
      if (api) api.destroy()
    }
  }, [])

  return (
    <div ref={rootRef} className={style.k1}>
      <div className={style.chips} role='group' aria-label='Look inside a part'>
        <span>Look inside:</span>
        {CHIPS.map(([id, label]) => (
          <button key={id} type='button' data-part={id} aria-pressed='false'>
            {label}
          </button>
        ))}
      </div>
      <div className={style.viewer} data-k1='viewer'>
        <div className={style.loading} data-k1='loading'>
          Loading robot…
        </div>
        <canvas
          className={style.canvas}
          data-k1='canvas'
          aria-label='Rotatable 3D model of the Booster K1 humanoid robot. Click a part for details.'
        />
        <div data-k1='callouts' />
        <div className={style.hint} data-k1='hint'>
          Drag to rotate · click a part to look inside
        </div>
        <div className={style.bar}>
          <div className={style.group} role='group' aria-label='Motion'>
            {['stand', 'walk', 'wave', 'kick'].map((m) => (
              <button
                key={m}
                type='button'
                data-pose={m}
                aria-pressed={m === 'stand'}
              >
                {m[0].toUpperCase() + m.slice(1)}
              </button>
            ))}
          </div>
          <div className={style.group} role='group' aria-label='View'>
            <button type='button' data-k1='spin' aria-pressed='true'>
              Spin
            </button>
            <button type='button' data-k1='joints' aria-pressed='false'>
              Joints
            </button>
            <button type='button' data-k1='zin' aria-label='Zoom in'>
              +
            </button>
            <button type='button' data-k1='zout' aria-label='Zoom out'>
              −
            </button>
            <button type='button' data-k1='reset'>
              Reset
            </button>
          </div>
        </div>
        <aside
          className={style.panel}
          data-k1='panel'
          hidden
          aria-live='polite'
        >
          <div className={style.panelHead}>
            <div>
              <span className={style.side} data-k1='pside' />
              <span className={style.title} data-k1='ptitle' />
            </div>
            <button type='button' data-k1='pclose' aria-label='Close details'>
              ✕
            </button>
          </div>
          <div className={style.body} data-k1='pbody' />
          <div className={style.nav}>
            <button type='button' data-k1='pprev'>
              ← Previous
            </button>
            <button type='button' data-k1='pnext'>
              Next →
            </button>
          </div>
        </aside>
      </div>
      <div className={style.credit}>
        Model from Booster Robotics&apos;{' '}
        <a href='https://github.com/BoosterRobotics/booster_assets'>
          booster_assets
        </a>{' '}
        (BSD 3-Clause, © 2025 BoosterRobotics;{' '}
        <a href={withPrefix('/k1/LICENSE.txt')}>licence</a>). Motions are
        animated for this page, not by Booster&apos;s controller.
      </div>
    </div>
  )
}

export default K1Viewer
