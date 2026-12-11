import type { Metadata } from 'next'
import { ProductDetailClient } from '@/components/products/product-detail-client'

export const metadata: Metadata = {
  title: 'Product profile — One Insurance Admin Portal',
}

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  return <ProductDetailClient id={id} />
}
