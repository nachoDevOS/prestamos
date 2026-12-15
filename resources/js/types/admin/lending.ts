/**
 * TIPOS DE PRÉSTAMOS, EMPEÑOS, CAJA Y COBRANZA. Los montos llegan como texto con 2 decimales ("1234.50"): usar lib/money.ts.
 */
import { type BadgeTone } from '@/components/admin/common/tone-badge';

/** Opción de una lista { id, name } (enums y catálogos). */
export interface Option {
    id: number | string;
    name: string;
}

/** Filtros de las listas que viajan en la URL. */
export interface ListFilters {
    search?: string;
    status?: string;
    route?: string;
    product?: string;
    category?: string;
    origin?: string;
    user?: string;
    per_page?: string;
}

/** Caja abierta del usuario (o null si no tiene). */
/** balance: saldo de la caja, solo donde la pantalla lo necesita (ej. Nuevo empeño) */
export type OpenCashRegister = { code: string; number: string; balance?: string } | null;

interface InventoryProduct {
    origin: 'pawn' | 'manual';
    origin_label: string;
    origin_tone: BadgeTone;
    code: string;
    number: string;
    name: string;
    description: string | null;
    category: string | null;
    photo: string | null;
    sale_price: string;
}

export interface InventoryRow extends InventoryProduct {
    pawn_category: number | null;
    pawn_number: string | null;
    pawn_code: string | null;
    cost: string;
    sale_code: string | null;
    sold_at: string | null;
    created_at: string;
    status: 'available' | 'sold';
    status_label: string;
    margin: string;
}

export interface SaleProduct extends InventoryProduct {
    quantity: number;
}

export interface SaleRow {
    code: string;
    number: string;
    sold_at: string;
    buyer_name: string | null;
    item_count: number;
    item_names: string[];
    method: string;
    total: string;
    seller: string | null;
}

/** Cliente resumido. */
export interface CustomerBrief {
    code: string;
    full_name: string;
    document: string;
    photo?: string | null;
    photo_thumb: string | null;
    full_phone?: string | null;
}

/** Punto del cliente en el mapa (domicilio, negocio…). */
export interface MapPoint {
    type: string;
    label: string;
    address: string | null;
    reference: string | null;
    visit_hours: string | null;
    lat: number;
    lng: number;
}

/* ───────────── Préstamos ───────────── */

export interface LoanRow {
    code: string;
    number: string;
    customer: CustomerBrief | null;
    product: string | null;
    route: { id: number; name: string; color: string } | null;
    frequency: string;
    frequency_label: string;
    installments_count: number;
    installments_label: string;
    principal: string;
    total_amount: string;
    paid_amount: string;
    balance: string;
    progress: number;
    status: string;
    status_label: string;
    status_tone: BadgeTone;
    overdue_count: number | null;
    days_late: number;
    disbursed_at: string | null;
    created_at: string;
}

export interface LoanDetail extends LoanRow {
    collection_days_label: string;
    interest_rate: string;
    /** Fecha elegida en la solicitud: desde ella se cuentan las cuotas (null en préstamos anteriores) */
    loan_date: string | null;
    interest_amount: string;
    installment_amount: string;
    late_fee_paid: string;
    grace_days: number;
    late_fee_value: string;
    late_fee_type: LateFeeType;
    notes: string | null;
    rejection_reason: string | null;
    cancel_reason: string | null;
    approved_at: string | null;
    paid_at: string | null;
    cancelled_at: string | null;
    first_due_date: string | null;
    last_due_date: string | null;
    guarantor: { code: string; full_name: string; document: string } | null;
    previous_loan: { code: string; number: string } | null;
    collector: string | null;
    registered_by: string | null;
    approved_by: string | null;
    disbursed_by: string | null;
    customer: CustomerBrief & { address: string | null; phone: string | null; phone_country_code: string | null };
}

export interface LoanSummary {
    balance: string;
    late_fee_pending: string;
    outstanding: string;
    overdue_installments: number;
    overdue_amount: string;
    days_late: number;
    due_today: string;
    next_due_date: string | null;
    progress: number;
}

export interface Installment {
    number: number;
    due_date: string;
    amount: string;
    paid_amount: string;
    late_fee: string;
    late_fee_paid: string;
    paid_at: string | null;
}

export interface LoanPaymentRow {
    code: string;
    number: string;
    amount: string;
    applied_installments: string;
    applied_late_fees: string;
    method: string;
    method_label: string;
    channel: 'office' | 'field' | 'renewal';
    paid_at: string;
    collector: string | null;
    distance_meters: number | null;
    latitude: string | null;
    longitude: string | null;
    settled: boolean;
    voided_at: string | null;
    void_reason: string | null;
    notes: string | null;
}

export interface VisitRow {
    result: string;
    result_label: string;
    result_tone: BadgeTone;
    promise_date: string | null;
    promise_amount: string | null;
    notes: string | null;
    photo: string | null;
    distance_meters: number | null;
    visited_at: string;
    collector: string | null;
}

export interface LoanProductOption {
    id: number;
    name: string;
    description: string | null;
    interest_rate: string;
    min_amount: string;
    max_amount: string | null;
    default_term_days: number;
    collection_weekdays: number[];
    skip_holidays: boolean;
    late_fee_value: string;
    grace_days: number;
    late_fee_type: LateFeeType;
}

export interface Quote {
    interest: string;
    total: string;
    installment: string;
    schedule: { number: number; due_date: string; amount: string }[];
}

/* ───────────── Empeños ───────────── */

export interface PawnRow {
    code: string;
    number: string | null;
    draft_version: number;
    customer: CustomerBrief | null;
    items_summary: string;
    categories: string[];
    principal: string;
    principal_balance: string;
    appraised_total: string;
    due_date: string | null;
    status: string;
    status_label: string;
    status_tone: BadgeTone;
    interest_due: string;
    months_due: number;
    days_overdue: number;
    is_expired: boolean;
    days_to_due: number | null;
}

export interface PawnStatement {
    payment_month_limit: number;
    months_due: number;
    monthly_interest: string;
    interest_due: string;
    redemption_months: number;
    redemption_amount: string;
    is_expired: boolean;
    days_overdue: number;
    forfeitable_on: string | null;
}

export interface PawnCategoryOption {
    id: number;
    name: string;
    kind: 'jewelry' | 'silver' | 'electronics' | 'vehicle' | 'other';
    kind_label: string;
    monthly_interest_rate: string;
    loan_to_value: string;
    grace_days: number;
    features: string[] | null;
}

/* ───────────── Recibos ───────────── */

export interface Receipt {
    title: string;
    number: string;
    date: string;
    voided: boolean;
    customer: string;
    document: string | null;
    lines: { label: string; value: string }[];
    total: string;
    cashier: string | null;
}

/** Datos de la empresa (Configuración). */
export interface CompanySettings {
    company_name: string;
    company_branch?: string | null;
    company_phone: string | null;
    company_address: string | null;
    receipt_footer: string | null;
    gold_prices: Record<string, string | number | null>;
    silver_prices: Record<string, string | number | null>;
    geofence_meters: number | string;
}

/* ───────────── Caja ───────────── */

/** Fila de la lista de cajas (CashRegisterController::row). */
export interface CashRegisterRow {
    code: string;
    number: string;
    user: string | null;
    status: 'open' | 'closed';
    status_label: string;
    opening_amount: string;
    balance: string;
    difference: string | null;
    opened_at: string;
    closed_at: string | null;
}

/** Foto o PDF adjunto a un préstamo (LoanController@show). El archivo se abre por admin.loans.attachments.show. */
export interface LoanAttachmentRow {
    code: string;
    original_name: string;
    mime_type: string;
    size: number;
    is_image: boolean;
    created_at: string;
    registered_by: string | null;
}

/** Cómo se cobra la mora (App\\Enums\\LateFeeType). */
export type LateFeeType = 'fixed' | 'percent' | 'none';
