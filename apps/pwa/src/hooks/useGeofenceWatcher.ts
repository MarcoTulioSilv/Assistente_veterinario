'use client';

import { useEffect, useRef, useState } from 'react';
import { api, hasSession } from '@/lib/api';
import {
  getGeofenceConsent,
  hasHitToday,
  haversineMeters,
  markHitToday,
  setGeofenceConsent,
} from '@/lib/geofence';

const REFRESH_MS = 15 * 60 * 1000;

interface TargetWithCoords {
  propertyId: string;
  lat: number;
  lng: number;
}

export interface GeofenceWatcherState {
  /** `true` enquanto o modal de permissão (explicação antes do prompt do navegador) deve aparecer. */
  askingConsent: boolean;
  accept: () => void;
  decline: () => void;
}

/**
 * Geofence com o app aberto (RF-AGD-005): só no Plano Plus, e só depois do
 * usuário aceitar. A posição nunca sai do aparelho -- só o propertyId, e só
 * quando entra no raio (ver pedidos-para-joao.md, "Sprint 11: geofence").
 */
export function useGeofenceWatcher(): GeofenceWatcherState {
  const [askingConsent, setAskingConsent] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const targetsRef = useRef<{ radiusMeters: number; items: TargetWithCoords[] }>({
    radiusMeters: 2000,
    items: [],
  });

  async function loadTargets(): Promise<void> {
    try {
      const data = await api.geofence.targets();
      if (data.targets.length === 0) {
        targetsRef.current = { radiusMeters: data.radiusMeters, items: [] };
        return;
      }
      const properties = await api.properties.list({ status: 'all', limit: 100 });
      const byId = new Map(properties.data.map((p) => [p.id, p]));
      const items: TargetWithCoords[] = [];
      for (const target of data.targets) {
        const property = byId.get(target.propertyId);
        if (property !== undefined && property.latitude !== null && property.longitude !== null) {
          items.push({ propertyId: target.propertyId, lat: property.latitude, lng: property.longitude });
        }
      }
      targetsRef.current = { radiusMeters: data.radiusMeters, items };
    } catch {
      // Melhor esforço -- geofence é um aviso a mais, não pode travar a tela.
    }
  }

  function handlePosition(position: GeolocationPosition): void {
    const { radiusMeters, items } = targetsRef.current;
    for (const target of items) {
      if (hasHitToday(target.propertyId)) continue;
      const distance = haversineMeters(
        { lat: position.coords.latitude, lng: position.coords.longitude },
        { lat: target.lat, lng: target.lng },
      );
      if (distance <= radiusMeters) {
        markHitToday(target.propertyId);
        api.geofence.hit(target.propertyId).catch(() => undefined);
      }
    }
  }

  function startWatch(): void {
    if (watchIdRef.current !== null) return;
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return;
    watchIdRef.current = navigator.geolocation.watchPosition(handlePosition, () => undefined, {
      enableHighAccuracy: false,
      maximumAge: 60_000,
    });
  }

  function begin(): void {
    void loadTargets().then(() => {
      startWatch();
      intervalRef.current ??= setInterval(() => void loadTargets(), REFRESH_MS);
    });
  }

  function stopAll(): void {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }

  useEffect(() => {
    if (!hasSession()) return;
    let cancelled = false;

    api.tenants
      .getMe()
      .then((profile) => {
        if (cancelled || profile.plan !== 'plus') return;

        const consent = getGeofenceConsent();
        if (consent === 'declined') return;
        if (consent !== 'accepted') {
          setAskingConsent(true);
          return;
        }
        begin();
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      stopAll();
    };
    // Roda uma vez por sessão autenticada -- não depende de props/estado externo.
  }, []);

  function accept(): void {
    setGeofenceConsent('accepted');
    setAskingConsent(false);
    begin();
  }

  function decline(): void {
    setGeofenceConsent('declined');
    setAskingConsent(false);
  }

  return { askingConsent, accept, decline };
}
