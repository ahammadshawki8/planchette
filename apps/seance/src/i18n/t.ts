import { en } from './en.js';

export type I18nKey = keyof typeof en;

export function t(key: I18nKey): string {
  return en[key];
}
