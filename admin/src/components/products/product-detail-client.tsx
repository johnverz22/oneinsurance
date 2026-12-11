'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft } from 'lucide-react'
import { useAuthFetch } from '@/hooks/use-auth-fetch'
import { useHasHydrated, useIsAuthenticated } from '@/store/admin-auth-store'
import { PortalContentHeader } from '@/components/layout/portal-content-header'
import { ProductDetailsCard } from './product-details-card'
import { ProductCommissionCard } from './product-commission-card'
import type { LineOfBusiness, Product, Provider } from '@/types/admin/catalog'

export function ProductDetailClient({ id }: { id: string }) {
  const authFetch = useAuthFetch()
  const hasHydrated = useHasHydrated()
  const isAuthenticated = useIsAuthenticated()
  const enabled = hasHydrated && isAuthenticated

  const {
    data: product,
    isLoading,
    isError,
  } = useQuery<Product>({
    queryKey: ['admin-product', id],
    queryFn: async () => {
      const res = await authFetch(`/api/admin/products/${id}`)
      if (!res.ok) throw new Error('Failed to load product')
      const json = await res.json()
      return (json?.data ?? json) as Product
    },
    enabled,
  })

  const { data: providers = [] } = useQuery<Provider[]>({
    queryKey: ['admin-providers'],
    queryFn: async () => {
      const res = await authFetch('/api/admin/providers?page=1&per_page=100')
      if (!res.ok) throw new Error('Failed to load providers')
      const json = await res.json()
      return (json?.data?.data ?? json?.data ?? []) as Provider[]
    },
    enabled,
  })

  const { data: activeLobs = [] } = useQuery<LineOfBusiness[]>({
    queryKey: ['admin-lobs', 'active-options'],
    queryFn: async () => {
      const res = await authFetch('/api/admin/lobs?page=1&per_page=100&status=active')
      if (!res.ok) throw new Error('Failed to load lines of business')
      const json = await res.json()
      return (json?.data?.data ?? []) as LineOfBusiness[]
    },
    enabled,
  })

  return (
    <>
      <Link href="/products" className="btn-tertiary -ms-3 mb-1 gap-2">
        <ArrowLeft className="size-4" aria-hidden="true" />
        Back to products
      </Link>

      <PortalContentHeader
        title={
          product ? (
            product.name
          ) : isLoading ? (
            <span
              aria-hidden="true"
              className="skeleton inline-block h-8 w-56 align-middle"
            />
          ) : (
            'Product profile'
          )
        }
      />

      {isLoading && (
        <div className="mt-6 space-y-5" aria-busy="true">
          <div className="h-52 rounded-lg border border-[var(--border)] bg-white p-6 dark:bg-[var(--card)]">
            <div className="skeleton h-6 w-40" />
            <div className="mt-6 grid gap-4 sm:grid-cols-4">
              <div className="skeleton h-10" />
              <div className="skeleton h-10" />
              <div className="skeleton h-10" />
              <div className="skeleton h-10" />
            </div>
          </div>
          <div className="h-80 rounded-lg border border-[var(--border)] bg-white p-6 dark:bg-[var(--card)]">
            <div className="skeleton h-6 w-36" />
            <div className="mt-6 skeleton h-48" />
          </div>
        </div>
      )}

      {isError && (
        <div className="mt-6 rounded-lg border border-[var(--border)] bg-white p-8 text-center dark:bg-[var(--card)]">
          <p className="text-base font-medium text-[var(--text-main)]">
            Could not load this product.
          </p>
          <p className="mt-1 text-sm text-[var(--text-sub)]">
            It may have been removed or you may not have access.
          </p>
          <Link href="/products" className="btn-secondary mt-4 inline-flex">
            Return to products
          </Link>
        </div>
      )}

      {product && (
        <div className="mt-6 space-y-5">
          <ProductDetailsCard
            product={product}
            providers={providers}
            lobs={activeLobs}
          />
          <ProductCommissionCard product={product} />
        </div>
      )}
    </>
  )
}
