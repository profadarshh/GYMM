import type { ReactNode } from 'react'

type Props = { name: string; size?: number; className?: string }

const paths: Record<string, ReactNode> = {
  Home: <><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-6h6v6"/></>,
  LayoutGrid: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></>,
  UsersRound: <><path d="M18 21a8 8 0 0 0-16 0"/><circle cx="10" cy="8" r="5"/><path d="M22 20c0-3.4-2-6.5-4-8"/></>,
  CalendarCheck: <><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M8 2v4m8-4v4M3 10h18m-9 6 2 2 4-4"/></>,
  CreditCard: <><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/></>,
  QrCode: <><rect x="3" y="3" width="6" height="6"/><rect x="15" y="3" width="6" height="6"/><rect x="3" y="15" width="6" height="6"/><path d="M15 15h3v3h3v3h-6v-6m0-6h.01M12 12h.01"/></>,
  ChartNoAxesColumn: <><path d="M5 21v-6m7 6V3m7 18V9"/></>,
  Bell: <><path d="M3 16h18l-2-3V8a7 7 0 0 0-14 0v5z"/><path d="M10 20h4"/></>,
  History: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5m4-1v5l4 2"/></>,
  Settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 1.7-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.1h-2.4v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.7-1.7.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H4.7v-2.4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L6 7l1.7-1.7.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V4h2.4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L18 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1v2.4h-.1a1.7 1.7 0 0 0-1.6 1z"/></>,
  UserRound: <><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></>,
  Plus: <><path d="M12 5v14M5 12h14"/></>,
  Menu: <><path d="M4 5h16M4 12h16M4 19h16"/></>,
  Moon: <path d="M20.5 12.5A9 9 0 1 1 11.5 3a7 7 0 0 0 9 9.5z"/>,
  Sun: <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/></>,
  LogOut: <><path d="m16 17 5-5-5-5m5 5H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/></>,
  MoreHorizontal: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  Search: <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></>,
  Download: <><path d="M12 3v12m-5-5 5 5 5-5M5 21h14"/></>,
  Pencil: <><path d="m4 20 4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10zM14 7l3 3"/></>,
  Check: <path d="m5 12 4 4L19 6"/>,
  X: <path d="m6 6 12 12m0-12L6 18"/>,
  ScanLine: <><path d="M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/></>,
  LockKeyhole: <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></>,
  Mail: <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 9 6 11-6"/></>,
  Info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
  Dumbbell: <><path d="M6 5v14m12-14v14M3 8v8m18-8v8M6 12h12M3 10h3m12 0h3M3 14h3m12 0h3"/></>,
  BadgeCheck: <><path d="m9 12 2 2 4-4"/><path d="M12 3 14 4l2-.2 1.2 1.6 1.8.7.2 2 1.1 1.6-.8 1.8.2 2-1.6 1.2-.7 1.8-2 .2-1.6 1.1-1.8-.8-2 .2-1.2-1.6-1.8-.7-.2-2L3 12l.8-1.8-.2-2 1.6-1.2.7-1.8 2-.2L9.5 4z"/></>,
  Clock3: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  ChevronRight: <path d="m9 18 6-6-6-6"/>,
  ChevronDown: <path d="m6 9 6 6 6-6"/>,
  RefreshCw: <><path d="M3 12a9 9 0 0 1 15-6l3 2m0-5v5h-5M21 12a9 9 0 0 1-15 6l-3-2m0 5v-5h5"/></>,
  FileText: <><path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h5M9 12h6m-6 4h6"/></>,
  Megaphone: <><path d="M3 11v2h4l11 4V7L7 11z"/><path d="M7 13l2 6"/></>,
}

export function Icon({ name, size = 20, className }: Props) {
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name] || paths.Info}</svg>
}
