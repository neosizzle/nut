import StaticBoot from '@/components/static/StaticBoot'
import RootLayout from './layout'

export { metadata } from './layout'

/** Static build only: the root layout, plus the in-browser API and its banner. */
export default function StaticRootLayout(props: LayoutProps<'/'>) {
  return (
    <RootLayout {...props}>
      <StaticBoot />
      {props.children}
    </RootLayout>
  )
}
