import { en } from './en';
import { ru } from './ru';
import { zhCN } from './zh-cn';
export { en, ru, zhCN };
export type TranslationDict = typeof en;
/**
 * Registers all supported translation dictionaries in Tabby's TranslateService
 */
export declare function registerTranslations(translate: any): void;
