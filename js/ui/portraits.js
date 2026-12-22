// A hero's face for the screens: head and shoulders of the real model (see heropic.js). gear = what he wears, or nothing = his own full dress.
import { heroPic } from './heropic.js';
export const portrait = (cls, extra = '', gear = null) => heroPic(cls, { view: 'bust', cls: extra, gear });
export const figure = (cls, gear = null, extra = '') => heroPic(cls, { view: 'full', cls: extra, gear });
