import Link from 'next/link'
import { notFound } from 'next/navigation'

import { prisma } from '@/lib/prisma'
import { requireAdmin } from '@/lib/admin'

import { DeleteMediaButton, MediaUploader } from '../../../_components/MediaUploader'
import { TD, TH } from '../../../_components/ListControls'

export const dynamic = 'force-dynamic'

export default async function AdminVehicleMediaPage({ params }: { params: { id: string } }) {
  await requireAdmin()
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: params.id },
    select: {
      id: true, make: true, model: true, year: true, slug: true,
      media: { orderBy: [{ type: 'asc' }, { sortOrder: 'asc' }], select: { id: true, type: true, storageKey: true, isPro: true, createdAt: true } },
    },
  })
  if (!vehicle) notFound()
  const title = `${vehicle.year} ${vehicle.make} ${vehicle.model}`

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin/vehicles" className="text-sm text-gray-400 hover:underline">← Vehicles</Link>
        <h2 className="mt-1 text-2xl font-bold">Media — {title}</h2>
        <p className="mt-1 text-sm text-gray-400">
          Exterior and interior photos show first in the <Link href={`/vehicles/${vehicle.slug}`} className="underline">vehicle page</Link> gallery,
          before the stock renders. Pro-only files are hidden from free users.
        </p>
      </div>

      <MediaUploader vehicleId={vehicle.id} />

      <div className="overflow-x-auto rounded-xl border border-gray-800">
        <table className="w-full text-sm">
          <thead className="bg-gray-900 text-gray-400">
            <tr>
              <th className={TH}>Type</th>
              <th className={TH}>File</th>
              <th className={TH}>Access</th>
              <th className={TH}>Added</th>
              <th className={TH} />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {vehicle.media.length === 0 && (
              <tr className="bg-gray-950"><td className={`${TD} text-gray-500`} colSpan={5}>No uploads yet.</td></tr>
            )}
            {vehicle.media.map((m) => (
              <tr key={m.id} className="bg-gray-950">
                <td className={TD}>{m.type}</td>
                <td className={`${TD} font-mono text-xs text-gray-400`}>{m.storageKey.split('/').at(-1)}</td>
                <td className={TD}>{m.isPro ? 'Pro' : 'Everyone'}</td>
                <td className={TD}>{m.createdAt.toISOString().slice(0, 10)}</td>
                <td className={`${TD} text-right`}><DeleteMediaButton mediaId={m.id} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}