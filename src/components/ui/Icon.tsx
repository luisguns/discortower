import type { SVGProps } from 'react'

export type IconName =
  | 'audio'
  | 'back'
  | 'camera'
  | 'cameraOff'
  | 'chat'
  | 'check'
  | 'chevron'
  | 'collapse'
  | 'copy'
  | 'controls'
  | 'deafen'
  | 'expand'
  | 'eye'
  | 'eyeOff'
  | 'headphones'
  | 'image'
  | 'keyboard'
  | 'layout'
  | 'leave'
  | 'logout'
  | 'mic'
  | 'micOff'
  | 'more'
  | 'pip'
  | 'popout'
  | 'refresh'
  | 'screen'
  | 'send'
  | 'settings'
  | 'sidebar'
  | 'theater'
  | 'userPlus'
  | 'users'
  | 'warning'
  | 'volumeOff'
  | 'x'

interface IconProps extends SVGProps<SVGSVGElement> {
  name: IconName
}

const paths: Record<IconName, React.ReactNode> = {
  audio: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" />
      <path d="M18 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  back: <path d="m15 18-6-6 6-6" />,
  camera: (
    <>
      <path d="m16 10 4.6-2.7a.9.9 0 0 1 1.4.8v7.8a.9.9 0 0 1-1.4.8L16 14" />
      <rect width="13" height="12" x="3" y="6" rx="2" />
    </>
  ),
  cameraOff: (
    <>
      <path d="m16 10 4.6-2.7a.9.9 0 0 1 1.4.8v7.8a.9.9 0 0 1-.3.7" />
      <rect width="13" height="12" x="3" y="6" rx="2" />
      <path d="m3 3 18 18" />
    </>
  ),
  chat: (
    <>
      <path d="M21 15a4 4 0 0 1-4 4H8l-5 3v-6a4 4 0 0 1-1-2.7V7a4 4 0 0 1 4-4h11a4 4 0 0 1 4 4v8Z" />
      <path d="M7 9h10" />
      <path d="M7 13h6" />
    </>
  ),
  check: <path d="m5 12 4.2 4.2L19 6.5" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  collapse: (
    <>
      <path d="M9 3v6H3" />
      <path d="m3 9 6-6" />
      <path d="M15 3v6h6" />
      <path d="m21 9-6-6" />
      <path d="M9 21v-6H3" />
      <path d="m3 15 6 6" />
      <path d="M15 21v-6h6" />
      <path d="m21 15-6 6" />
    </>
  ),
  copy: (
    <>
      <rect width="11" height="11" x="9" y="9" rx="2" />
      <path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" />
    </>
  ),
  controls: (
    <>
      <path d="M4 6h10" />
      <path d="M18 6h2" />
      <circle cx="16" cy="6" r="2" />
      <path d="M4 12h2" />
      <path d="M10 12h10" />
      <circle cx="8" cy="12" r="2" />
      <path d="M4 18h7" />
      <path d="M15 18h5" />
      <circle cx="13" cy="18" r="2" />
    </>
  ),
  deafen: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <path d="M18 19c0 1.1-.9 2-2 2h-1v-7h3a2 2 0 0 1 2 2v1" />
      <path d="M6 14h3v7H8a2 2 0 0 1-2-2v-5Z" />
      <path d="m4 4 16 16" />
    </>
  ),
  expand: (
    <>
      <path d="M8 3H3v5" />
      <path d="m3 3 6 6" />
      <path d="M16 3h5v5" />
      <path d="m21 3-6 6" />
      <path d="M8 21H3v-5" />
      <path d="m3 21 6-6" />
      <path d="M16 21h5v-5" />
      <path d="m21 21-6-6" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M3 3l18 18" />
      <path d="M10.6 6.2A10.7 10.7 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-2.2 3" />
      <path d="M6.6 6.6C3.7 8.4 2 12 2 12s3.5 6 10 6c1 0 2-.2 2.8-.4" />
      <path d="M9.8 9.8A3 3 0 0 0 14.2 14.2" />
    </>
  ),
  headphones: (
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <path d="M18 19c0 1.1-.9 2-2 2h-1v-7h3a2 2 0 0 1 2 2v3Z" />
      <path d="M6 14h3v7H8a2 2 0 0 1-2-2v-5Z" />
    </>
  ),
  image: (
    <>
      <rect width="18" height="16" x="3" y="4" rx="2" />
      <circle cx="8.5" cy="9" r="1.5" />
      <path d="m21 15-5-5L5 20" />
    </>
  ),
  keyboard: (
    <>
      <rect width="20" height="15" x="2" y="5" rx="2" />
      <path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M10 13h.01M14 13h.01M18 13h.01M7 17h10" />
    </>
  ),
  layout: (
    <>
      <rect width="20" height="18" x="2" y="3" rx="2" />
      <path d="M2 10h20" />
      <path d="M9 10v11" />
    </>
  ),
  leave: (
    <path
      d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6 19.8 19.8 0 0 1-3.1-8.6A2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"
      transform="rotate(135 12 12)"
    />
  ),
  logout: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
  mic: (
    <>
      <rect width="8" height="13" x="8" y="3" rx="4" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
      <path d="M8 21h8" />
    </>
  ),
  micOff: (
    <>
      <path d="M9 9v2a3 3 0 0 0 5.1 2.1" />
      <path d="M15.9 10.4V7a4 4 0 0 0-7.6-1.7" />
      <path d="M5 11a7 7 0 0 0 11.9 5" />
      <path d="M19 11a7 7 0 0 1-.7 3.1" />
      <path d="M12 18v3" />
      <path d="M8 21h8" />
      <path d="m3 3 18 18" />
    </>
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
  pip: (
    <>
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <rect width="8" height="6" x="11" y="11" rx="1" />
    </>
  ),
  popout: (
    <>
      <rect width="18" height="15" x="3" y="5" rx="2" />
      <path d="M14 3h7v7" />
      <path d="m13 11 8-8" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 11a8 8 0 1 0-2.3 5.7" />
      <path d="M20 4v7h-7" />
    </>
  ),
  screen: (
    <>
      <rect width="18" height="13" x="3" y="4" rx="2" />
      <path d="M8 21h8" />
      <path d="M12 17v4" />
      <path d="m9 10 3-3 3 3" />
      <path d="M12 7v6" />
    </>
  ),
  send: (
    <>
      <path d="m22 2-7 20-4-9-9-4 20-7Z" />
      <path d="M22 2 11 13" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
    </>
  ),
  sidebar: (
    <>
      <rect width="18" height="16" x="3" y="4" rx="2" />
      <path d="M9 4v16" />
    </>
  ),
  theater: (
    <>
      <rect width="20" height="12" x="2" y="6" rx="2" />
      <path d="m7 10-2 2 2 2" />
      <path d="m17 10 2 2-2 2" />
    </>
  ),
  userPlus: (
    <>
      <path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="8.5" cy="7" r="4" />
      <path d="M19 8v6" />
      <path d="M22 11h-6" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.9" />
      <path d="M16 3.1a4 4 0 0 1 0 7.8" />
    </>
  ),
  warning: (
    <>
      <path d="m21 19-8.3-14.4a.8.8 0 0 0-1.4 0L3 19a.8.8 0 0 0 .7 1.2h16.6A.8.8 0 0 0 21 19Z" />
      <path d="M12 9v4" />
      <path d="M12 17h.01" />
    </>
  ),
  volumeOff: (
    <>
      <path d="M11 5 6 9H3v6h3l5 4V5Z" />
      <path d="m22 9-6 6" />
      <path d="m16 9 6 6" />
    </>
  ),
  x: (
    <>
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </>
  ),
}

export const Icon = ({ name, ...props }: IconProps) => (
  <svg
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeWidth="1.8"
    viewBox="0 0 24 24"
    {...props}
  >
    {paths[name]}
  </svg>
)
