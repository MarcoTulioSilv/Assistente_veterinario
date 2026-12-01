export const metadata = { title: 'Sem conexão — Quíron Equine' };

export default function OfflinePage(): React.ReactElement {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-2xl font-semibold text-text-primary">Sem conexão</h1>
      <p className="max-w-md text-text-muted">
        Você está offline. As fichas já carregadas continuam disponíveis para consulta — novos
        registros serão sincronizados assim que a conexão voltar.
      </p>
      <a href="/" className="rounded bg-brand-dark px-4 py-2 text-brand-light">
        Tentar novamente
      </a>
    </main>
  );
}
