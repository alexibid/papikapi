import { createHash } from 'node:crypto';
import { Page, expect } from '@playwright/test';
import { PAPIKAPI_I18N_CONFIG } from '../../src/app/i18n.config';
import { CURRENT_CONSENT_POLICY_VERSION } from '../../src/app/domain/models/gdpr-consent';
import type { StoredPinRecord } from '../../src/app/domain/models/parent-lock';
import {
  CLAUSE_JOINER,
  PENDING_SENTENCE,
  POOLS,
} from '../../src/app/domain/data/pt/seed-sentences';

const PT = PAPIKAPI_I18N_CONFIG.translations['pt'];

const EN_TABLE = PAPIKAPI_I18N_CONFIG.translations['en'];

export const t = (key: string): string => PT[key];

export const EN = (key: string): string => EN_TABLE[key];

export const UNREAD_SENTENCE = PENDING_SENTENCE;

export const sentenceFor = (domain: string, index = 0): string =>
  POOLS.find((pool) => pool.domain === domain)?.sentences[index] ?? '';

export const bothDomains = (first: string, second: string): string =>
  `${sentenceFor(first)}${CLAUSE_JOINER}${sentenceFor(second)}`;

declare global {
  interface Window {
    papikapiDev?: {
      seed(startedAt?: number): Promise<void>;
      reset(): Promise<void>;
      addPoints(amount: number, figureId: string): void;
    };
  }
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const DEMO_SEED_AT = 1_700_000_000_000;
export const DEMO_SPAN_DAYS = 56;

const SEED_ENDS_AT = DEMO_SEED_AT + DEMO_SPAN_DAYS * DAY;

export const JUST_AFTER_SEED = SEED_ENDS_AT + HOUR;

export const COMPOSER = 'ibid-textarea textarea';
export const SAVE = '.papikapi-diary__actions button';
export const ENTRY = '.papikapi-log__entry';
export const ENTRY_TEXT = '.papikapi-log__text';
export const ENTRY_DOMAINS = '.papikapi-log__domains';
export const READING = '.papikapi-reading';
export const READING_HIT = '.papikapi-reading__hit';
export const CONFIRM = '.papikapi-reading__actions .a-button--primary';
export const DISMISS = '.papikapi-reading__actions .a-button--outlined';
export const CHIP = '.a-chip';
export const HERO_DOMAIN = '.papikapi-stage__domain';
export const HERO_FOLDS = '.papikapi-stage__folds';
export const TRAY_SLOT = '.papikapi-tray__slot';
export const FACET = '.m-origami__facet';
export const STAGE = '.papikapi-child__stage';
export const STAGE_CANVAS = '.o-assembly-stage__canvas';
export const STAGE_MODE = '.o-assembly-stage__mode';
export const STAGE_MODE_ON = '.o-assembly-stage__mode--on';
export const PROFILE = '.papikapi-profile';
export const CHILD_GATE = '.papikapi-child__gate';
export const GATE_KEY = '.papikapi-gate__key';
export const SHELF = '.papikapi-child__shelf';
export const TROPHY = 'papikapi-trophy';
export const TROPHY_CARD = '.m-trophy';
export const TROPHY_CHOSEN = '.m-trophy--chosen';
export const TROPHY_PLUS = '.m-trophy__action-btn--plus';
export const TROPHY_MINUS = '.m-trophy__action-btn--minus';
export const CREDIT_BAR = '.papikapi-child__credit-bar';
export const CREDIT_PIP = '.papikapi-child__credit-pip';

export const SEEDED_ENTRIES = 59;

const TEST_PIN = '1234';
const TEST_PIN_SALT = 'e2e-salt';

const TEST_PIN_RECORD: StoredPinRecord = {
  hash: createHash('sha256').update(`${TEST_PIN_SALT}:${TEST_PIN}`).digest('hex'),
  salt: TEST_PIN_SALT,
  googleIdentity: 'parent@e2e.test',
};

const STORED_ADULT_STATE: Record<string, string> = {
  'papikapi.parent_lock.pin': JSON.stringify(TEST_PIN_RECORD),
  'papikapi.gdpr_consent': JSON.stringify({
    accepted: true,
    policyVersion: CURRENT_CONSENT_POLICY_VERSION,
    timestampIso: '2023-11-14T00:00:00.000Z',
  }),
};

const ADULT_PATHS = ['/pais', '/diario', '/creditos'];

export async function freezeClock(page: Page, at: number): Promise<void> {
  await page.clock.setFixedTime(new Date(at));
}

const STUDIO_SERVICES = [
  'https://ibid-assets.web.app/**',
  'http://localhost:4500/**',
  'http://localhost:4502/**',
];

async function keepStudioServicesOffline(page: Page): Promise<void> {
  for (const service of STUDIO_SERVICES) await page.route(service, (route) => route.abort());
  await page.route('**/figures/**', (route) => route.fulfill({ status: 404 }));
}

async function storeAdultState(page: Page): Promise<void> {
  await page.addInitScript((state) => {
    for (const [key, value] of Object.entries(state)) {
      if (!localStorage.getItem(key)) localStorage.setItem(key, value);
    }
  }, STORED_ADULT_STATE);
}

export async function enterPin(page: Page): Promise<void> {
  for (const digit of TEST_PIN) {
    await page.locator(GATE_KEY).filter({ hasText: digit }).click();
  }
}

async function passGate(page: Page, path: string): Promise<void> {
  await expect(page).toHaveURL(/\/adultos\?returnUrl=/, { timeout: 30_000 });
  await enterPin(page);
  await expect(page).toHaveURL(new RegExp(`${path}$`), { timeout: 20_000 });
}

export async function visit(page: Page, path: string): Promise<void> {
  await page.goto(path, { waitUntil: 'commit' });
  if (ADULT_PATHS.includes(path)) await passGate(page, path);
}

export async function reload(page: Page, path: string): Promise<void> {
  await page.reload({ waitUntil: 'commit' });
  if (ADULT_PATHS.includes(path)) await passGate(page, path);
}

async function waitForBridge(page: Page, path: string): Promise<void> {
  await keepStudioServicesOffline(page);
  await storeAdultState(page);
  await page.goto(path, { waitUntil: 'commit' });
  await page.waitForFunction(() => typeof window.papikapiDev?.seed === 'function', undefined, {
    timeout: 30_000,
  });
}

export async function openEmpty(page: Page, path = '/'): Promise<void> {
  await waitForBridge(page, path);
  await page.evaluate(() => window.papikapiDev?.reset());
  if (ADULT_PATHS.includes(path)) await passGate(page, path);
}

export async function openSeeded(page: Page, path = '/'): Promise<void> {
  await waitForBridge(page, '/diario');
  await passGate(page, '/diario');
  await expect(page.locator(ENTRY)).toHaveCount(SEEDED_ENTRIES, { timeout: 60_000 });
  if (path !== '/diario') await visit(page, path);
}

export async function write(page: Page, text: string): Promise<void> {
  const before = await page.locator(ENTRY).count();
  await page.locator(COMPOSER).fill(text);
  await page.locator(SAVE).click();
  await expect(page.locator(ENTRY)).toHaveCount(before + 1, { timeout: 20_000 });
  await expect(page.locator(READING)).toBeVisible({ timeout: 20_000 });
}

export async function placeOnShelf(page: Page, figureId: string): Promise<void> {
  await page.waitForFunction(() => typeof window.papikapiDev?.addPoints === 'function');
  await page.evaluate((id) => window.papikapiDev?.addPoints(1, id), figureId);
}
