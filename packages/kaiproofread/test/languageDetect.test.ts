import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { detectLanguage } from '../src/languageDetect';

describe('language detection', () => {
  it('names the language of ordinary sentences', () => {
    expect(detectLanguage('We will fit the new consumer unit on Monday and test all the circuits.').language).toBe('en');
    expect(detectLanguage('Nous allons installer le nouveau tableau électrique lundi et tester tous les circuits.').language).toBe('fr');
    expect(detectLanguage('Wir werden den neuen Sicherungskasten am Montag einbauen und alle Stromkreise prüfen.').language).toBe('de');
    expect(detectLanguage('Vamos a instalar el nuevo cuadro eléctrico el lunes y probar todos los circuitos.').language).toBe('es');
    expect(detectLanguage('Installeremo il nuovo quadro elettrico lunedì e proveremo tutti i circuiti della casa.').language).toBe('it');
    expect(detectLanguage('Vamos instalar o novo quadro elétrico na segunda-feira e testar todos os circuitos da casa.').language).toBe('pt');
    expect(detectLanguage('We zullen de nieuwe meterkast op maandag installeren en alle groepen testen.').language).toBe('nl');
  });
  it('abstains when it cannot tell', () => {
    expect(detectLanguage('Invoice 1043').certainty).toBe('unclear');
    expect(detectLanguage('Consumer unit RCBO 32A').language).toBeNull();
    expect(detectLanguage('').language).toBeNull();
  });
  it('gets 1,000 published English sentences right or abstains, never naming another language', () => {
    const pud = JSON.parse(readFileSync('packages/kaiproofread/bench/data/pud.json', 'utf8')).sentences as { text: string }[];
    let english = 0, wrong = 0;
    for (const s of pud) { const g = detectLanguage(s.text); if (g.language === 'en') english += 1; else if (g.language) wrong += 1; }
    expect(wrong).toBe(0);
    expect(english).toBeGreaterThan(900);
  });
});
