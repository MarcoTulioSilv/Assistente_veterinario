'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { Animal, Pagination } from '@quironequine/shared-types';
import { Button, EmptyState, Input, Skeleton, useToast } from '@/components/ui';
import { AppHeader } from '@/components/AppHeader';
import { cn } from '@/lib/cn';
import { api, ApiClientError, hasSession } from '@/lib/api';

type StatusFilter = 'active' | 'pending' | 'all';

const STATUS_TABS: { value: StatusFilter; label: string }[] = [
  { value: 'active', label: 'Ativos' },
  { value: 'pending', label: 'Pendentes' },
  { value: 'all', label: 'Todos' },
];

export default function AnimalsPage(): React.ReactElement {
  const router = useRouter();
  const { toast } = useToast();

  const [loading, setLoading] = useState(true);
  const [animals, setAnimals] = useState<Animal[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('active');
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!hasSession()) router.replace('/login');
  }, [router]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!hasSession()) return;

    let cancelled = false;
    setLoading(true);
    api.animals
      .list({ page, search: search || undefined, status })
      .then((result) => {
        if (cancelled) return;
        setAnimals(result.data);
        setPagination(result.pagination);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiClientError && err.status === 401) {
          router.replace('/login');
          return;
        }
        toast({ title: 'Falha ao carregar animais', variant: 'error' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, status]);

  return (
    <>
      <AppHeader />
      <main className="min-h-screen bg-surface-alt p-4 py-10">
        <div className="mx-auto w-full max-w-2xl">
          <div className="mb-6 flex items-center justify-between">
            <h1 className="text-xl font-bold text-primary-800">Animais</h1>
            <Button onClick={() => router.push('/animals/new')}>Novo animal</Button>
          </div>

          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Input
              label="Buscar"
              placeholder="Nome do animal"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="sm:max-w-xs"
            />
            <div className="flex gap-2">
              {STATUS_TABS.map((tab) => (
                <Button
                  key={tab.value}
                  type="button"
                  size="sm"
                  variant={status === tab.value ? 'primary' : 'outline'}
                  onClick={() => {
                    setStatus(tab.value);
                    setPage(1);
                  }}
                >
                  {tab.label}
                </Button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="rounded-lg border border-border bg-surface p-4 shadow-card">
              <Skeleton lines={5} />
            </div>
          ) : animals.length === 0 ? (
            <EmptyState
              title={`Nenhum animal encontrado${search ? ` para "${search}"` : ''}`}
              action={<Button onClick={() => router.push('/animals/new')}>Novo animal</Button>}
            />
          ) : (
            <div className="rounded-lg border border-border bg-surface shadow-card">
              <ul>
                {animals.map((animal, index) => (
                  <li key={animal.id} className={cn(index > 0 && 'border-t border-border')}>
                    <Link
                      href={`/animals/${animal.id}`}
                      className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-500"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text-primary">{animal.name}</p>
                        <p className="truncate text-sm text-text-muted">
                          {animal.breed || animal.species}
                          {animal.sex ? ` · ${animal.sex === 'male' ? 'Macho' : 'Fêmea'}` : ''}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium',
                          animal.status === 'active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800',
                        )}
                      >
                        {animal.status === 'active' ? 'Ativo' : 'Pendente'}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-4 flex items-center justify-between text-sm text-text-muted">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </Button>
              <span>
                Página {pagination.page} de {pagination.totalPages} ({pagination.total} no total)
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </Button>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
