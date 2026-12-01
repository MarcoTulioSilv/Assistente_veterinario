'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import type { Owner } from '@quironequine/shared-types';
import { Spinner, useToast } from '@/components/ui';
import { api, ApiClientError, hasSession } from '@/lib/api';
import { PropertyForm } from '../PropertyForm';
import type { PropertyFormValues } from '../schema';

// O mapa ativo (Leaflet ou Google, ver map-config.ts) mexe em `window`
// direto -- só pode existir no client.
const LocationPicker = dynamic(
  () => import('../map-config').then((m) => m.ActiveLocationPicker),
  { ssr: false, loading: () => <div className="h-56 animate-pulse rounded-md bg-brand-light" /> },
);

/** Converte '' (placeholder de "não preenchido" no formulário) para undefined. */
function toCreateDto(values: PropertyFormValues, ownerIds: string[], coords: { latitude: number; longitude: number } | null) {
  return {
    name: values.name,
    address: values.address || undefined,
    city: values.city || undefined,
    state: values.state || undefined,
    zipCode: values.zipCode || undefined,
    latitude: coords?.latitude,
    longitude: coords?.longitude,
    ownerIds: ownerIds.length > 0 ? ownerIds : undefined,
  };
}

export default function NewPropertyPage(): React.ReactElement {
  const router = useRouter();
  const { toast } = useToast();
  const [ready, setReady] = useState(false);
  const [owners, setOwners] = useState<Owner[]>([]);
  const [ownerIds, setOwnerIds] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [zipCodeForMap, setZipCodeForMap] = useState('');
  const [zipCodeError, setZipCodeError] = useState<string | null>(null);

  useEffect(() => {
    if (!hasSession()) {
      router.replace('/login');
      return;
    }
    setReady(true);
    api.owners
      .list({ status: 'all', limit: 100 })
      .then((result) => setOwners(result.data))
      .catch(() => undefined); // lista de vínculo é auxiliar — falha aqui não impede o cadastro
  }, [router]);

  function toggleOwner(id: string): void {
    setOwnerIds((current) => (current.includes(id) ? current.filter((o) => o !== id) : [...current, id]));
  }

  async function handleSubmit(values: PropertyFormValues): Promise<void> {
    try {
      const property = await api.properties.create(toCreateDto(values, ownerIds, coords));
      toast({ title: 'Propriedade cadastrada', variant: 'success' });
      router.push(`/properties/${property.id}`);
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.body.message : 'Não foi possível conectar ao servidor';
      toast({ title: 'Falha ao cadastrar', description: message, variant: 'error' });
    }
  }

  if (!ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-alt">
        <Spinner size="lg" />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen items-start justify-center bg-surface-alt p-4 py-10">
      <div className="w-full max-w-sm rounded-lg border border-border bg-surface p-8 shadow-card">
        <div className="mb-6">
          <Link href="/properties" className="text-sm text-primary-700 hover:underline">
            &larr; Propriedades
          </Link>
          <h1 className="mt-2 text-xl font-bold text-primary-800">Nova propriedade</h1>
        </div>
        <PropertyForm
          onSubmit={handleSubmit}
          submitLabel="Cadastrar"
          submittingLabel="Cadastrando"
          onZipCodeChange={setZipCodeForMap}
          zipCodeError={zipCodeError}
        >
          <LocationPicker
            value={coords}
            onChange={(next) => {
              setCoords(next);
              setZipCodeError(null);
            }}
            zipCode={zipCodeForMap}
            onZipCodeError={setZipCodeError}
          />
          {owners.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-text-primary">Proprietários vinculados</span>
              <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto rounded-md border border-border p-2.5">
                {owners.map((owner) => (
                  <label key={owner.id} className="flex items-center gap-2 text-sm text-text-primary">
                    <input
                      type="checkbox"
                      checked={ownerIds.includes(owner.id)}
                      onChange={() => toggleOwner(owner.id)}
                      className="h-4 w-4 rounded border-border text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-500"
                    />
                    {owner.fullName}
                  </label>
                ))}
              </div>
              <span className="text-sm text-text-muted">
                Só pode ser definido na criação — não dá pra alterar depois.
              </span>
            </div>
          )}
        </PropertyForm>
      </div>
    </main>
  );
}
