import { Shop, shopMetadata } from '../shop'
export const generateMetadata = () => shopMetadata('ar')
export default function ArabicHomePage() {
  return <Shop lang="ar" />
}
