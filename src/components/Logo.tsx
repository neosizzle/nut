export default function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f6b65b" />
          <stop offset="1" stopColor="#ff7a5c" />
        </linearGradient>
      </defs>
      <path d="M16 3c6.5 0 11 4.6 11 11.2C27 22.6 21.4 29 16 29S5 22.6 5 14.2C5 7.6 9.5 3 16 3z" fill="url(#logo-g)" />
      <path d="M16 9v15M16 14l-4.5-3.5M16 18l4.5-3.5" stroke="#1a0f05" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  )
}
