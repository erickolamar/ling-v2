/**
 * Moteur du bouton Pulse (bnk Pulse V1.1) : il propose une valeur, gère le mode (saisie ou modification), le signe et le pas.
 * L'application hôte gère la saisie en cours (tampon réversible), l'enregistrement et les droits.
 *  - Saisie : un clic ajoute la valeur affichée au tampon ; un appui long efface le tampon, puis restaure la valeur initiale, puis met à zéro.
 *  - Modification : un balayage active le mode (←/→ signe, ↑ pas ×10, ↓ pas ÷10) ; un clic applique le pas signé ; l'insigne ramène en saisie.
 */
export type PulseOptions = {
  initial: number;
  min: number;
  max: number;
  minStep: number;
  maxStep: number;
  /** Autorise le signe négatif (←). */
  signed: boolean;
  onCommit: (value: number) => void;
  getEntered: () => number;
  onClearEntered: () => void;
};
export type PulseGesture = 'up' | 'down' | 'left' | 'right';

export class Pulse {
  value: number;
  edit = false;
  sign: 1 | -1 = 1;
  step: number;
  o: PulseOptions;
  constructor(o: Partial<PulseOptions> = {}) {
    this.o = { initial: 1, min: 0, max: 1000000, minStep: 1, maxStep: 100000, signed: true, onCommit: () => undefined, getEntered: () => 0, onClearEntered: () => undefined, ...o };
    this.value = this.o.initial;
    this.step = this.o.minStep;
  }
  finish() { this.edit = false; this.sign = 1; this.step = this.o.minStep; }
  gesture(g: PulseGesture) {
    this.edit = true;
    if (g === 'left' && this.o.signed) this.sign = -1;
    if (g === 'right') this.sign = 1;
    if (g === 'up') this.step = Math.min(this.o.maxStep, this.step * 10);
    if (g === 'down') this.step = Math.max(this.o.minStep, this.step / 10);
  }
  longPress() {
    if (this.edit) { this.tap(); return; }
    if (this.o.getEntered() !== 0) this.o.onClearEntered();
    else if (this.value !== this.o.initial) this.value = this.o.initial;
    else this.value = 0;
  }
  tap() {
    if (this.edit) this.value = Math.max(this.o.min, Math.min(this.o.max, this.value + this.sign * this.step));
    else this.o.onCommit(this.value);
  }
}
