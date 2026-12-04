/**
 * Quíron Equine — Tipos compartilhados entre microsserviços e PWA
 *
 * IMPORTANTE (Plano de Trabalho §5.1):
 * Dev 1 publica as INTERFACES aqui ANTES de implementar os Services.
 * Dev 2 usa essas interfaces para criar MockServices e trabalhar em paralelo.
 */

// ═══ Primitivos ═══════════════════════════════════════════════════
export type UUID = string;
export type ISODateString = string;

/** Valores monetários SEMPRE em centavos (INTEGER) — ADR-001 §5.6 */
export type Cents = number;

// ═══ Contexto de request ══════════════════════════════════════════
export interface RequestContext {
  tenantId: UUID;
  userId: UUID;
  role: UserRole;
  plan: TenantPlan;
  traceId: string;
}

export type UserRole = 'admin' | 'assistant';
export type TenantPlan = 'basic' | 'plus';
export type TenantStatus = 'active' | 'suspended' | 'cancelled';
export type RecordStatus = 'pending' | 'active';

// ═══ Paginação ════════════════════════════════════════════════════
export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  pagination: Pagination;
}

// ═══ Erros padronizados ═══════════════════════════════════════════
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PLAN_LIMIT_REACHED'
  | 'RATE_LIMITED'
  | 'EXTERNAL_SERVICE_ERROR'
  | 'INTERNAL_ERROR';

export interface ApiError {
  code: ErrorCode;
  message: string;
  traceId?: string;
  errors?: Array<{ field: string; message: string }>;
}

// ═══ MS1 — Identity & Registry ════════════════════════════════════
/**
 * O que o IAuthService devolve. O refresh token não sai no corpo HTTP: o
 * controller o grava num cookie HttpOnly e responde só o AuthSession.
 */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: UserSummary;
}

/**
 * Resposta HTTP de POST /auth/login e /auth/refresh. O refresh token vai no
 * cookie `qe_refresh` (HttpOnly, SameSite=Strict, Path=/api/v1/auth); a PWA
 * nunca o lê, só precisa de `credentials: 'include'` nas chamadas de auth.
 */
export type AuthSession = Omit<AuthTokens, 'refreshToken'>;

export interface UserSummary {
  id: UUID;
  email: string;
  fullName: string;
  role: UserRole;
  plan: TenantPlan;
  tenantId: UUID;
}

export interface TenantProfile {
  tenantId: UUID;
  tenantName: string;
  plan: TenantPlan;
  status: TenantStatus;
  veterinarian: {
    id: UUID;
    userId: UUID;
    fullName: string;
    crmv: string;
    crmvState: string;
    cpfCnpj: string;
    phone: string;
    email: string;
    logoUrl: string | null;
    /**
     * Valor por km rodado (RN-011), em centavos. A tela de orçamento
     * pré-preenche `displacementRateCents` com ele — o orçamento guarda a
     * própria cópia e pode mudar lá. Nulo = ainda não configurado.
     */
    displacementRateCents: Cents | null;
  };
}

/** Ponto no mapa (graus decimais, WGS84). */
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/**
 * Km automático do orçamento (reunião com os stakeholders de 20/10/2026):
 * distância de carro entre o ponto de onde o veterinário saiu (informado no
 * orçamento) e o ponto do atendimento no mapa — só a ida. A tela preenche
 * `displacementKm` com `distanceKm`, e o vet pode corrigir.
 *
 * Calculado no MS1 (RouteService), nunca no navegador: a chave do Google
 * Maps não pode ir para o cliente. Custo da API é dos stakeholders
 * (contrato, Cláusula 2ª).
 */
export interface RouteDistance {
  /** Arredondado em 0,1 km. */
  distanceKm: number;
  /** Arredondado em minutos. */
  durationMinutes: number;
}

export interface IRouteService {
  /** `null` = rota indisponível agora (API fora, sem rota de carro): a tela pede o km à mão. */
  distance(origin: GeoPoint, destination: GeoPoint): Promise<RouteDistance | null>;
}

export interface Owner {
  id: UUID;
  fullName: string;
  /** CPF ou CNPJ (inclusive o alfanumérico), no formato canônico. */
  cpfCnpj: string | null;
  /** @deprecated Mesmo valor de `cpfCnpj`; sai quando a PWA passar a usar `cpfCnpj`. */
  cpf: string | null;
  email: string | null;
  phone: string;
  phone2: string | null;
  address: string | null;
  city: string;
  state: string;
  status: RecordStatus;
  notifyBlocked: boolean;
  createdAt: ISODateString;
}

export interface Property {
  id: UUID;
  name: string;
  address: string | null;
  city: string;
  state: string;
  zipCode: string | null;
  latitude: number | null;
  longitude: number | null;
  status: RecordStatus;
  createdAt: ISODateString;
}

export interface Animal {
  id: UUID;
  name: string;
  species: string;
  sex: 'male' | 'female' | null;
  breed: string | null;
  coat: string | null;
  birthDate: ISODateString | null;
  castrated: boolean;
  photoUrl: string | null;
  sketchUrl: string | null;
  status: RecordStatus;
  propertyId: UUID | null;
  ownerId: UUID | null;
  createdAt: ISODateString;
}

// ─── Interfaces de Service (contrato Dev1 → Dev2) ─────────────────
export interface IAuthService {
  login(email: string, password: string, totpCode?: string): Promise<AuthTokens>;
  /**
   * Renova a sessão DESTE aparelho: devolve um par novo e o refresh token
   * usado deixa de valer. Chamadas simultâneas com o mesmo token (duas abas,
   * nova tentativa após timeout) são toleradas por alguns segundos; depois
   * disso, reapresentar um token já usado derruba a sessão do aparelho
   * (sinal de token roubado) e exige novo login.
   */
  refresh(refreshToken: string): Promise<AuthTokens>;
  /** Revoga a sessão deste aparelho. Idempotente: token inválido ou já revogado não é erro. */
  logout(refreshToken: string): Promise<void>;
}

/**
 * RF-CAD-030 (ERS) / UC-CAD-04 — "Gerenciar Dados do Veterinário".
 * Neste domínio o tenant É o veterinário assinante; register() cria
 * Tenant+User(admin)+Veterinarian juntos. logoUrl aceita só uma URL já
 * hospedada — não há upload de arquivo (S3/R2) implementado ainda.
 */
export interface ITenantService {
  register(data: RegisterTenantDto): Promise<TenantProfile>;
  getMyProfile(ctx: RequestContext): Promise<TenantProfile>;
  updateVeterinarianProfile(ctx: RequestContext, data: UpdateVeterinarianDto): Promise<TenantProfile>;
}

export interface RegisterTenantDto {
  fullName: string;
  crmv: string;
  crmvState: string;
  cpfCnpj: string;
  phone: string;
  email: string;
  password: string;
  /** URL já hospedada — sem upload real ainda, ver ITenantService. */
  logoUrl?: string;
  /** Nome do tenant/clínica; default = fullName se omitido (RF-CAD-030 não define campo próprio). */
  tenantName?: string;
}
export type UpdateVeterinarianDto = Partial<Pick<RegisterTenantDto, 'fullName' | 'phone' | 'email' | 'logoUrl'>> & {
  /** `null` apaga o valor configurado. */
  displacementRateCents?: Cents | null;
};

export interface IOwnerService {
  list(ctx: RequestContext, params: PaginationParams): Promise<Paginated<Owner>>;
  findById(ctx: RequestContext, id: UUID): Promise<Owner | null>;
  create(ctx: RequestContext, data: CreateOwnerDto): Promise<Owner>;
  update(ctx: RequestContext, id: UUID, data: UpdateOwnerDto): Promise<Owner>;
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
}

export interface IPropertyService {
  list(ctx: RequestContext, params: PaginationParams & { ownerId?: UUID }): Promise<Paginated<Property>>;
  findById(ctx: RequestContext, id: UUID): Promise<Property | null>;
  create(ctx: RequestContext, data: CreatePropertyDto): Promise<Property>;
  update(ctx: RequestContext, id: UUID, data: UpdatePropertyDto): Promise<Property>;
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
}

export interface IAnimalService {
  list(ctx: RequestContext, params: PaginationParams & { propertyId?: UUID }): Promise<Paginated<Animal>>;
  findById(ctx: RequestContext, id: UUID): Promise<Animal | null>;
  create(ctx: RequestContext, data: CreateAnimalDto): Promise<Animal>;
  update(ctx: RequestContext, id: UUID, data: UpdateAnimalDto): Promise<Animal>;
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
  /** RN-010: preserva histórico integralmente */
  transfer(ctx: RequestContext, id: UUID, toPropertyId: UUID, notes?: string): Promise<Animal>;
}

// ─── DTOs ─────────────────────────────────────────────────────────
export interface CreateOwnerDto {
  fullName: string;
  /** CPF ou CNPJ, com ou sem máscara: o servidor valida e grava no formato canônico. */
  cpfCnpj?: string;
  /** @deprecated Use `cpfCnpj`. Aceito durante a transição; se vierem os dois, vale `cpfCnpj`. */
  cpf?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  state?: string;
}
export type UpdateOwnerDto = Partial<CreateOwnerDto>;

export interface CreatePropertyDto {
  name: string;
  address?: string;
  city?: string;
  state?: string;
  zipCode?: string;
  latitude?: number;
  longitude?: number;
  ownerIds?: UUID[];
}
export type UpdatePropertyDto = Partial<CreatePropertyDto>;

export interface CreateAnimalDto {
  name: string;
  species?: string;
  sex?: 'male' | 'female';
  breed?: string;
  coat?: string;
  birthDate?: ISODateString;
  castrated?: boolean;
  /** URL já hospedada — sem upload real ainda (mesmo padrão de Veterinarian.logoUrl). */
  photoUrl?: string;
  /** RF-CAD-023 — resenha/desenho, opcional, só pra equinos. Mesma ressalva de upload. */
  sketchUrl?: string;
  propertyId?: UUID;
  ownerId?: UUID;
}
export type UpdateAnimalDto = Partial<CreateAnimalDto>;

// ═══ MS2 — Inventory ══════════════════════════════════════════════
export type ProductUnit =
  | 'ampola' | 'bolsa' | 'caixa' | 'frasco' | 'galao'
  | 'grama' | 'kg' | 'litros' | 'ml' | 'pacote' | 'peca' | 'unidade';

export type ProductCategory = 'medication' | 'vaccine' | 'supply';

export interface Product {
  id: UUID;
  name: string;
  manufacturer: string | null;
  batch: string | null;
  unit: ProductUnit;
  /** Na unidade de compra (`unit`). */
  quantityInStock: number;
  /**
   * Medicamento e vacina são cobrados e baixados por ML (reunião de
   * 2026-11-03 — "por dose" dava margem a erro). Quantos ml tem uma unidade
   * de compra (frasco de 50 ml). Nulo quando o produto já é comprado em ml
   * ou não é usado por ml (pasta oral, seringa).
   */
  mlPerUnit: number | null;
  /** Só vacina: ml aplicados por animal, sugerido na vacinação (ex.: 2 ml). */
  applicationMl: number | null;
  costPriceCents: Cents;
  markupPercent: number;
  /** Por unidade de compra. */
  salePriceCents: Cents;
  /**
   * Preço de venda por ml (`salePriceCents / mlPerUnit`, arredondado; ou o
   * próprio `salePriceCents` se a unidade de compra já é ml). Nulo quando o
   * produto não é usado por ml. É o preço que a tela sugere para o item do
   * orçamento, o insumo do exame e a vacinação.
   */
  pricePerMlCents: Cents | null;
  expiryDate: ISODateString | null;
  /** RF-CFG-004: limite próprio do produto. `null` = usa o padrão da clínica. */
  alertDaysBefore: number | null;
  /** RF-CFG-004: limite próprio do produto. `null` = usa o padrão da clínica. */
  minStockQty: number | null;
  /** O que vale de fato (próprio ou da clínica). `null` = sem aquele alerta. */
  effectiveAlertDaysBefore: number | null;
  effectiveMinStockQty: number | null;
  category: ProductCategory;
  /** RF-VAC-005: dias entre doses (só vacina). Nulo = sem re-vacinação. */
  doseIntervalDays: number | null;
  /** Calculados com os limites efetivos. */
  isNearExpiry: boolean;
  isLowStock: boolean;
}

/**
 * RF-CFG-004: limites de alerta padrão da clínica, para o produto sem limite
 * próprio. `null` = sem padrão (o produto sem limite próprio não alerta).
 * Antes de a clínica configurar: 30 dias de validade, sem estoque mínimo.
 */
export interface InventorySettings {
  defaultAlertDaysBefore: number | null;
  defaultMinStockQty: number | null;
}

export interface IInventorySettingsService {
  get(ctx: RequestContext): Promise<InventorySettings>;
  /** Campo ausente não muda; `null` tira o padrão. */
  update(ctx: RequestContext, data: Partial<InventorySettings>): Promise<InventorySettings>;
}

export interface IStockService {
  list(ctx: RequestContext, params: PaginationParams): Promise<Paginated<Product>>;
  findById(ctx: RequestContext, id: UUID): Promise<Product | null>;
  create(ctx: RequestContext, data: CreateProductDto): Promise<Product>;
  update(ctx: RequestContext, id: UUID, data: UpdateProductDto): Promise<Product>;
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
  /**
   * RN-003: baixa idempotente disparada por evento do broker. `qty` vem em
   * ML quando o produto é usado por ml (`mlPerUnit`) e é convertida aqui para
   * a unidade de estoque; nos demais, já vem na unidade de compra.
   * `reference` liga o StockMovement resultante de volta à origem (o
   * atendimento ou exame que consumiu o produto) e também define o MOTIVO
   * do movimento — consumo de exame sai como `exam`, não como `appointment`.
   * Sem `reference`, o motivo é `appointment` (compatível com quem já chama).
   */
  deduct(
    ctx: RequestContext,
    productId: UUID,
    qty: number,
    idempotencyKey: UUID,
    reference?: { referenceId: UUID; referenceType: StockConsumptionSource },
  ): Promise<void>;
}

/**
 * De onde vem um consumo de estoque (RN-003). Cada valor também é um
 * `MovementReason` — é o motivo registrado na movimentação.
 */
export type StockConsumptionSource = 'appointment' | 'exam' | 'vaccination';

export interface CreateProductDto {
  name: string;
  manufacturer?: string;
  batch?: string;
  unit: ProductUnit;
  quantityInStock?: number;
  /** Só medicamento e vacina; não se aplica a produto comprado em ml. `null` na edição tira. */
  mlPerUnit?: number | null;
  /** Só vacina. `null` na edição tira. */
  applicationMl?: number | null;
  costPriceCents: Cents;
  markupPercent?: number;
  expiryDate?: ISODateString;
  /** `null` (ou ausente na criação) = usa o padrão da clínica. */
  alertDaysBefore?: number | null;
  /** `null` (ou ausente na criação) = usa o padrão da clínica. */
  minStockQty?: number | null;
  category: ProductCategory;
  /** Só em `category: 'vaccine'`. `null` na edição tira o intervalo. */
  doseIntervalDays?: number | null;
}
// `quantityInStock` de propósito fora daqui: mudar o estoque só via
// StockMovement (RF-EST-007) — permitir no PATCH direto do produto
// contornaria o ledger, mesmo problema que RN-010 evita pra animais.
export type UpdateProductDto = Partial<Omit<CreateProductDto, 'quantityInStock'>>;

export type MovementType = 'in' | 'out';
export type MovementReason = 'purchase' | 'appointment' | 'exam' | 'vaccination' | 'manual' | 'expired';

export interface StockMovement {
  id: UUID;
  productId: UUID;
  type: MovementType;
  quantity: number;
  reason: MovementReason;
  referenceId: UUID | null;
  referenceType: string | null;
  notes: string | null;
  createdBy: UUID | null;
  createdAt: ISODateString;
}

/** RF-EST-007: lançamento manual — 'appointment'/'exam'/'vaccination'/'expired' só via broker/AlertService. */
export interface CreateMovementDto {
  type: MovementType;
  quantity: number;
  reason: Extract<MovementReason, 'purchase' | 'manual'>;
  notes?: string;
}

// ═══ MS3 — Clinical ═══════════════════════════════════════════════
/** RF-ATD-002 */
export type AppointmentType = 'clinico_geral' | 'reproducao' | 'odontologico' | 'locomotor' | 'cirurgia';

/**
 * `draft` → em preenchimento, orçamento ainda mutável.
 * `finished` → RF-ATD-008: orçamento congelado, pendência financeira criada,
 * baixa de estoque publicada no broker (RN-003). Transição irreversível.
 */
export type AppointmentStatus = 'draft' | 'finished' | 'cancelled';

/** RF-ATD-005 */
export type AdministrationRoute =
  | 'oral'
  | 'intravenosa'
  | 'intramuscular'
  | 'subcutanea'
  | 'topica'
  | 'intrauterina'
  | 'outra';

// Reunião de alinhamento com os stakeholders (20/10/2026) — o atendimento
// virou um ORÇAMENTO de visita:
//  - vários animais por orçamento, com ficha clínica e receita POR ANIMAL
//    (o histórico de cada cavalo continua só dele); um total e uma pendência
//    financeira por orçamento;
//  - o procedimento saiu dos itens: é um texto (`procedureDescription`) e o
//    valor do serviço entra na mão de obra (`laborCents`). Itens são só
//    produtos do estoque;
//  - nome do orçamento (`title`) — a tela pré-preenche "Data Especialidade
//    Propriedade";
//  - ponto do atendimento no mapa (pré-marcado na propriedade) — é o destino
//    do cálculo de km;
//  - valor por km vem do perfil do veterinário, editável no orçamento.

/** RF-ATD-006: produto do estoque usado no orçamento — gera baixa (RN-003). */
export interface AppointmentItem {
  id: UUID;
  /** Referência ao MS2, sem FK (database-per-service). */
  productId: UUID;
  /** Nome congelado no atendimento: o produto pode ser renomeado ou removido depois. */
  description: string;
  /** Em ml quando o produto é usado por ml (`Product.pricePerMlCents`); senão, na unidade de compra. */
  quantity: number;
  /** Por ml ou por unidade de compra, conforme `quantity`. */
  unitPriceCents: Cents;
  totalCents: Cents;
}

/** RF-ATD-005: prescrição / protocolo de tratamento — de UM animal. */
export interface Prescription {
  id: UUID;
  /** A "flag origem" do RF-ATD-005: do estoque (MS2) quando preenchido, receita externa quando null. */
  productId: UUID | null;
  medicationName: string;
  dose: string;
  route: AdministrationRoute;
  /** Texto livre — "a cada 12h por 5 dias". */
  schedule: string;
  applicationSite: string | null;
  notes: string | null;
}

/**
 * RF-ATD-001: ficha clínica de UM animal no orçamento. Os campos narrativos
 * nomeados no requisito são colunas; `generalExam` e `specialExams` são
 * JSONB porque a forma muda por tipo de atendimento (os exames especiais de
 * reprodução não são os mesmos de locomotor) — ADR-001 §4.
 */
export interface MedicalRecord {
  id: UUID;
  anamnesis: string | null;
  generalExam: Record<string, unknown> | null;
  specialExams: Record<string, unknown> | null;
  diagnosis: string | null;
  treatment: string | null;
  prognosis: string | null;
  referral: string | null;
}

/** Um animal do orçamento, com a ficha e a receita dele. */
export interface AppointmentAnimal {
  /** Animal no MS1 — sem FK. */
  animalId: UUID;
  medicalRecord: MedicalRecord | null;
  prescriptions: Prescription[];
}

export interface Appointment {
  id: UUID;
  /** Nome do orçamento. Sem nome informado: data + especialidade. */
  title: string;
  /** Referências ao MS1 — sem FK, sem join (ADR-001 §5.1). */
  ownerId: UUID;
  propertyId: UUID;
  veterinarianId: UUID;
  /** A especialidade do orçamento. */
  type: AppointmentType;
  status: AppointmentStatus;
  /** Ao menos um. RF-CAD-026 / RF-ATD-011: aparece no histórico de cada um. */
  animals: AppointmentAnimal[];
  /** RF-ATD-004: descrição livre do local (ex.: "piquete 2", "evento em Rio Verde"). */
  animalLocation: string | null;
  /** Ponto do atendimento no mapa — destino do cálculo de km. Os dois ou nenhum. */
  locationLatitude: number | null;
  locationLongitude: number | null;
  performedAt: ISODateString;
  /** O que foi feito. O valor do serviço está em `laborCents`. */
  procedureDescription: string | null;
  // RF-ATD-006 — orçamento. A taxa de km fica gravada aqui (e não lida do
  // perfil na exibição) pra que o orçamento antigo não mude quando ela mudar.
  laborCents: Cents;
  displacementKm: number;
  displacementRateCents: Cents;
  totalCents: Cents;
  // Situação de pagamento NÃO vive aqui: o ADR-001 §5.3 dá o RN-002 ao
  // Reporting, que cria a pendência a partir de `appointment.done`. Ver
  // `FinancialRecord` / `IFinancialService` na seção MS6.
  finishedAt: ISODateString | null;
  createdAt: ISODateString;
  items: AppointmentItem[];
}

export interface CreateAppointmentItemDto {
  productId: UUID;
  description: string;
  quantity: number;
  unitPriceCents: Cents;
}

export type CreatePrescriptionDto = Omit<Prescription, 'id' | 'applicationSite' | 'notes'> & {
  applicationSite?: string;
  notes?: string;
};

export type CreateMedicalRecordDto = Partial<Omit<MedicalRecord, 'id'>>;

/** Ficha e receita de um animal — o animal precisa estar em `animalIds`. */
export interface AppointmentAnimalClinicalDto {
  animalId: UUID;
  medicalRecord?: CreateMedicalRecordDto;
  prescriptions?: CreatePrescriptionDto[];
}

export interface CreateAppointmentDto {
  ownerId: UUID;
  propertyId: UUID;
  veterinarianId: UUID;
  type: AppointmentType;
  /** Ao menos um; repetidos são ignorados. */
  animalIds: UUID[];
  /** A tela pré-preenche "Data Especialidade Propriedade". */
  title?: string;
  animalLocation?: string;
  locationLatitude?: number;
  locationLongitude?: number;
  performedAt: ISODateString;
  procedureDescription?: string;
  laborCents?: Cents;
  displacementKm?: number;
  /** Pré-preenchido pela tela com o valor por km do perfil do veterinário. */
  displacementRateCents?: Cents;
  items?: CreateAppointmentItemDto[];
  /** Fichas e receitas, por animal. Animal sem entrada aqui fica sem ficha. */
  clinical?: AppointmentAnimalClinicalDto[];
}

/**
 * Só enquanto rascunho. `animalIds` substitui a lista inteira — animal que
 * sai leva junto a ficha e a receita dele. `clinical` substitui só as fichas
 * dos animais citados.
 */
export type UpdateAppointmentDto = Partial<Omit<CreateAppointmentDto, 'ownerId'>>;

/** Filtro da lista: "em aberto" = `draft`, "finalizados" = `finished`. */
export interface ListAppointmentsParams extends PaginationParams {
  status?: AppointmentStatus;
}

/** Contagem de um mês ('AAAA-MM', mês de São Paulo) — série do dashboard (RF-REL-005). */
export interface MonthlyCount {
  month: string;
  count: number;
}

/** Intervalo [from, to) de um relatório; até 24 meses. */
export interface ReportPeriod {
  from: ISODateString;
  to: ISODateString;
}

export interface IAppointmentService {
  list(ctx: RequestContext, params: ListAppointmentsParams): Promise<Paginated<Appointment>>;
  /**
   * RF-REL-005: atendimentos FINALIZADOS por mês de São Paulo, no intervalo,
   * com zero nos meses sem atendimento (a série do gráfico não fica com buraco).
   */
  countFinishedByMonth(ctx: RequestContext, period: ReportPeriod): Promise<MonthlyCount[]>;
  findById(ctx: RequestContext, id: UUID): Promise<Appointment | null>;
  /** RF-ATD-011: histórico completo por animal — orçamentos em que o animal está. */
  listByAnimal(ctx: RequestContext, animalId: UUID, params: PaginationParams): Promise<Paginated<Appointment>>;
  create(ctx: RequestContext, data: CreateAppointmentDto): Promise<Appointment>;
  /** Só enquanto `status: 'draft'` — depois de finalizado o orçamento está congelado. */
  update(ctx: RequestContext, id: UUID, data: UpdateAppointmentDto): Promise<Appointment>;
  /**
   * RF-ATD-008 + RN-003: congela o orçamento e publica `appointment.done`.
   * O evento tem dois destinos (ADR-001 §5.3): o MS2 baixa o estoque e o MS6
   * abre a pendência financeira. O MS3 não registra pagamento — ver
   * `IFinancialService.registerPayment()`.
   */
  finish(ctx: RequestContext, id: UUID): Promise<Appointment>;
  /**
   * Soft delete (LGPD). Atendimento em rascunho só some — nunca gerou
   * cobrança. Atendimento FINALIZADO também pode ser excluído, mas publica
   * `appointment.deleted` e o MS6 cancela a pendência financeira dele.
   *
   * ATENÇÃO, João — a tela precisa de um pop-up BLOQUEANTE antes de excluir
   * atendimento com `status: 'finished'` (decisão do Marco). O aviso deve
   * dizer que:
   *  - a pendência financeira do proprietário será cancelada;
   *  - se o atendimento já foi PAGO, o registro de pagamento é mantido (não
   *    se apaga dinheiro recebido) — dá pra saber pelo
   *    `IFinancialService.findBySource('appointment', id)`;
   *  - o estoque consumido NÃO volta: o produto foi de fato usado no animal.
   * Rascunho não precisa do aviso.
   */
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
}

// ─── MS3 — Exames (RF-EXM-001 a 006, Sprint 6) ────────────────────
//
// Decisões do Marco e dos stakeholders (01/10/2026), que definem o modelo:
//  - status e laudo são do PEDIDO inteiro, não de cada animal;
//  - no máximo uma pendência financeira por pedido (RN-002);
//  - o prazo do tipo gera a DATA PREVISTA do resultado; o status só avança
//    por ação real (coleta, envio ao laboratório, laudo anexado);
//  - o catálogo de tipos é de cada clínica e começa VAZIO — nada é imposto.
//    EXAM_TYPE_SUGGESTIONS só ajuda a preencher;
//  - a COLETA é opcional: outra pessoa pode colher a amostra;
//  - a COBRANÇA é opcional: o cliente pode pagar o laboratório direto.
//
// Como a cobrança depende de quem coletou, ela só fecha na primeira saída de
// `requested` — registrando a coleta, ou pulando direto pra análise/resultado:
//  - vet cobra o exame: procedimento × animais + (se coletou: mão de obra + km);
//    insumos não entram (RF-EXM-006: "sem custo, apenas controle");
//  - cliente paga o laboratório direto: se o vet coletou, mão de obra + km +
//    insumos; se não coletou, nada. Esta é uma exceção ao RF-EXM-006 — sem o
//    procedimento na conta, os insumos deixam de estar embutidos nele.

/** RF-EXM-002: tipo de um campo do protocolo de exame. */
export type ExamProtocolFieldType = 'text' | 'number' | 'date' | 'select';

/**
 * RF-EXM-002: um campo específico do protocolo. O PWA monta o formulário a
 * partir desta lista, e o MS3 valida os valores do pedido contra ela.
 */
export interface ExamProtocolField {
  /** Chave no `protocolData` do pedido — letras, números e `_`. */
  key: string;
  label: string;
  type: ExamProtocolFieldType;
  /** Cobrado só ao confirmar a coleta; o rascunho pode ficar incompleto. */
  required: boolean;
  /** Obrigatório (e só aceito) em `select`. */
  options?: string[];
}

/** Catálogo da clínica (RF-EXM-002/004/006). */
export interface ExamType {
  id: UUID;
  name: string;
  /** Preço do procedimento POR ANIMAL — sugerido no pedido, editável lá. */
  defaultPriceCents: Cents;
  /** O "tempo previamente cadastrado" do RF-EXM-004. Nulo = sem data prevista nem lembrete. */
  expectedTurnaroundDays: number | null;
  protocolFields: ExamProtocolField[];
  createdAt: ISODateString;
}

export interface CreateExamTypeDto {
  name: string;
  defaultPriceCents?: Cents;
  expectedTurnaroundDays?: number | null;
  protocolFields?: ExamProtocolField[];
}

export type UpdateExamTypeDto = Partial<CreateExamTypeDto>;

export interface IExamTypeService {
  list(ctx: RequestContext, params: PaginationParams): Promise<Paginated<ExamType>>;
  findById(ctx: RequestContext, id: UUID): Promise<ExamType | null>;
  create(ctx: RequestContext, data: CreateExamTypeDto): Promise<ExamType>;
  /** Não altera pedidos já criados: cada pedido guarda a própria cópia dos campos. */
  update(ctx: RequestContext, id: UUID, data: UpdateExamTypeDto): Promise<ExamType>;
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
}

export interface ExamTypeSuggestion {
  name: string;
  protocolFields: ExamProtocolField[];
}

/** Campos genéricos de qualquer requisição de exame de laboratório. */
const EXAM_REQUEST_GENERIC_FIELDS: ExamProtocolField[] = [
  {
    key: 'finalidade',
    label: 'Finalidade',
    type: 'select',
    required: false,
    options: ['Trânsito (GTA)', 'Evento ou competição', 'Compra e venda', 'Rotina', 'Outra'],
  },
  { key: 'laboratorio', label: 'Laboratório', type: 'text', required: false },
  { key: 'numero_requisicao', label: 'Nº da requisição', type: 'text', required: false },
];

/**
 * Sugestões pra ajudar o veterinário a montar o catálogo — NÃO entram no
 * catálogo sozinhas: uma clínica pode prestar um serviço só (decisão do
 * Marco). O PWA oferece a lista; escolhida uma, vira um `CreateExamTypeDto`
 * já preenchido, que o vet ajusta. Sem preço nem prazo de propósito: são da
 * clínica e do laboratório dela. Ampliar a lista com os stakeholders.
 */
export const EXAM_TYPE_SUGGESTIONS: readonly ExamTypeSuggestion[] = [
  { name: 'Mormo', protocolFields: EXAM_REQUEST_GENERIC_FIELDS },
  { name: 'AIE (Anemia Infecciosa Equina)', protocolFields: EXAM_REQUEST_GENERIC_FIELDS },
];

/**
 * RF-EXM-004, com a coleta opcional: `draft → requested → [collected] →
 * in_analysis → result_available`. `collected` só existe se o veterinário
 * colheu; de `requested` dá pra ir direto pra análise ou resultado. Só avança
 * por ação real: nunca afirma um resultado que não existe.
 */
export type ExamStatus = 'draft' | 'requested' | 'collected' | 'in_analysis' | 'result_available';

/**
 * RF-EXM-006: insumo usado na coleta — sempre dá baixa no estoque. Só é
 * COBRADO quando o cliente paga o laboratório direto (ver cabeçalho da seção).
 */
export interface ExamRequestItem {
  id: UUID;
  productId: UUID;
  /** Nome e preço congelados no pedido, como nos itens do atendimento. */
  description: string;
  /** Em ml quando o produto é usado por ml, como no item do atendimento. */
  quantity: number;
  unitPriceCents: Cents;
  totalCents: Cents;
}

/** RF-EXM-001: o pedido de exame. */
export interface ExamRequest {
  id: UUID;
  /** Referências ao MS1 — sem FK (ADR-001 §5.1). */
  ownerId: UUID;
  propertyId: UUID;
  veterinarianId: UUID;
  examTypeId: UUID;
  /** Cópia do tipo no momento do pedido: o vet pode editar o tipo depois. */
  examTypeName: string;
  protocolFields: ExamProtocolField[];
  protocolData: Record<string, unknown>;
  /** Coleta — preenchidos só se o veterinário colheu (`registerCollection`). */
  material: string | null;
  collectedAt: ISODateString | null;
  /** RF-EXM-003. O pedido tem animais, OU um lote, OU os dois. */
  animalIds: UUID[];
  lotDescription: string | null;
  lotSize: number | null;
  status: ExamStatus;
  /** Data de coleta + prazo do tipo. Base do lembrete D-1/no dia. */
  expectedResultAt: ISODateString | null;
  /** RF-EXM-005 — o arquivo sobe pelo endpoint de upload; aqui só a URL. */
  resultFileUrl: string | null;
  resultUploadedAt: ISODateString | null;
  /** O cliente paga o laboratório direto — muda o que entra na conta. */
  paidDirectlyByClient: boolean;
  // RF-EXM-006. Mão de obra e km só existem se o veterinário coletou.
  /** Preço do procedimento por animal. */
  unitPriceCents: Cents;
  laborCents: Cents;
  displacementKm: number;
  displacementRateCents: Cents;
  /** Valor cobrado, congelado quando a cobrança fecha. 0 = nada a cobrar. */
  totalCents: Cents;
  /** Quando a cobrança fechou. Nulo = ainda pode mudar (rascunho/solicitado). */
  chargedAt: ISODateString | null;
  createdAt: ISODateString;
  items: ExamRequestItem[];
}

export interface CreateExamRequestItemDto {
  productId: UUID;
  description: string;
  quantity: number;
  /** Preço de venda do produto (MS2) — só pesa se o cliente paga o laboratório direto. */
  unitPriceCents: Cents;
}

export interface CreateExamRequestDto {
  ownerId: UUID;
  propertyId: UUID;
  veterinarianId: UUID;
  examTypeId: UUID;
  protocolData?: Record<string, unknown>;
  animalIds?: UUID[];
  /** `null` tira o lote do pedido (na edição). */
  lotDescription?: string | null;
  lotSize?: number | null;
  /** Se ausente, vem do `defaultPriceCents` do tipo. */
  unitPriceCents?: Cents;
  paidDirectlyByClient?: boolean;
}

/** Permitido até a cobrança fechar (rascunho e solicitado). */
export type UpdateExamRequestDto = Partial<Omit<CreateExamRequestDto, 'ownerId'>>;

/** Coleta feita pelo veterinário (opcional no fluxo). */
export interface RegisterExamCollectionDto {
  material: string;
  collectedAt: ISODateString;
  items?: CreateExamRequestItemDto[];
  laborCents?: Cents;
  displacementKm?: number;
  displacementRateCents?: Cents;
}

export interface IExamService {
  list(ctx: RequestContext, params: PaginationParams): Promise<Paginated<ExamRequest>>;
  findById(ctx: RequestContext, id: UUID): Promise<ExamRequest | null>;
  /** RF-CAD-026: exames na tela do animal. Pedido só por lote não entra. */
  listByAnimal(ctx: RequestContext, animalId: UUID, params: PaginationParams): Promise<Paginated<ExamRequest>>;
  create(ctx: RequestContext, data: CreateExamRequestDto): Promise<ExamRequest>;
  /**
   * Até a cobrança fechar (rascunho e solicitado). Trocar o tipo troca também
   * a cópia dos campos do protocolo. Em `requested`, os obrigatórios do
   * protocolo continuam cobrados.
   */
  update(ctx: RequestContext, id: UUID, data: UpdateExamRequestDto): Promise<ExamRequest>;
  /** `draft → requested`: emite o pedido. Exige animais ou lote e os obrigatórios do protocolo. */
  issue(ctx: RequestContext, id: UUID): Promise<ExamRequest>;
  /**
   * `requested → collected`: o veterinário colheu. Publica `exam.collected`
   * (baixa dos insumos, RN-003) e fecha a cobrança (`exam.charged`, se houver
   * valor). Calcula a data prevista do resultado a partir da coleta.
   */
  registerCollection(ctx: RequestContext, id: UUID, data: RegisterExamCollectionDto): Promise<ExamRequest>;
  /**
   * `requested | collected → in_analysis`: amostra no laboratório. Saindo de
   * `requested` (outra pessoa coletou), é aqui que a cobrança fecha.
   */
  sendToAnalysis(ctx: RequestContext, id: UUID): Promise<ExamRequest>;
  /**
   * RF-EXM-005: anexa o laudo e vai pra `result_available`. Aceita pular
   * etapas (o vet pode não ter marcado o envio) e reanexar (correção). Se
   * ainda estava em `requested`, fecha a cobrança também.
   */
  attachResult(ctx: RequestContext, id: UUID, resultFileUrl: string): Promise<ExamRequest>;
  /**
   * Pedido que ainda não cobrou nada some em silêncio. Pedido com cobrança
   * fechada publica `exam.deleted` e o MS6 cancela a pendência. Estoque não
   * volta.
   *
   * ATENÇÃO, João — mesmo pop-up BLOQUEANTE do atendimento antes de excluir
   * pedido com `chargedAt` preenchido (`IAppointmentService.softDelete`).
   */
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
}

// ─── MS3 — Vacinação (RF-VAC-001 a 005, Sprint 7) ─────────────────
//
// Decisões do Marco (08/10/2026):
//  - registrar é APLICAR: o registro já dá baixa no estoque (RN-007, baixa
//    imediata) e abre a pendência financeira. Não há rascunho; correção é
//    excluir e registrar de novo;
//  - exceção: vacina aplicada por OUTRA PESSOA (o vet pegou o animal no meio
//    do caminho) entra como registro de controle — `origin: 'external'`, sem
//    baixa nem cobrança, mas com próxima dose e lembrete como qualquer outra.
//    A vacina vem do catálogo ou é digitada; sem produto, "mesma vacina" é
//    reconhecida pelo nome (ver VaccineBooster);
//  - a quantidade aplicada é em ML por animal, cobrada por ml (reunião de
//    2026-11-03); a tela sugere o `applicationMl` da vacina. A conversão de
//    ml em frascos é do MS2, que conhece o `mlPerUnit` do produto;
//  - o intervalo de dose mora no PRODUTO (MS2, `doseIntervalDays`) e é
//    copiado para a vacinação: mudar o produto depois não muda a data da
//    próxima dose de quem já foi vacinado;
//  - lembrete de re-vacinação 7 dias antes e no dia, entregue pelo MS5.

/**
 * `clinic`: aplicada pela clínica — baixa no estoque e cobrança.
 * `external`: aplicada por outra pessoa — só controle (histórico, próxima
 * dose e lembrete), sem baixa nem cobrança.
 */
export type VaccinationOrigin = 'clinic' | 'external';

/** RF-VAC-001: uma aplicação — uma vacina, um ou vários animais da mesma propriedade. */
export interface Vaccination {
  id: UUID;
  origin: VaccinationOrigin;
  /** Referências ao MS1 — sem FK (ADR-001 §5.1). */
  ownerId: UUID;
  propertyId: UUID;
  /** Quem aplicou (`clinic`) ou quem registrou e acompanha o animal (`external`). */
  veterinarianId: UUID;
  /**
   * Produto do estoque (MS2) — sem FK. Nome e lote copiados na aplicação.
   * Nulo só em registro externo de vacina que a clínica não tem no catálogo.
   */
  productId: UUID | null;
  vaccineName: string;
  vaccineBatch: string | null;
  /** Só em `external`: quem aplicou de fato (outro veterinário, o proprietário…). */
  appliedBy: string | null;
  animalIds: UUID[];
  /** Nulo só em registro externo sem o volume informado. */
  mlPerAnimal: number | null;
  appliedAt: ISODateString;
  /** Cópia do intervalo do produto na aplicação. Nulo = sem próxima dose. */
  doseIntervalDays: number | null;
  /** appliedAt + intervalo. Base do lembrete e do indicador de próxima dose. */
  nextDoseAt: ISODateString | null;
  // RF-VAC-003: valor da vacina + mão de obra + km rodado (RN-011).
  // Tudo zero em `external`: a clínica não aplicou, não cobra.
  /** Preço de venda POR ML, congelado na aplicação. */
  pricePerMlCents: Cents;
  laborCents: Cents;
  displacementKm: number;
  displacementRateCents: Cents;
  totalCents: Cents;
  notes: string | null;
  createdAt: ISODateString;
}

interface CreateVaccinationBaseDto {
  ownerId: UUID;
  propertyId: UUID;
  veterinarianId: UUID;
  vaccineName: string;
  vaccineBatch?: string;
  /** Sem intervalo, sem próxima dose nem lembrete. */
  doseIntervalDays?: number | null;
  /** Ao menos um. Repetidos são ignorados. */
  animalIds: UUID[];
  /** Ml aplicados em cada animal. Obrigatório na aplicação da clínica. */
  mlPerAnimal?: number;
  appliedAt: ISODateString;
  notes?: string;
}

/** Aplicação da clínica: baixa no estoque e cobrança. */
export interface CreateClinicVaccinationDto extends CreateVaccinationBaseDto {
  /** Padrão `clinic`. */
  origin?: 'clinic';
  productId: UUID;
  /** A tela sugere o `applicationMl` da vacina; o veterinário ajusta. */
  mlPerAnimal: number;
  /**
   * Nome, lote, intervalo e preço vêm do produto no MS2 — a tela já o
   * carregou pra listar as vacinas. Mesmo padrão do preço dos itens do
   * atendimento: o MS3 não consulta o MS2, guarda a cópia.
   *
   * `Product.pricePerMlCents` da vacina.
   */
  pricePerMlCents: Cents;
  laborCents?: Cents;
  displacementKm?: number;
  displacementRateCents?: Cents;
}

/**
 * Vacina aplicada por outra pessoa — só controle. Sem preço, mão de obra
 * nem km: nada é cobrado nem baixado. Do catálogo (`productId`, e o
 * intervalo vem do produto) ou digitada (intervalo informado à mão).
 */
export interface CreateExternalVaccinationDto extends CreateVaccinationBaseDto {
  origin: 'external';
  productId?: UUID;
  appliedBy?: string;
}

export type CreateVaccinationDto = CreateClinicVaccinationDto | CreateExternalVaccinationDto;

/**
 * Indicador de próxima dose (Sprint 7) — por vacina, para um animal. Vem da
 * aplicação MAIS RECENTE daquela vacina no animal (da clínica ou externa):
 * re-vacinar substitui o lembrete anterior.
 *
 * "Mesma vacina" = mesmo produto; quando um dos registros não tem produto
 * (externo digitado), mesmo nome, sem diferenciar maiúsculas e espaços.
 */
export interface VaccineBooster {
  productId: UUID | null;
  vaccineName: string;
  lastVaccinationId: UUID;
  lastAppliedAt: ISODateString;
  nextDoseAt: ISODateString;
  /** `due_soon` = nos próximos 7 dias; `overdue` = data já passou. */
  status: 'scheduled' | 'due_soon' | 'overdue';
}

export interface IVaccinationService {
  list(ctx: RequestContext, params: PaginationParams): Promise<Paginated<Vaccination>>;
  findById(ctx: RequestContext, id: UUID): Promise<Vaccination | null>;
  /** RF-VAC-004: histórico na tela do animal. */
  listByAnimal(ctx: RequestContext, animalId: UUID, params: PaginationParams): Promise<Paginated<Vaccination>>;
  /** Próxima dose de cada vacina do animal — só vacinas com intervalo. */
  listBoostersByAnimal(ctx: RequestContext, animalId: UUID): Promise<VaccineBooster[]>;
  /**
   * RF-VAC-001/002/003: registra a aplicação. Na da clínica, publica
   * `vaccination.applied` na mesma transação: o MS2 dá baixa nos ml e o
   * MS6 abre a pendência. Registro externo não publica nada.
   */
  create(ctx: RequestContext, data: CreateVaccinationDto): Promise<Vaccination>;
  /**
   * Soft delete (LGPD). Se a aplicação gerou cobrança, publica
   * `vaccination.deleted` e o MS6 cancela a pendência. Estoque não volta: a
   * vacina foi de fato aplicada.
   *
   * ATENÇÃO, João — mesmo pop-up BLOQUEANTE do atendimento antes de excluir
   * (`IAppointmentService.softDelete`) quando `totalCents > 0`. Registro
   * externo (`origin: 'external'`) não precisa: não cobrou nem baixou nada.
   */
  softDelete(ctx: RequestContext, id: UUID): Promise<void>;
}

// ═══ MS4 — Scheduling (agenda, M3) ════════════════════════════════
// Proprietário, propriedade e animais são ids do MS1, guardados sem FK e sem
// consulta ao MS1 (ADR-001 §5.1) — como no MS3. A tela compõe os nomes.

/** RF-AGD-001: atendimentos, visitas, vacinações e demais atividades. */
export type ScheduleActivityType = 'appointment' | 'visit' | 'vaccination' | 'exam' | 'other';

/** Só sai de `scheduled`: para `done` (feito) ou `cancelled`. Não volta. */
export type ScheduleEventStatus = 'scheduled' | 'done' | 'cancelled';

/** Limites que o service garante (a validação da tela/Zod deve espelhar). */
export const SCHEDULE_LIMITS = {
  /** RF-AGD-004: lembretes por evento. */
  maxReminders: 3,
  /** Antecedência máxima de um lembrete: 7 dias, em minutos. */
  maxReminderMinutesBefore: 7 * 24 * 60,
  /** Maior intervalo de uma listagem (a visão mensal cabe com folga). */
  maxListDays: 62,
} as const;

/** RF-AGD-002: data, hora, tipo, propriedade, proprietário e observações. */
export interface ScheduleEvent {
  id: UUID;
  activityType: ScheduleActivityType;
  status: ScheduleEventStatus;
  startsAt: ISODateString;
  endsAt: ISODateString | null;
  /** Obrigatórios em todo tipo, menos `other` (atividade sem cliente). */
  ownerId: UUID | null;
  propertyId: UUID | null;
  animalIds: UUID[];
  notes: string | null;
  /**
   * RF-AGD-004: minutos antes de `startsAt`, em ordem crescente, sem repetição.
   * Nenhum pode cair no passado (início − antecedência ≥ agora) ao criar ou ao
   * mudar horário/lembretes — evento passado só sem lembrete.
   */
  reminderMinutesBefore: number[];
  /**
   * Preenchido quando a visita é o retorno de um atendimento (RF-ATD-010,
   * RF-AGD-006). No máximo um retorno ativo por atendimento.
   */
  sourceAppointmentId: UUID | null;
  /** Quem agendou — é quem recebe o lembrete. */
  createdBy: UUID;
  completedAt: ISODateString | null;
  cancelledAt: ISODateString | null;
  createdAt: ISODateString;
}

export interface CreateScheduleEventDto {
  activityType: ScheduleActivityType;
  startsAt: ISODateString;
  endsAt?: ISODateString | null;
  ownerId?: UUID | null;
  propertyId?: UUID | null;
  animalIds?: UUID[];
  notes?: string | null;
  reminderMinutesBefore?: number[];
}

/**
 * "Agendar visita": a tela própria e o retorno opcional ao finalizar o
 * atendimento usam a mesma operação. O tipo é sempre `visit`.
 */
export type ScheduleVisitDto = Omit<CreateScheduleEventDto, 'activityType'> & {
  sourceAppointmentId?: UUID;
};

/** Só em `scheduled`. Tipo e origem não mudam (um retorno continua retorno). */
export type UpdateScheduleEventDto = Partial<Omit<CreateScheduleEventDto, 'activityType'>>;

/** RF-AGD-001: a tela pede o mês ou a semana; o intervalo vai até `SCHEDULE_LIMITS.maxListDays`. */
export interface ListScheduleEventsParams {
  from: ISODateString;
  to: ISODateString;
  status?: ScheduleEventStatus;
}

export interface IScheduleService {
  /** Eventos com `startsAt` em [from, to), em ordem cronológica. Sem paginação: o intervalo é limitado. */
  list(ctx: RequestContext, params: ListScheduleEventsParams): Promise<ScheduleEvent[]>;
  /**
   * RF-AGD-003 / RN-011: atividades do dia de São Paulo ('AAAA-MM-DD'; padrão:
   * hoje), sem as canceladas, em ordem de horário.
   */
  listDay(ctx: RequestContext, day?: string): Promise<ScheduleEvent[]>;
  findById(ctx: RequestContext, id: UUID): Promise<ScheduleEvent | null>;
  /** Retorno ativo de um atendimento, se houver (tela do atendimento). */
  findReturn(ctx: RequestContext, appointmentId: UUID): Promise<ScheduleEvent | null>;
  create(ctx: RequestContext, data: CreateScheduleEventDto): Promise<ScheduleEvent>;
  /** CONFLICT se o atendimento já tem retorno ativo. */
  scheduleVisit(ctx: RequestContext, data: ScheduleVisitDto): Promise<ScheduleEvent>;
  update(ctx: RequestContext, id: UUID, data: UpdateScheduleEventDto): Promise<ScheduleEvent>;
  /** `scheduled → done`. Com propriedade, conta como visita a ela (geofence, Sprint 11). */
  complete(ctx: RequestContext, id: UUID): Promise<ScheduleEvent>;
  /** `scheduled → cancelled`. Libera o atendimento para um novo retorno. */
  cancel(ctx: RequestContext, id: UUID): Promise<ScheduleEvent>;
  /** Soft delete (LGPD). */
  remove(ctx: RequestContext, id: UUID): Promise<void>;
}

// ─── Geofence (MS4, Sprint 11 do M3) ──────────────────────────────
// RF-AGD-005 / RF-NOT-004 / RN-008, Plano Plus. A PWA compara a posição com
// os alvos no próprio aparelho (a posição nunca vai para o servidor) e só
// avisa o MS4 ao entrar no raio de uma propriedade. As coordenadas vêm do
// MS1 (`GET /properties`): o MS4 só conhece o id da propriedade.

/** Por que a propriedade é alvo (decisões de 12/11 e 27/11/2026). */
export type GeofenceReason =
  /** Retorno agendado e não concluído, vencido ou para os próximos 2 dias. */
  | 'return_pending'
  /** Última visita há mais de `noVisitDays`. Propriedade nunca visitada não conta. */
  | 'no_recent_visit';

/** RF-CFG-005. Sem configuração, vale `GEOFENCE_DEFAULTS`. */
export interface GeofenceSettings {
  /** Raio em metros (`GEOFENCE_LIMITS`). */
  radiusMeters: number;
  /** "Sem visita há mais de X dias" (`GEOFENCE_LIMITS`). */
  noVisitDays: number;
}

export const GEOFENCE_DEFAULTS: GeofenceSettings = { radiusMeters: 2000, noVisitDays: 90 };

/** Limites que o service garante (a validação da tela/Zod deve espelhar). */
export const GEOFENCE_LIMITS = {
  minRadiusMeters: 50,
  maxRadiusMeters: 5000,
  minNoVisitDays: 1,
  maxNoVisitDays: 3650,
  /** Retorno conta como pendência se vencido, de hoje ou dos próximos N dias (São Paulo). */
  returnLookaheadDays: 2,
} as const;

export interface GeofenceTarget {
  propertyId: UUID;
  reasons: GeofenceReason[];
  /** Retornos que contam como pendência, em ordem de data. */
  returnEventIds: UUID[];
  lastVisitAt: ISODateString | null;
}

export interface GeofenceTargets extends GeofenceSettings {
  targets: GeofenceTarget[];
}

export interface GeofenceHitResult {
  /** `true` = o aviso foi publicado agora. `false` = sem pendência, ou a propriedade já avisou hoje. */
  triggered: boolean;
  reasons: GeofenceReason[];
}

export interface IGeofenceService {
  getSettings(ctx: RequestContext): Promise<GeofenceSettings>;
  /** Campo ausente mantém o valor atual. VALIDATION_ERROR fora dos limites. */
  updateSettings(ctx: RequestContext, data: Partial<GeofenceSettings>): Promise<GeofenceSettings>;
  /** Propriedades com pendência agora, mais o raio e o X da clínica. */
  targets(ctx: RequestContext): Promise<GeofenceTargets>;
  /**
   * O aparelho entrou no raio da propriedade. O servidor confere a pendência
   * de novo e publica `geofence.triggered` no máximo uma vez por propriedade
   * por dia (São Paulo), para quem estava com o aparelho.
   */
  hit(ctx: RequestContext, propertyId: UUID): Promise<GeofenceHitResult>;
}

// ═══ MS5 — Notification (M3, Sprint 10) ═══════════════════════════
// Decisões (12/11/2026, ADR-007): todas as notificações vão para o
// veterinário (nenhuma para o proprietário); WhatsApp e e-mail ficam
// desligados até existirem as contas. O MS5 guarda e envia só TIPO e DADOS,
// sem texto: a PWA e o service worker montam a frase. Nada de dado pessoal
// (nome de cliente, de animal) na caixa de entrada nem na fila.

/** RF-NOT-001: os tipos que o veterinário recebe. */
export type NotificationType =
  | 'schedule_reminder'
  | 'exam_result_due'
  | 'vaccination_due'
  | 'stock_expiry'
  | 'stock_low'
  | 'geofence';

export type NotificationChannel = 'push' | 'whatsapp' | 'email';

/** O que a tela abre ao tocar na notificação. */
export interface NotificationTarget {
  kind: 'schedule_event' | 'exam_request' | 'vaccination' | 'product' | 'property';
  id: UUID;
}

/** Dados de cada tipo — o suficiente para a PWA montar o texto. */
export type NotificationData =
  | {
      type: 'schedule_reminder';
      activityType: ScheduleActivityType;
      startsAt: ISODateString;
      minutesBefore: number;
      propertyId: UUID | null;
    }
  | {
      type: 'exam_result_due';
      examTypeName: string;
      expectedResultAt: ISODateString;
      kind: 'day_before' | 'due_today';
    }
  | {
      type: 'vaccination_due';
      vaccineName: string;
      nextDoseAt: ISODateString;
      kind: 'week_before' | 'due_today';
      animalCount: number;
      propertyId: UUID;
    }
  | { type: 'stock_expiry'; productName: string; expiryDate: ISODateString | null }
  | { type: 'stock_low'; productName: string; quantityInStock: number | null }
  /** Chegou perto de uma propriedade com pendência (Sprint 11). */
  | { type: 'geofence'; propertyId: UUID; reasons: GeofenceReason[] };

/** Item da caixa de entrada (in-app). */
export interface Notification {
  id: UUID;
  type: NotificationType;
  data: NotificationData;
  target: NotificationTarget | null;
  readAt: ISODateString | null;
  createdAt: ISODateString;
}

/** O que o push leva ao service worker — ele monta o texto a partir disto. */
export interface PushMessage {
  notificationId: UUID;
  type: NotificationType;
  data: NotificationData;
  target: NotificationTarget | null;
}

/** RF-NOT-003: liga/desliga por tipo e canal. Sem linha = ligado. */
export interface NotificationPreference {
  type: NotificationType;
  channel: NotificationChannel;
  enabled: boolean;
}

/** O que o navegador devolve em `PushManager.subscribe()` (Web Push, VAPID). */
export interface PushSubscriptionDto {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface INotificationService {
  listInbox(ctx: RequestContext, params: PaginationParams & { unreadOnly?: boolean }): Promise<Paginated<Notification>>;
  unreadCount(ctx: RequestContext): Promise<number>;
  /** NOT_FOUND se a notificação não é do usuário. */
  markRead(ctx: RequestContext, id: UUID): Promise<void>;
  markAllRead(ctx: RequestContext): Promise<void>;
  /** Todas as combinações tipo × canal, já com o padrão (ligado) preenchido. */
  getPreferences(ctx: RequestContext): Promise<NotificationPreference[]>;
  updatePreferences(ctx: RequestContext, preferences: NotificationPreference[]): Promise<NotificationPreference[]>;
  /** Chave pública VAPID, para o `PushManager.subscribe()` da PWA. Vazia = push desligado no servidor. */
  getPushPublicKey(): string;
  /** Um aparelho por assinatura; assinar de novo o mesmo `endpoint` atualiza. */
  subscribePush(ctx: RequestContext, subscription: PushSubscriptionDto): Promise<void>;
  unsubscribePush(ctx: RequestContext, endpoint: string): Promise<void>;
}

/**
 * Destinatário de notificação, resolvido no MS1 (ADR-007). E-mail e
 * telefone só são usados pelos canais WhatsApp e e-mail.
 */
export interface NotificationRecipient {
  userId: UUID;
  email: string;
  phone: string | null;
  emailVerified: boolean;
}

/**
 * Diretório de destinatários — implementado no MS1 e exposto por rota
 * INTERNA (`/internal/...`, fora do BFF, com `requireServiceToken`). O MS5
 * consulta para saber quem avisar (ADR-007). Só usuários ativos.
 */
export interface IRecipientDirectory {
  byUser(tenantId: UUID, userId: UUID): Promise<NotificationRecipient | null>;
  /** Usuário do veterinário (os eventos do MS3 trazem o id do veterinário). */
  byVeterinarian(tenantId: UUID, veterinarianId: UUID): Promise<NotificationRecipient | null>;
  /** Administradores ativos da clínica (alerta de estoque é da clínica, não de um veterinário). */
  tenantAdmins(tenantId: UUID): Promise<NotificationRecipient[]>;
}

// ═══ MS1 — Conta: confirmação de e-mail e recuperação de senha ═════
// Auditoria 06/11/2026, M-02. O MS1 publica um evento com token de vida curta
// e o MS5 envia o e-mail (ADR-007). Com o e-mail desligado
// (EMAIL_VERIFICATION_ENABLED=false no MS1), o cadastro segue sem confirmação.

export interface IAccountService {
  /**
   * Reenvio da confirmação. Público e por e-mail: com a confirmação ligada,
   * quem não confirmou não consegue entrar para pedir. Sempre responde igual
   * (conta inexistente, já confirmada ou pedido recente não se distinguem).
   */
  requestEmailVerification(email: string): Promise<void>;
  /** Token de uso único, 24 h. VALIDATION_ERROR se inválido, usado ou vencido. */
  confirmEmail(token: string): Promise<void>;
  /** Sempre responde igual, exista a conta ou não (não revela cadastro). */
  requestPasswordReset(email: string): Promise<void>;
  /** Token de uso único, 30 min. Troca a senha e encerra as sessões de todos os aparelhos. */
  resetPassword(token: string, newPassword: string): Promise<void>;
}

/** Payload dos eventos de e-mail da conta. O token só vive na fila, por pouco tempo. */
export interface AccountEmailPayload {
  userId: UUID;
  email: string;
  token: string;
  expiresAt: ISODateString;
}

// ═══ MS6 — Reporting (fatia financeira, antecipada para o M2) ═════
//
// ATENÇÃO, João: esta seção chegou antes da hora de propósito.
//
// O MS6 inteiro (fluxo de caixa, dashboard, gráficos, configurações) é M3,
// Dez/2026 — isso não mudou. Só a **pendência financeira** foi antecipada
// para o M2, e o motivo é evitar retrabalho seu:
//
// O ADR-001 §5.3 atribui o RN-002 ("cria registro financeiro pendente") ao
// Reporting, não ao Clinical. A primeira versão do schema do MS3 tinha
// `payment_status`/`paid_at` no atendimento e um `registerPayment()` na
// `IAppointmentService` — divergia do ADR. Se isso tivesse ficado de pé até
// Dez/2026, a tela de atendimento teria sido construída contra um contrato
// que mudaria de serviço depois: trocaria endpoint, trocaria o shape da
// resposta, e os dados de pagamento precisariam de migração entre bancos.
//
// Antecipando a fatia, o contrato nasce no lugar certo e a tela é escrita
// uma vez só. Prático: o pagamento não sai da `IAppointmentService`, sai
// daqui; a situação de pagamento de um atendimento é lida do MS6, não do
// MS3 (o BFF compõe, se a tela precisar dos dois juntos).

/**
 * RN-002 / RF-CAD-015: só sai de `pending` para `received` com pagamento
 * registrado pelo usuário. `cancelled` vem da exclusão do atendimento de
 * origem — e só a partir de `pending`: pagamento recebido nunca é cancelado.
 */
export type PaymentStatus = 'pending' | 'received' | 'cancelled';

/** RN-002 cobre os três: atendimento, exame e vacinação. */
export type FinancialSourceType = 'appointment' | 'exam' | 'vaccination';

/**
 * RF-ATD-008 (pendência na aba do proprietário) + RF-REL-004 (todo item
 * registrado vai para o relatório financeiro). Criado a partir de evento do
 * broker, nunca por digitação direta.
 */
export interface FinancialRecord {
  id: UUID;
  /** Dono da pendência — a "aba do proprietário" do RF-ATD-008. */
  ownerId: UUID;
  sourceType: FinancialSourceType;
  /** Id do atendimento/exame/vacinação no MS3 — sem FK (database-per-service). */
  sourceId: UUID;
  amountCents: Cents;
  status: PaymentStatus;
  /** Quando o serviço foi prestado (não quando a pendência foi criada). */
  occurredAt: ISODateString;
  paidAt: ISODateString | null;
  cancelledAt: ISODateString | null;
  createdAt: ISODateString;
}

export interface CreateFinancialRecordDto {
  ownerId: UUID;
  sourceType: FinancialSourceType;
  sourceId: UUID;
  amountCents: Cents;
  occurredAt: ISODateString;
}

/** RF-REL-003: filtro por período (data do serviço) e por situação. */
export interface ListFinancialRecordsParams extends PaginationParams {
  status?: PaymentStatus;
  from?: ISODateString;
  to?: ISODateString;
}

export interface IFinancialService {
  list(ctx: RequestContext, params: ListFinancialRecordsParams): Promise<Paginated<FinancialRecord>>;
  /** RF-ATD-008: pendências de um proprietário. */
  listByOwner(ctx: RequestContext, ownerId: UUID, params: ListFinancialRecordsParams): Promise<Paginated<FinancialRecord>>;
  findBySource(ctx: RequestContext, sourceType: FinancialSourceType, sourceId: UUID): Promise<FinancialRecord | null>;
  /**
   * RN-002: única transição para `received`. Publica `payment.registered`
   * (ADR-001 §5.3 — o MS5 notifica o proprietário).
   */
  registerPayment(ctx: RequestContext, id: UUID): Promise<FinancialRecord>;
  /**
   * Disparado por evento do broker, idempotente — mesmo contrato do
   * `IStockService.deduct()`: redelivery não pode duplicar pendência
   * (ADR-001 §5.4).
   */
  recordPending(ctx: RequestContext, data: CreateFinancialRecordDto, idempotencyKey: UUID): Promise<void>;
  /**
   * Disparado por `appointment.deleted`, idempotente. Cancela a pendência da
   * origem se ela estiver `pending`; se já foi `received`, mantém. Funciona
   * em qualquer ordem de chegada: se a exclusão for processada antes da
   * criação da pendência (retry do broker), deixa a origem marcada como
   * cancelada e a pendência já nasce cancelada.
   */
  cancelBySource(ctx: RequestContext, data: CreateFinancialRecordDto, idempotencyKey: UUID): Promise<void>;
}

// ═══ MS6 — Reporting: saídas, fluxo de caixa e dashboard (M3, Sprint 11) ═══
// Fluxo de caixa, saídas avulsas e gráficos só no Plano Plus (ERS §2.6,
// decisão de 12/11/2026); no Básico, a listagem de pendências e recebidos.

/** RF-REL-002: categorias das saídas (proposta da pauta de 18/11/2026). */
export type ExpenseCategory =
  | 'fuel'
  | 'vehicle_maintenance'
  | 'supplies_equipment'
  | 'taxes_fees'
  | 'stock_purchase'
  | 'other';

/** Saída de caixa: avulsa (RF-REL-002) ou compra de estoque (lançada à mão). */
export interface Expense {
  id: UUID;
  /** Dia da saída, 'AAAA-MM-DD'. */
  occurredOn: string;
  category: ExpenseCategory;
  /** Obrigatória na saída avulsa; opcional na compra de estoque. */
  description: string | null;
  amountCents: Cents;
  /** Produto do MS2, só na compra de estoque (opcional, sem FK). */
  productId: UUID | null;
  createdAt: ISODateString;
}

/** Saída avulsa — a compra de estoque tem a própria operação. */
export interface CreateExpenseDto {
  occurredOn: string;
  category: Exclude<ExpenseCategory, 'stock_purchase'>;
  description: string;
  amountCents: Cents;
}

export type UpdateExpenseDto = Partial<CreateExpenseDto>;

/**
 * Compra de estoque no caixa, lançada à mão (decisão de 12/11/2026: não
 * entra sozinha). Regra mínima até a próxima reunião (pauta de 18/11, item 1).
 */
export interface StockPurchaseDto {
  occurredOn: string;
  amountCents: Cents;
  productId?: UUID;
  description?: string;
}

/** Saída é por dia: o filtro também ('AAAA-MM-DD', os dois dias incluídos). */
export interface ListExpensesParams extends PaginationParams {
  fromDay?: string;
  toDay?: string;
  category?: ExpenseCategory;
}

export interface IExpenseService {
  list(ctx: RequestContext, params: ListExpensesParams): Promise<Paginated<Expense>>;
  create(ctx: RequestContext, data: CreateExpenseDto): Promise<Expense>;
  registerStockPurchase(ctx: RequestContext, data: StockPurchaseDto): Promise<Expense>;
  update(ctx: RequestContext, id: UUID, data: UpdateExpenseDto): Promise<Expense>;
  /** Soft delete. */
  remove(ctx: RequestContext, id: UUID): Promise<void>;
}

/** Valor de um mês ('AAAA-MM', mês de São Paulo). */
export interface MonthlyCashFlow {
  month: string;
  inflowCents: Cents;
  outflowCents: Cents;
  balanceCents: Cents;
}

/**
 * RF-REL-001: entradas = pagamentos recebidos (pela data do pagamento);
 * saídas = saídas avulsas e compras de estoque (pela data da saída).
 */
export interface CashFlowSummary {
  inflowCents: Cents;
  outflowCents: Cents;
  balanceCents: Cents;
  months: MonthlyCashFlow[];
  outflowByCategory: Array<{ category: ExpenseCategory; amountCents: Cents }>;
}

export interface ICashFlowService {
  summary(ctx: RequestContext, period: ReportPeriod): Promise<CashFlowSummary>;
}

/**
 * RF-REL-005: receita mensal (pagamentos recebidos) e maiores proprietários
 * por valor recebido. A quantidade de atendimentos vem do MS3
 * (`IAppointmentService.countFinishedByMonth`); a PWA junta as duas e põe os
 * nomes dos proprietários (MS1).
 */
export interface DashboardSummary {
  monthlyRevenue: Array<{ month: string; amountCents: Cents }>;
  topOwners: Array<{ ownerId: UUID; amountCents: Cents; payments: number }>;
}

export interface IDashboardService {
  summary(ctx: RequestContext, period: ReportPeriod): Promise<DashboardSummary>;
}

// ═══ Eventos do Message Broker (ADR-001 §5.3) ═════════════════════
export const EVENTS = {
  APPOINTMENT_DONE: 'appointment.done',
  APPOINTMENT_DELETED: 'appointment.deleted',
  EXAM_COLLECTED: 'exam.collected',
  EXAM_CHARGED: 'exam.charged',
  EXAM_DELETED: 'exam.deleted',
  EXAM_RESULT_DUE: 'exam.result_due',
  VACCINATION_APPLIED: 'vaccination.applied',
  VACCINATION_DELETED: 'vaccination.deleted',
  VACCINATION_DUE: 'vaccination.due',
  ALERT_TRIGGERED: 'alert.triggered',
  PAYMENT_REGISTERED: 'payment.registered',
  SCHEDULE_REMINDER_DUE: 'schedule.reminder_due',
  GEOFENCE_TRIGGERED: 'geofence.triggered',
  AUTH_EMAIL_VERIFICATION_REQUESTED: 'auth.email_verification_requested',
  AUTH_PASSWORD_RESET_REQUESTED: 'auth.password_reset_requested',
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

/**
 * Quem consome cada evento — espelha a tabela do ADR-001 §5.3, que é a
 * fonte da verdade. Existe porque o broker (Redis/BullMQ, ADR-002) não
 * tem fan-out nativo: dois workers na MESMA fila competem por round-robin
 * em vez de receberem cópias. Então o publisher entrega uma cópia por
 * assinante, numa fila por serviço — e é esta tabela que diz quais.
 *
 * O nome é o slug do serviço (o `ms-` de `apps/ms-<slug>`), não o nome da
 * fila: `domainEventsQueueName()` monta a fila a partir dele.
 *
 * Serviço que ainda não existe continua listado de propósito: o evento
 * fica acumulado na fila dele até o serviço subir, em vez de se perder.
 */
export const EVENT_SUBSCRIBERS: Record<EventName, readonly string[]> = {
  // RN-003 (baixa de estoque) + RN-002 (pendência financeira) — dois
  // consumidores para o MESMO evento; é o caso que a fila única quebrava.
  // O scheduling registra a última visita à propriedade (geofence, RN-008).
  [EVENTS.APPOINTMENT_DONE]: ['inventory', 'reporting', 'scheduling'],
  // Não consta da tabela do §5.3 — nasceu da regra de exclusão de
  // atendimento finalizado (ADR-002, revisão 1.2). Só o reporting assina:
  // o estoque consumido não volta, o produto foi de fato usado no animal.
  [EVENTS.APPOINTMENT_DELETED]: ['reporting'],
  // Exames (ADR-002, revisão 1.3). Diferente do atendimento, baixa e
  // cobrança são eventos SEPARADOS: a coleta é opcional e a cobrança também,
  // então um pedido pode ter uma sem a outra.
  [EVENTS.EXAM_COLLECTED]: ['inventory'],
  [EVENTS.EXAM_CHARGED]: ['reporting'],
  [EVENTS.EXAM_DELETED]: ['reporting'],
  // Lembrete D-1 e no dia pra buscar o resultado. Quem entrega push e
  // notificação é o MS5 (dez/2026); até lá o evento espera na fila dele.
  [EVENTS.EXAM_RESULT_DUE]: ['notification'],
  // Vacinação (ADR-002, revisão 1.4). Aplicar = consumir e cobrar ao mesmo
  // tempo, então volta ao padrão do atendimento: um evento, dois destinos —
  // três com o scheduling (última visita à propriedade, ADR-002 rev. 1.5).
  [EVENTS.VACCINATION_APPLIED]: ['inventory', 'reporting', 'scheduling'],
  [EVENTS.VACCINATION_DELETED]: ['reporting'],
  // Re-vacinação 7 dias antes e no dia — entregue pelo MS5.
  [EVENTS.VACCINATION_DUE]: ['notification'],
  [EVENTS.ALERT_TRIGGERED]: ['notification'],
  // O MS5 consome e descarta (decisão de 12/11/2026: nada vai ao
  // proprietário, e quem registra o pagamento é o próprio veterinário).
  [EVENTS.PAYMENT_REGISTERED]: ['notification'],
  // E-mails da conta (MS1 → MS5, ADR-007). O token vai no payload; o
  // publisher do MS1 remove o job ao terminar.
  [EVENTS.AUTH_EMAIL_VERIFICATION_REQUESTED]: ['notification'],
  [EVENTS.AUTH_PASSWORD_RESET_REQUESTED]: ['notification'],
  [EVENTS.SCHEDULE_REMINDER_DUE]: ['notification'],
  [EVENTS.GEOFENCE_TRIGGERED]: ['notification'],
};

export interface DomainEvent<T = unknown> {
  name: EventName;
  tenantId: UUID;
  traceId: string;
  idempotencyKey: UUID;
  occurredAt: ISODateString;
  payload: T;
}

export interface AppointmentDonePayload {
  appointmentId: UUID;
  ownerId: UUID;
  totalCostCents: Cents;
  consumedItems: Array<{ productId: UUID; quantity: number }>;
  /**
   * Quando o atendimento foi REALIZADO — é a data da pendência financeira
   * (o relatório agrupa por ela). Não confundir com o `occurredAt` do
   * envelope, que é quando ele foi finalizado no sistema: um atendimento
   * feito dia 30 e fechado dia 2 cairia no mês errado.
   */
  performedAt: ISODateString;
  /**
   * Onde foi a visita — o MS4 guarda a última visita de cada propriedade
   * (geofence, RN-008). Eventos publicados antes deste campo não o têm.
   */
  propertyId: UUID;
}

/**
 * Exclusão de atendimento FINALIZADO (rascunho não publica nada — nunca
 * gerou cobrança). Carrega o mesmo que a pendência precisaria, pra que o MS6
 * consiga registrar a origem como cancelada mesmo que a exclusão chegue antes
 * do `appointment.done` (reprocessamento do broker fora de ordem).
 */
export interface AppointmentDeletedPayload {
  appointmentId: UUID;
  ownerId: UUID;
  totalCostCents: Cents;
  /** Quando o atendimento foi realizado — a data da pendência, não da exclusão. */
  performedAt: ISODateString;
}

/** O veterinário colheu e usou insumos: baixa no MS2 (RN-003). Coleta sem insumo não publica. */
export interface ExamCollectedPayload {
  examRequestId: UUID;
  consumedItems: Array<{ productId: UUID; quantity: number }>;
}

/** Cobrança do pedido fechada com valor > 0: o MS6 abre a pendência (RN-002). */
export interface ExamChargedPayload {
  examRequestId: UUID;
  ownerId: UUID;
  totalCostCents: Cents;
  /** Data da coleta, ou do envio ao laboratório se outra pessoa coletou — a data da pendência. */
  performedAt: ISODateString;
}

/** Pedido com cobrança fechada foi excluído: o MS6 cancela a pendência. */
export interface ExamDeletedPayload {
  examRequestId: UUID;
  ownerId: UUID;
  totalCostCents: Cents;
  performedAt: ISODateString;
}

/** Lembrete pra buscar o resultado: um dia antes e no dia da data prevista. */
export interface ExamResultDuePayload {
  examRequestId: UUID;
  ownerId: UUID;
  /** Quem deve ser lembrado. */
  veterinarianId: UUID;
  examTypeName: string;
  expectedResultAt: ISODateString;
  kind: 'day_before' | 'due_today';
}

/**
 * Vacina aplicada. O MS2 baixa `totalMl` convertido em frascos pelo
 * `mlPerUnit` do produto (RN-007); o MS6 abre a pendência se o total for
 * maior que zero (RN-002).
 */
export interface VaccinationAppliedPayload {
  vaccinationId: UUID;
  ownerId: UUID;
  productId: UUID;
  /** mlPerAnimal × nº de animais. */
  totalMl: number;
  totalCostCents: Cents;
  /** Data da aplicação — a data da pendência. */
  performedAt: ISODateString;
  /** Onde foi a visita (última visita à propriedade, MS4). */
  propertyId: UUID;
}

/** Vacinação com cobrança excluída: o MS6 cancela a pendência. */
export interface VaccinationDeletedPayload {
  vaccinationId: UUID;
  ownerId: UUID;
  totalCostCents: Cents;
  performedAt: ISODateString;
}

/**
 * Lembrete de re-vacinação: 7 dias antes e no dia da próxima dose. Só leva
 * os animais que ainda não foram re-vacinados com a mesma vacina.
 */
export interface VaccinationDuePayload {
  vaccinationId: UUID;
  ownerId: UUID;
  propertyId: UUID;
  /** Quem deve ser lembrado. */
  veterinarianId: UUID;
  vaccineName: string;
  animalIds: UUID[];
  nextDoseAt: ISODateString;
  kind: 'week_before' | 'due_today';
}

/** RN-002 — publicado pelo ms-reporting ao registrar pagamento, notifica o proprietário (ADR-001 §5.3). */
export interface PaymentRegisteredPayload {
  financialRecordId: UUID;
  ownerId: UUID;
  sourceType: FinancialSourceType;
  sourceId: UUID;
  amountCents: Cents;
  paidAt: ISODateString;
}

/**
 * RF-AGD-004: hora de lembrar um evento da agenda. Publicado pelo job do MS4
 * (a cada 5 min), entregue pelo MS5. Sem `notes`: observação livre pode ter
 * dado pessoal, e o evento fica na fila do Redis.
 */
export interface ScheduleReminderDuePayload {
  scheduleEventId: UUID;
  activityType: ScheduleActivityType;
  startsAt: ISODateString;
  minutesBefore: number;
  ownerId: UUID | null;
  propertyId: UUID | null;
  /** Quem deve ser lembrado (quem agendou). */
  recipientUserId: UUID;
}

/**
 * RF-AGD-005 / RF-NOT-004 / RN-008 (Plano Plus). O aparelho entrou no raio
 * de uma propriedade com pendência (ver `GeofenceReason`). Publicado pelo
 * MS4 no máximo uma vez por propriedade por dia; vai só para quem estava com
 * o aparelho.
 */
export interface GeofenceTriggeredPayload {
  propertyId: UUID;
  reasons: GeofenceReason[];
  returnEventIds: UUID[];
  lastVisitAt: ISODateString | null;
  recipientUserId: UUID;
}

/** RF-EST-004/005 — detectado pelo ms-inventory, entregue por um futuro ms-notification */
export interface AlertTriggeredPayload {
  productId: UUID;
  alertType: 'expiry' | 'low_stock';
  productName: string;
  expiryDate?: ISODateString;
  quantityInStock?: number;
}

// ═══ Upload de arquivos ═══════════════════════════════════════════
/**
 * Fonte única dos tipos de imagem aceitos por upload — a extensão de cada
 * um é o dado que faltava pra derivar tudo o resto (o conjunto de mime
 * types permitidos é Object.keys() disto). Usado por três lugares que
 * antes tinham cópias divergentes: upload.controller.ts (validação
 * server-side), local-storage-adapter.ts (nome do arquivo salvo) e
 * ImageUploadField.tsx (pre-check no client, puramente cosmético — quem
 * decide de verdade é sempre o server, ver image-sniff.ts).
 */
export const UPLOAD_IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export const UPLOAD_MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
