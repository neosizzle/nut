import type { Metadata } from 'next'
import Nav from '@/components/Nav'

export const metadata: Metadata = {
  title: 'NUT app',
}

export default function AppLayout({ children }: LayoutProps<'/app'>) {
  return (
    <>
      <Nav variant="app" />
      {children}
    </>
  )
}
