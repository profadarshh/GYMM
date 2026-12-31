import { paths } from '../reference-icons'

export function Icon({
  name,
  size = 20,
  className = '',
}: {
  name: string
  size?: number
  className?: string
}) {
  return (
    <svg
      className={('icon ' + className).trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.Info}
    </svg>
  )
}

export function Brand({ name }: { name: string }) {
  const [first, last] = name.trim().split(/(\s+gym)$/i)
  return (
    <div className="brand">
      <svg className="mark" width="37" height="34" viewBox="0 0 46 41" fill="currentColor" aria-hidden="true">
        <path d="M0 38 18 4q1-2 4-2h8L11 38Zm16 0L32 8l14 30H35l-4-10-5 10Z" />
      </svg>
      <span>
        {first}
        {last && <em>{last}</em>}
      </span>
    </div>
  )
}
