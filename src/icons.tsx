// 28-unit grid. The surrounding link or button supplies the accessible name.
const glyphs = {
  home: (
    <>
      <path d="M2 16.5h24M2 12.5Q5 10 7 5q7 12 14 0 2 5 5 7.5" />
      <path className="pier" d="M7 3.8v15M21 3.8v15" />
      <path d="M2 22q3-2 6 0t6 0 6 0 6 0" />
    </>
  ),
  schedule: (
    <>
      <rect className="surface" x="3.5" y="5" width="21" height="19.5" rx="4" />
      <path d="M9 3v4m10-4v4" />
      <path className="detail" d="M8.5 13.4 11 11.7V20m4-8.3h4.4l-3.1 3.4c4.8-.8 4.2 6.8-1.6 4.4" />
    </>
  ),
  rules: (
    <>
      <path
        className="surface"
        d="M14 7.5C10.6 5.3 7 4.8 2.5 5.3V21c4.8-.6 8.3 0 11.5 2.2 3.2-2.2 6.7-2.8 11.5-2.2V5.3c-4.5-.5-8.1 0-11.5 2.2Z"
      />
      <path className="detail" d="M14 8v14" />
      <path className="detail" d="M18 6.6v8l2-2 2 1V5.5" strokeWidth="1.7" />
    </>
  ),
  gallery: (
    <>
      <path
        className="surface"
        d="M6.5 7.5H9l1.7-3h6.6l1.7 3h2.5a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4h-15a4 4 0 0 1-4-4v-8a4 4 0 0 1 4-4Z"
      />
      <circle className="detail" cx="14" cy="15.2" r="4.6" />
      <path className="detail" d="M21.5 11h.1" />
    </>
  ),
  members: (
    <>
      <circle className="surface" cx="8.8" cy="8.2" r="3.9" />
      <circle className="surface" cx="19.2" cy="9" r="3.9" />
      <path className="surface" d="M2 23v-1.5a7 7 0 0 1 12-4.9 7 7 0 0 1 12 5.1V23Z" />
    </>
  ),
  share: (
    <path d="M9 12H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-3M14 17V3m-5.5 5.5L14 3l5.5 5.5" />
  ),
  heart: (
    <path
      className="surface"
      d="M14 24C10 21 2.5 16.2 2.5 10a6 6 0 0 1 11.5-2.3A6 6 0 0 1 25.5 10c0 6.2-7.5 11-11.5 14Z"
    />
  ),
  close: <path d="M6 6l16 16M22 6 6 22" />,
  check: <path strokeWidth="3" d="m4 14 6.5 7L24 7" />,
  left: <path d="m17.5 5.5-8.5 8.5 8.5 8.5" />,
  right: <path d="m10.5 5.5 8.5 8.5-8.5 8.5" />,
  down: <path d="m5.5 10.5 8.5 8.5 8.5-8.5" />,
}

export function Icon({
  name,
  size = 24,
  active = false,
}: {
  name: keyof typeof glyphs
  size?: number
  active?: boolean
}) {
  return (
    <svg
      aria-hidden="true"
      className={active ? 'icon selected' : 'icon'}
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth={size < 20 ? 2.4 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[name]}
    </svg>
  )
}
