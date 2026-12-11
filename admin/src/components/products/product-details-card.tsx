'use client'

import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthFetch } from '@/hooks/use-auth-fetch'
import { ActionIcon } from '@/components/ui/action-icon'
import { SelectField } from '@/components/ui/select-field'
import { StatusPill } from '@/components/ui/status-pill'
import { cn } from '@/lib/utils'
import { btnPrimaryCls, btnSecondaryCls, fieldCls, labelCls } from '@/lib/ui-classes'
import type { LineOfBusiness, Product, Provider } from '@/types/admin/catalog'

type Props = {
  product: Product
  providers: Provider[]
  lobs: LineOfBusiness[]
}

export function ProductDetailsCard({ product, providers, lobs }: Props) {
  const authFetch = useAuthFetch()
  const queryClient = useQueryClient()

  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: product.name,
    carrier_product_code: product.carrier_product_code ?? '',
    provider_id: product.provider_id,
    lob_id: product.lob_id ?? 0,
    status: product.status === 'inactive' ? 'inactive' : 'active',
    description: product.description ?? '',
  })

  function openEditor() {
    setForm({
      name: product.name,
      carrier_product_code: product.carrier_product_code ?? '',
      provider_id: product.provider_id,
      lob_id: product.lob_id ?? 0,
      status: product.status === 'inactive' ? 'inactive' : 'active',
      description: product.description ?? '',
    })
    setEditing(true)
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) {
      toast.error('Product name is required')
      return
    }
    if (!form.carrier_product_code.trim()) {
      toast.error('Carrier product code is required')
      return
    }
    if (!form.provider_id || !form.lob_id) {
      toast.error('Select a provider and a line of business')
      return
    }

    // Send only changed fields per partial-update contract
    const payload: Record<string, string | number | null> = {}
    if (form.name.trim() !== product.name) payload.name = form.name.trim()
    if (form.carrier_product_code.trim() !== (product.carrier_product_code ?? '')) {
      payload.carrier_product_code = form.carrier_product_code.trim()
    }
    if (form.provider_id !== product.provider_id) payload.provider_id = form.provider_id
    if (form.lob_id !== (product.lob_id ?? 0)) payload.lob_id = form.lob_id
    if (form.status !== product.status) payload.status = form.status
    const trimmedDesc = form.description.trim()
    if (trimmedDesc !== (product.description ?? '')) {
      payload.description = trimmedDesc || null
    }

    if (Object.keys(payload).length === 0) {
      setEditing(false)
      return
    }

    setSaving(true)
    try {
      const res = await authFetch(`/api/admin/products/${product.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message ?? 'Failed to update product')
      }
      toast.success('Product details updated')
      setEditing(false)
      queryClient.invalidateQueries({ queryKey: ['admin-product', String(product.id)] })
      queryClient.invalidateQueries({ queryKey: ['admin-products'] })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update product')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      aria-labelledby="product-details-title"
      className="rounded-lg border border-[var(--border)] bg-white dark:bg-[var(--card)]"
    >
      <div className="flex min-h-[76px] items-center justify-between gap-4 border-b border-[var(--border)] px-5 py-4 sm:px-7">
        <h2
          id="product-details-title"
          className="text-xl font-semibold leading-6 text-[#006838] dark:text-[#d0e3c8]"
        >
          Product details
        </h2>
        {!editing && (
          <ActionIcon
            label="Edit product details"
            hint="Edit product details"
            onClick={openEditor}
          >
            <Pencil aria-hidden="true" />
          </ActionIcon>
        )}
      </div>

      {!editing ? (
        <dl className="grid gap-5 px-5 py-5 sm:grid-cols-2 sm:px-7 lg:grid-cols-4">
          <div>
            <dt className="text-sm text-[var(--text-sub)]">Carrier product code</dt>
            <dd className="mt-1.5 text-base font-medium text-[var(--text-main)]">
              {product.carrier_product_code ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--text-sub)]">Provider</dt>
            <dd className="mt-1.5 text-base font-medium text-[var(--text-main)]">
              {product.provider?.name ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--text-sub)]">Line of business</dt>
            <dd className="mt-1.5 text-base font-medium text-[var(--text-main)]">
              {product.line_of_business?.name ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-[var(--text-sub)]">Status</dt>
            <dd className="mt-1.5">
              <StatusPill status={product.status} />
            </dd>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <dt className="text-sm text-[var(--text-sub)]">Description</dt>
            <dd className="mt-1.5 text-base text-[var(--text-main)]">
              {product.description || '—'}
            </dd>
          </div>
        </dl>
      ) : (
        <form
          id="product-details-editor"
          onSubmit={handleSave}
          className="space-y-5 px-5 py-5 sm:px-7"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="profile-product-name" className={labelCls}>
                Product name
              </label>
              <input
                id="profile-product-name"
                className={fieldCls}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Travel Protection"
                required
              />
            </div>

            <div>
              <label htmlFor="profile-product-code" className={labelCls}>
                Carrier product code
              </label>
              <input
                id="profile-product-code"
                className={fieldCls}
                value={form.carrier_product_code}
                onChange={(e) =>
                  setForm({ ...form, carrier_product_code: e.target.value })
                }
                placeholder="e.g. TRAVEL-001"
                required
              />
            </div>

            <div>
              <label htmlFor="profile-product-provider" className={labelCls}>
                Provider
              </label>
              <SelectField
                id="profile-product-provider"
                value={form.provider_id}
                onChange={(e) =>
                  setForm({ ...form, provider_id: Number(e.target.value) })
                }
                required
              >
                <option value={0} disabled>
                  Choose a provider
                </option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </SelectField>
            </div>

            <div>
              <label htmlFor="profile-product-lob" className={labelCls}>
                Line of business
              </label>
              <SelectField
                id="profile-product-lob"
                value={form.lob_id}
                onChange={(e) =>
                  setForm({ ...form, lob_id: Number(e.target.value) })
                }
                required
              >
                <option value={0} disabled>
                  Choose a line of business
                </option>
                {lobs.map((lob) => (
                  <option key={lob.id} value={lob.id}>
                    {lob.name}
                  </option>
                ))}
              </SelectField>
            </div>

            <div>
              <label htmlFor="profile-product-status" className={labelCls}>
                Status
              </label>
              <SelectField
                id="profile-product-status"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </SelectField>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="profile-product-description" className={labelCls}>
                Description
              </label>
              <textarea
                id="profile-product-description"
                rows={3}
                className={cn(fieldCls, 'min-h-24')}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Briefly describe the product"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              className={btnSecondaryCls}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={btnPrimaryCls}>
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
