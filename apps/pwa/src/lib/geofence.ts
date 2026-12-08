import { getUserId } from '@/lib/api';

const EARTH_RADIUS_METERS = 6371000;

interface LatLng {
  lat: number;
  lng: number;
}

/** Distância em metros entre duas coordenadas (fórmula de haversine). */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(h));
}

/** 'AAAA-MM-DD' no fuso de São Paulo, pra bater com o dia que o servidor usa no UNIQUE do aviso. */
function saoPauloDayString(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(date);
}

/**
 * Prefixo por usuário (review da #66, item 6): num aparelho compartilhado
 * entre vets, sem isso o consentimento e o "já avisou hoje" de um vazariam
 * pro próximo que logar. `getUserId()` lê o `sub` do token atual; sem
 * sessão, cai num prefixo fixo que nenhuma sessão real usa.
 */
function userScope(): string {
  return getUserId() ?? 'sem-sessao';
}

function hitStorageKey(propertyId: string): string {
  return `geofence-hit-${userScope()}-${saoPauloDayString(new Date())}-${propertyId}`;
}

/**
 * Evita chamar POST /geofence/hits de novo enquanto o aparelho continua
 * parado dentro do raio (watchPosition dispara a cada movimento, por menor
 * que seja). O servidor também recusa duplicata no mesmo dia -- isto é só
 * pra não gastar rede/bateria com chamadas que o servidor ia descartar.
 *
 * Importante (review da #66, item 2): só marque depois do POST ter dado
 * sucesso. Marcar antes e o POST falhar (sem sinal, comum em fazenda) deixa
 * a propriedade "avisada" sem ter avisado nada, e não tenta de novo no
 * resto do dia.
 */
export function hasHitToday(propertyId: string): boolean {
  if (typeof localStorage === 'undefined') return false;
  try {
    return localStorage.getItem(hitStorageKey(propertyId)) !== null;
  } catch {
    return false;
  }
}

export function markHitToday(propertyId: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(hitStorageKey(propertyId), '1');
  } catch {
    // localStorage indisponível (modo privado, cota) -- sem persistir o
    // marcador, o pior caso é chamar o hit de novo; o servidor absorve.
  }
}

export type GeofenceConsent = 'accepted' | 'declined' | null;

function consentKey(): string {
  return `geofence-consent-${userScope()}`;
}

export function getGeofenceConsent(): GeofenceConsent {
  if (typeof localStorage === 'undefined') return null;
  try {
    const value = localStorage.getItem(consentKey());
    return value === 'accepted' || value === 'declined' ? value : null;
  } catch {
    return null;
  }
}

/**
 * Só a tela de Configurações chama isto (review da #66, item 4): fechar o
 * modal de pedido de permissão ("Agora não", Esc, toque fora) NÃO grava
 * nada aqui -- só adia a pergunta pra próxima sessão. "declined" vindo do
 * modal era permanente e sem volta; agora só existe "declined" explícito,
 * reversível no interruptor de Configurações.
 */
export function setGeofenceConsent(value: Exclude<GeofenceConsent, null>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(consentKey(), value);
  } catch {
    // ver comentário em markHitToday
  }
}
