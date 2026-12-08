'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { GEOFENCE_LIMITS, type TenantProfile } from '@quironequine/shared-types';
import { Button, Input, Spinner, useToast } from '@/components/ui';
import { AppHeader } from '@/components/AppHeader';
import { api, ApiClientError, hasSession } from '@/lib/api';
import { useGeofenceToggle } from '@/components/GeofenceProvider';

type FieldErrors = Partial<Record<'radiusMeters' | 'noVisitDays', string>>;

export default function SettingsPage(): React.ReactElement | null {
  const router = useRouter();
  const { toast } = useToast();
  const geofenceToggle = useGeofenceToggle();

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<TenantProfile | null>(null);
  const [radiusMeters, setRadiusMeters] = useState('');
  const [noVisitDays, setNoVisitDays] = useState('');
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!hasSession()) {
      router.replace('/login');
      return;
    }

    let cancelled = false;
    api.tenants
      .getMe()
      .then(async (data) => {
        if (cancelled) return;
        setProfile(data);
        if (data.plan === 'plus') {
          const settings = await api.geofence.getSettings();
          if (cancelled) return;
          setRadiusMeters(String(settings.radiusMeters));
          setNoVisitDays(String(settings.noVisitDays));
        }
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        toast({ title: 'Falha ao carregar configurações', variant: 'error' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [router]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();

    const errors: FieldErrors = {};
    const radius = Number(radiusMeters);
    const days = Number(noVisitDays);
    if (!Number.isInteger(radius) || radius < GEOFENCE_LIMITS.minRadiusMeters || radius > GEOFENCE_LIMITS.maxRadiusMeters) {
      errors.radiusMeters = `Use de ${GEOFENCE_LIMITS.minRadiusMeters} a ${GEOFENCE_LIMITS.maxRadiusMeters} metros`;
    }
    if (!Number.isInteger(days) || days < GEOFENCE_LIMITS.minNoVisitDays || days > GEOFENCE_LIMITS.maxNoVisitDays) {
      errors.noVisitDays = `Use de ${GEOFENCE_LIMITS.minNoVisitDays} a ${GEOFENCE_LIMITS.maxNoVisitDays} dias`;
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);
    try {
      await api.geofence.updateSettings({ radiusMeters: radius, noVisitDays: days });
      toast({ title: 'Configurações salvas', variant: 'success' });
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.body.message : 'Não foi possível conectar ao servidor';
      toast({ title: 'Falha ao salvar', description: message, variant: 'error' });
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-surface-alt">
        <Spinner size="lg" />
      </main>
    );
  }

  return (
    <>
      <AppHeader />
      <main className="min-h-screen bg-surface-alt p-4 py-10">
        <div className="mx-auto w-full max-w-sm">
          <h1 className="mb-6 text-xl font-bold text-primary-800">Configurações</h1>

          <div className="rounded-lg border border-border bg-surface p-6 shadow-card">
            <h2 className="mb-1 text-sm font-semibold text-text-primary">
              Avisos de proximidade (geofence)
            </h2>
            <p className="mb-4 text-sm text-text-muted">
              Avisa o veterinário quando o aparelho passa perto de uma propriedade com
              atendimento pendente ou sem visita há muito tempo.
            </p>

            {profile?.plan !== 'plus' ? (
              <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">
                Disponível apenas no Plano Plus. Fale com o suporte para fazer o upgrade.
              </p>
            ) : (
              <>
                <label className="mb-4 flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-text-primary">
                    Avisos de proximidade neste aparelho
                  </span>
                  <input
                    type="checkbox"
                    checked={geofenceToggle.active}
                    onChange={(e) => geofenceToggle.setActive(e.target.checked)}
                    className="h-5 w-9 cursor-pointer appearance-none rounded-full bg-border transition-colors checked:bg-brand-dark"
                  />
                </label>
                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
                  <Input
                    label="Raio do geofence (m)"
                    type="number"
                    min={GEOFENCE_LIMITS.minRadiusMeters}
                    max={GEOFENCE_LIMITS.maxRadiusMeters}
                    value={radiusMeters}
                    onChange={(e) => setRadiusMeters(e.target.value)}
                    error={fieldErrors.radiusMeters}
                  />
                  <Input
                    label="Avisar propriedade sem visita há (dias)"
                    type="number"
                    min={GEOFENCE_LIMITS.minNoVisitDays}
                    max={GEOFENCE_LIMITS.maxNoVisitDays}
                    value={noVisitDays}
                    onChange={(e) => setNoVisitDays(e.target.value)}
                    error={fieldErrors.noVisitDays}
                  />
                  <Button type="submit" loading={submitting} className="mt-2 w-full">
                    {submitting ? 'Salvando' : 'Salvar'}
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
