import { Shop, shopMetadata } from './shop'
export const generateMetadata = () => shopMetadata('en')
export default function HomePage() {
  return <Shop lang="en" />
}
