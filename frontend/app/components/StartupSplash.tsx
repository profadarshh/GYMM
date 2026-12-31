'use client'
import { useEffect, useId, useRef } from 'react'
import { Brand, Icon } from './Icon'

function Barbell() {
  const id = useId()
  const fill = (name: string) => 'url(#' + id + name + ')'
  function ramp(name: string, stops: [number, string][], horizontal = false) {
    return (
      <linearGradient id={id + name} x1="0" y1="0" x2={horizontal ? 1 : 0} y2={horizontal ? 0 : 1}>
        {stops.map(([at, color]) => (
          <stop key={at} offset={at + '%'} stopColor={color} />
        ))}
      </linearGradient>
    )
  }
  function plate(k: number, x: number, w: number, h: number, color: string) {
    const y = 58 - h / 2
    return (
      <g className={'disc p' + k}>
        <rect x={x} y={y} height={h} width={w} rx="4" fill={fill(color)} stroke="#06080a" strokeWidth="1.1" />
        <rect x={x + 2.3} y={y + 2.2} width={w - 4.6} height={h - 4.4} rx="2.5" fill={fill('edge')} />
        <path d={'M' + (x + 3.3) + ' ' + (y + 6) + 'v' + (h - 12)} stroke="#fff" strokeOpacity=".3" />
        <path
          d={'M' + (x + w - 3) + ' ' + (y + 4) + 'v' + (h - 8)}
          stroke="#111"
          strokeOpacity=".52"
          strokeWidth=".9"
        />
      </g>
    )
  }
  const end = (
    <>
      <rect x="346" y="50" width="94" height="16" rx="2" fill={fill('steel')} stroke="#131414" />
      <rect x="350" y="51" width="86" height="14" fill={fill('notch')} />
      <rect x="432" y="50" width="3" height="16" fill="#252321" />
      <rect x="345" y="42" width="10" height="32" rx="2" fill={fill('steel')} stroke="#131414" />
      {plate(1, 355, 21, 108, 'gold')}
      {plate(2, 376, 18, 98, 'dark')}
      {plate(3, 394, 14, 70, 'gold')}
      <g className="disc p4">
        <rect x="408" y="40" width="11" height="36" rx="2" fill={fill('steel')} stroke="#000" />
        <rect x="410" y="40" width="2" height="36" fill="#252422" />
      </g>
    </>
  )
  return (
    <svg aria-hidden="true" className="barbell" viewBox="0 0 460 116">
      <defs>
        {ramp(
          'gold',
          [
            [0, '#99570a'],
            [9, '#ffd13f'],
            [38, '#ffdc44'],
            [71, '#f9b80a'],
            [91, '#ab6504'],
            [100, '#674008'],
          ],
          true,
        )}
        {ramp(
          'dark',
          [
            [0, '#161616'],
            [15, '#737479'],
            [28, '#37383a'],
            [65, '#1f2022'],
            [90, '#575759'],
            [100, '#131416'],
          ],
          true,
        )}
        {ramp('edge', [
          [0, '#ffffff69'],
          [9, '#ffffff37'],
          [27, '#ffffff00'],
          [64, '#00000000'],
          [90, '#00000061'],
          [100, '#14100a57'],
        ])}
        {ramp('steel', [
          [0, '#6a6966'],
          [11, '#d2d3d1'],
          [29, '#fff'],
          [38, '#ced0ce'],
          [58, '#646667'],
          [72, '#363739'],
          [88, '#8a8b8e'],
          [100, '#e0e1da'],
        ])}
        <pattern id={id + 'notch'} width="2" height="1" patternUnits="userSpaceOnUse">
          <path d="M0 0V1" stroke="#161619" opacity=".35" />
        </pattern>
        <pattern id={id + 'knurl'} width="3" height="3" patternUnits="userSpaceOnUse">
          <path d="M0 0L3 3M3 0L0 3" stroke="#232328" opacity=".7" strokeWidth=".6" />
        </pattern>
      </defs>
      <rect x="109" y="53.5" width="242" height="9" fill={fill('steel')} stroke="#222" />
      {[117, 142, 212, 269, 321].map((x, i) => (
        <rect key={x} x={x} y="54.1" width={[22, 48, 36, 48, 22][i]} height="7.8" fill={fill('knurl')} />
      ))}
      <g>{end}</g>
      <g transform="translate(460 0) scale(-1 1)">{end}</g>
    </svg>
  )
}

export function StartupSplash({ name, done }: { name: string; done: () => void }) {
  const cover = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const previous = document.activeElement
    cover.current?.focus({ preventScroll: true })
    document.body.classList.add('warming')
    const timer = setTimeout(done, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 2200)
    return () => {
      clearTimeout(timer)
      document.body.classList.remove('warming')
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [done])
  return (
    <div
      className="intro"
      role="dialog"
      aria-label={'Loading ' + name}
      aria-modal="true"
      ref={cover}
      tabIndex={-1}
      onClick={done}
      onKeyDown={(e) => {
        if (['Escape', 'Enter', ' '].includes(e.key)) done()
      }}
    >
      <div className="introCenter">
        <Brand name={name} />
        <div className="barMotion">
          <Barbell />
          <span aria-hidden="true" className="kilo">
            <b>20</b>
            <b>60</b>
            <b>90</b>
            <b>100</b>
            <em>KG</em>
          </span>
        </div>
      </div>
      <button className="skip" aria-label="Skip intro">
        Skip <Icon name="ChevronRight" size={17} />
      </button>
    </div>
  )
}
