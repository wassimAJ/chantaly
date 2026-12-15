import { Shop, shopMetadata } from '../../shop'
export async function generateMetadata({ params }) {
  return shopMetadata('en', (await params).id)
}
export default async function ProductPage({ params }) {
  return <Shop lang="en" id={(await params).id} />
}
