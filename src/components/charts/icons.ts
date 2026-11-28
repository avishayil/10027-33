/** One icon per domain concept (Phosphor), so the same idea always looks the same across the app. */
import {
  Bank,
  Buildings,
  CalendarCheck,
  ChartLine,
  Coins,
  CraneTower,
  Gauge,
  Hammer,
  HandCoins,
  Handshake,
  House,
  HourglassMedium,
  Info,
  Key,
  ListChecks,
  MapTrifold,
  Percent,
  PiggyBank,
  Question,
  Receipt,
  Scales,
  SealCheck,
  ShieldCheck,
  Signature,
  Stamp,
  Target,
  Wallet,
  Warning,
  type Icon,
} from '@phosphor-icons/react';
import type { Goal } from '../../domain/types';
import type { DealFamily } from '../../optimizer/families';
import type { MilestoneId } from '../../optimizer/milestones';
import type { RiskFactorId } from '../../optimizer/explain';
import type { FlowKind, PocketId } from '../../optimizer/visuals';

export const GOAL_ICONS: Record<Goal, Icon> = {
  balanced: Scales,
  maximize_apartments: House,
  passive_income: Key,
  immediate_cash: Coins,
  minimize_risk: ShieldCheck,
};

export const FAMILY_ICONS: Record<DealFamily, Icon> = {
  combination_only: Buildings,
  combination_paid: HandCoins,
  cash: Coins,
  revenue_share: Percent,
};

export const MILESTONE_ICONS: Record<MilestoneId, Icon> = {
  signing: Signature,
  approval_permit: Stamp,
  approval: Stamp,
  permit: SealCheck,
  construction: CraneTower,
  delivery: Key,
  after: CalendarCheck,
};

export const FLOW_ICONS: Record<FlowKind, Icon> = {
  rights: MapTrifold,
  bought: HandCoins,
  combination: Buildings,
  sold: Coins,
  built: Hammer,
  revenue_share: Percent,
  held: MapTrifold,
  payment: Wallet,
  result: Key,
};

export const POCKET_ICONS: Record<PocketId, Icon> = {
  capital_gains: Receipt,
  services_vat: Receipt,
  construction: Hammer,
  purchase_tax: Receipt,
  tax_loan: Bank,
};

export const RISK_ICONS: Record<RiskFactorId, Icon> = {
  mortgage: Bank,
  approval: Stamp,
  scenario: ChartLine,
  developer: Handshake,
};

export const EVIDENCE_ICONS = { official: SealCheck, reported: Info, assumption: Question, unverified: Warning, status: HourglassMedium } as const;

export { Bank, Buildings, Coins, Gauge, House, Key, ListChecks, PiggyBank, Target, Wallet, Warning, Question, Info, Handshake, MapTrifold };
