import { Shop, shopMetadata } from '../../../shop'
export async function generateMetadata({ params }) {
  return shopMetadata('ar', (await params).id)
}
export default async function ArabicProductPage({ params }) {
  return <Shop lang="ar" id={(await params).id} />
}
