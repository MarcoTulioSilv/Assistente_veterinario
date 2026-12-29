'use client';

import { useEffect, useRef, useState } from 'react';
import type { Property } from '@quironequine/shared-types';
import { api, hasSession, onSessionChange } from '@/lib/api';
import {
  getGeofenceConsent,
  hasHitToday,
  haversineMeters,
  markHitToday,
  setGeofenceConsent,
} from '@/lib/geofence';

const REFRESH_MS = 15 * 60 * 1000;
const PROPERTIES_PAGE_LIMIT = 100;
/** Salvaguarda contra loop infinito se a paginação vier inconsistente -- nunca deveria chegar aqui. */
const MAX_PROPERTY_PAGES = 50;
/**
 * Intervalo mínimo entre tentativas de `POST /geofence/hits` pra uma mesma
 * propriedade depois de uma falha (review da #66, 2ª rodada, menor): sem
 * isso, parado dentro do raio com o plano rebaixado (403) ou o servidor fora
 * (5xx), cada leitura de posição tentava de novo -- uma por segundo, com o
 * GPS de alta frequência.
 */
const HIT_RETRY_BACKOFF_MS = 5 * 60 * 1000;

interface TargetWithCoords {
  propertyId: string;
  lat: number;
  lng: number;
}

export interface GeofenceWatcherState {
  /** `true` enquanto o modal de permissão (explicação antes do prompt do navegador) deve aparecer. */
  askingConsent: boolean;
  /** Ativado (persiste e começa a vigiar). */
  accept: () => void;
  /** Fecha o modal sem gravar nada -- pergunta de novo numa próxima sessão (review da #66, item 4). */
  postpone: () => void;
  /** Ligado agora (pra refletir em Configurações). */
  active: boolean;
  /** Interruptor explícito de Configurações: só aqui "desligado" persiste. */
  setActive: (value: boolean) => void;
}

/**
 * Todas as propriedades da clínica, sem se limitar à 1ª página (review da
 * #66, item 5): acima de 100 propriedades, as de além da 1ª página ficavam
 * de fora do cruzamento com os alvos do geofence.
 */
async function fetchAllProperties(): Promise<Property[]> {
  const all: Property[] = [];
  for (let page = 1; page <= MAX_PROPERTY_PAGES; page++) {
    const result = await api.properties.list({ status: 'all', limit: PROPERTIES_PAGE_LIMIT, page });
    all.push(...result.data);
    if (page >= result.pagination.totalPages) break;
  }
  return all;
}

/**
 * Geofence com o app aberto (RF-AGD-005): só no Plano Plus, e só depois do
 * usuário aceitar. A posição nunca sai do aparelho -- só o propertyId, e só
 * quando entra no raio (ver pedidos-para-joao.md, "Sprint 11: geofence").
 *
 * Fica num provider montado uma vez no layout.tsx (review da #66, item 3):
 * antes vivia no AppHeader, que cada tela renderiza de novo, reiniciando o
 * watchPosition e o intervalo de 15 min a cada navegação.
 */
export function useGeofenceWatcher(): GeofenceWatcherState {
  const [askingConsent, setAskingConsent] = useState(false);
  const [active, setActiveState] = useState(false);
  const watchIdRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const inFlightRef = useRef<Set<string>>(new Set());
  /** Carimbo da última falha por propriedade -- ver HIT_RETRY_BACKOFF_MS. */
  const lastFailureRef = useRef<Map<string, number>>(new Map());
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
      const properties = await fetchAllProperties();
      const byId = new Map(properties.map((p) => [p.id, p]));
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
    const now = Date.now();
    for (const target of items) {
      if (hasHitToday(target.propertyId) || inFlightRef.current.has(target.propertyId)) continue;
      const lastFailure = lastFailureRef.current.get(target.propertyId);
      if (lastFailure !== undefined && now - lastFailure < HIT_RETRY_BACKOFF_MS) continue;
      const distance = haversineMeters(
        { lat: position.coords.latitude, lng: position.coords.longitude },
        { lat: target.lat, lng: target.lng },
      );
      if (distance <= radiusMeters) {
        inFlightRef.current.add(target.propertyId);
        api.geofence
          .hit(target.propertyId)
          // Só marca "avisado hoje" depois do sucesso -- se o POST falhar
          // (sem sinal, comum em fazenda), a próxima posição tenta de novo
          // no resto do dia, em vez de ficar "avisado" sem ter avisado nada.
          .then(() => {
            markHitToday(target.propertyId);
            lastFailureRef.current.delete(target.propertyId);
          })
          // Backoff antes da próxima tentativa (403 de plano rebaixado, 5xx
          // do servidor) -- sem rajada a cada leitura de posição.
          .catch(() => lastFailureRef.current.set(target.propertyId, Date.now()))
          .finally(() => inFlightRef.current.delete(target.propertyId));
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
    setActiveState(true);
    void loadTargets().then(() => {
      startWatch();
      intervalRef.current ??= setInterval(() => void loadTargets(), REFRESH_MS);
    });
  }

  function stopAll(): void {
    setActiveState(false);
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
    let cancelled = false;
    // Conta a geração atual de evaluate(): se a sessão mudar de novo (outro
    // login) antes do getMe() da geração anterior responder, a resposta
    // atrasada não pode decidir nada -- ela é de outro usuário.
    let generation = 0;

    function evaluate(): void {
      const myGeneration = ++generation;
      stopAll();
      setAskingConsent(false);
      if (!hasSession()) return;

      api.tenants
        .getMe()
        .then((profile) => {
          if (cancelled || myGeneration !== generation || profile.plan !== 'plus') return;

          const consent = getGeofenceConsent();
          if (consent === 'declined') return;
          if (consent !== 'accepted') {
            setAskingConsent(true);
            return;
          }
          begin();
        })
        .catch(() => undefined);
    }

    evaluate();
    // `qe-session` dispara só em login/logout reais (api.ts), nunca numa
    // renovação comum de token -- review da #66, 2ª rodada: o provider vive
    // uma vez no layout raiz, que não remonta em `router.replace` depois do
    // login nem no logout, então o efeito (que só rodava em `[]`) nunca via
    // a sessão nova entrar nem a antiga sair (watcher ficava lendo posição
    // e chamando /geofence/hits sem ninguém logado, com 401).
    const unsubscribe = onSessionChange(evaluate);

    return () => {
      cancelled = true;
      unsubscribe();
      stopAll();
    };
  }, []);

  function accept(): void {
    setGeofenceConsent('accepted');
    setAskingConsent(false);
    begin();
  }

  function postpone(): void {
    // Não grava nada -- ver comentário em setGeofenceConsent.
    setAskingConsent(false);
  }

  function setActive(value: boolean): void {
    setGeofenceConsent(value ? 'accepted' : 'declined');
    setAskingConsent(false);
    if (value) begin();
    else stopAll();
  }

  return { askingConsent, accept, postpone, active, setActive };
}
