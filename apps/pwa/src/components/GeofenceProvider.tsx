'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { Button, Modal } from '@/components/ui';
import { useGeofenceWatcher } from '@/hooks/useGeofenceWatcher';

interface GeofenceContextValue {
  active: boolean;
  setActive: (value: boolean) => void;
}

const GeofenceContext = createContext<GeofenceContextValue | null>(null);

/** Usado pela tela de Configurações pra ligar/desligar sem duplicar o watcher. */
export function useGeofenceToggle(): GeofenceContextValue {
  const ctx = useContext(GeofenceContext);
  if (!ctx) throw new Error('useGeofenceToggle precisa estar dentro de <GeofenceProvider>');
  return ctx;
}

/**
 * Monta o geofence uma vez por sessão (review da #66, item 3) -- antes vivia
 * no AppHeader, que cada tela renderiza de novo, reiniciando o
 * watchPosition e o intervalo de 15 min a cada navegação.
 */
export function GeofenceProvider({ children }: { children: ReactNode }): React.ReactElement {
  const geofence = useGeofenceWatcher();

  return (
    <GeofenceContext.Provider value={{ active: geofence.active, setActive: geofence.setActive }}>
      {children}
      <Modal
        open={geofence.askingConsent}
        onClose={geofence.postpone}
        title="Avisar quando você estiver perto de uma propriedade?"
      >
        <p className="text-sm text-text-muted">
          Com a localização ativada, a QuironEqui pode avisar quando você passar perto de uma
          propriedade com atendimento pendente ou sem visita há muito tempo. A posição do seu
          aparelho nunca é enviada ao servidor — só o aviso, quando você já está no local.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={geofence.postpone}>
            Agora não
          </Button>
          <Button type="button" size="sm" onClick={geofence.accept}>
            Ativar
          </Button>
        </div>
      </Modal>
    </GeofenceContext.Provider>
  );
}
