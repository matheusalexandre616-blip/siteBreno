import type { Allergen, Food, FoodGroup, HouseholdMeasure } from '../types';

// Valores por 100 g, aproximados da TACO (4ª ed., NEPA/Unicamp). Itens marcados
// "Rótulo" não constam na TACO e usam a média de rótulos comerciais.

type Row = [
  id: string,
  name: string,
  group: FoodGroup,
  kcal: number,
  protein: number,
  carb: number,
  fat: number,
  fiber: number,
  measures: [string, number][],
  allergens?: Allergen[],
  source?: 'TACO' | 'Rótulo',
];

const CER: FoodGroup = 'Cereais e tubérculos';
const LEG: FoodGroup = 'Leguminosas';
const CAR: FoodGroup = 'Carnes, ovos e peixes';
const LEI: FoodGroup = 'Leites e derivados';
const FRU: FoodGroup = 'Frutas';
const HOR: FoodGroup = 'Hortaliças';
const GOR: FoodGroup = 'Óleos, gorduras e oleaginosas';
const SUP: FoodGroup = 'Suplementos';
const ACU: FoodGroup = 'Açúcares e bebidas';

const rows: Row[] = [
  ['arroz-branco', 'Arroz branco, cozido', CER, 128, 2.5, 28.1, 0.2, 1.6, [['colher de sopa cheia', 25], ['escumadeira', 60], ['colher de servir', 45]]],
  ['arroz-integral', 'Arroz integral, cozido', CER, 124, 2.6, 25.8, 1.0, 2.7, [['colher de sopa cheia', 25], ['escumadeira', 60], ['colher de servir', 45]]],
  ['batata-doce', 'Batata-doce, cozida', CER, 77, 0.6, 18.4, 0.1, 2.2, [['fatia média', 40], ['unidade média', 150]]],
  ['batata-inglesa', 'Batata inglesa, cozida', CER, 52, 1.2, 11.9, 0, 1.3, [['unidade média', 130], ['colher de sopa', 30]]],
  ['mandioca', 'Mandioca, cozida', CER, 125, 0.6, 30.1, 0.3, 1.6, [['pedaço médio', 70]]],
  ['pao-frances', 'Pão francês', CER, 300, 8.0, 58.6, 3.1, 2.3, [['unidade', 50]], ['gluten']],
  ['pao-forma-integral', 'Pão de forma integral', CER, 253, 9.4, 49.9, 3.7, 6.9, [['fatia', 25]], ['gluten']],
  ['aveia', 'Aveia em flocos', CER, 394, 13.9, 66.6, 8.5, 9.1, [['colher de sopa', 15], ['colher de sobremesa', 8]], ['gluten']],
  ['cuscuz', 'Cuscuz de milho, cozido', CER, 113, 2.2, 25.3, 0.7, 2.1, [['fatia média', 80], ['colher de sopa', 30]]],
  ['tapioca', 'Tapioca, goma hidratada', CER, 240, 0.2, 59.5, 0.1, 0.4, [['colher de sopa', 20]], [], 'Rótulo'],
  ['pao-de-queijo', 'Pão de queijo, assado', CER, 363, 5.1, 34.2, 24.6, 0.6, [['unidade média', 20]], ['lactose', 'leite', 'ovo']],

  ['feijao-carioca', 'Feijão carioca, cozido', LEG, 76, 4.8, 13.6, 0.5, 8.5, [['concha média', 86], ['colher de sopa', 17]]],
  ['feijao-preto', 'Feijão preto, cozido', LEG, 77, 4.5, 14.0, 0.5, 8.4, [['concha média', 86], ['colher de sopa', 17]]],
  ['lentilha', 'Lentilha, cozida', LEG, 93, 6.3, 16.3, 0.5, 7.9, [['concha média', 90], ['colher de sopa', 18]]],

  ['frango-grelhado', 'Peito de frango, sem pele, grelhado', CAR, 159, 32.0, 0, 2.5, 0, [['filé médio', 100], ['colher de sopa (desfiado)', 25]]],
  ['patinho', 'Carne bovina, patinho, grelhado', CAR, 219, 35.9, 0, 7.3, 0, [['bife médio', 100]]],
  ['acem-moido', 'Carne bovina, acém moído, cozido', CAR, 212, 26.7, 0, 10.9, 0, [['colher de sopa', 25]]],
  ['lombo-suino', 'Lombo suíno, assado', CAR, 210, 35.7, 0, 6.4, 0, [['fatia média', 80]]],
  ['merluza', 'Merluza, filé assado', CAR, 122, 26.6, 0, 0.9, 0, [['filé médio', 120]], ['peixe']],
  ['salmao', 'Salmão, sem pele, grelhado', CAR, 229, 23.9, 0, 14.0, 0, [['posta média', 120]], ['peixe']],
  ['atum', 'Atum, conserva em óleo (drenado)', CAR, 166, 26.2, 0, 6.0, 0, [['lata drenada', 120], ['colher de sopa', 20]], ['peixe']],
  ['ovo-cozido', 'Ovo de galinha, inteiro, cozido', CAR, 146, 13.3, 0.6, 9.5, 0, [['unidade', 50]], ['ovo']],
  ['clara-cozida', 'Clara de ovo, cozida', CAR, 59, 13.4, 0, 0.1, 0, [['unidade', 30]], ['ovo']],

  ['leite-desnatado', 'Leite de vaca, desnatado, UHT', LEI, 35, 3.4, 4.9, 0.2, 0, [['copo americano', 190], ['xícara', 240]], ['lactose', 'leite']],
  ['leite-integral', 'Leite de vaca, integral', LEI, 61, 3.2, 4.5, 3.3, 0, [['copo americano', 190], ['xícara', 240]], ['lactose', 'leite']],
  ['leite-zero-lactose', 'Leite semidesnatado, zero lactose', LEI, 42, 3.1, 4.8, 1.0, 0, [['copo americano', 190], ['xícara', 240]], ['leite'], 'Rótulo'],
  ['iogurte-natural', 'Iogurte natural, integral', LEI, 51, 4.1, 1.9, 3.0, 0, [['pote', 170]], ['lactose', 'leite']],
  ['queijo-minas', 'Queijo minas frescal', LEI, 264, 17.4, 3.2, 20.2, 0, [['fatia média', 30]], ['lactose', 'leite']],
  ['ricota', 'Queijo ricota', LEI, 140, 12.6, 3.8, 8.1, 0, [['fatia média', 30], ['colher de sopa', 25]], ['lactose', 'leite']],
  ['mucarela', 'Queijo muçarela', LEI, 330, 22.6, 3.0, 25.2, 0, [['fatia', 15]], ['lactose', 'leite']],

  ['banana-prata', 'Banana prata', FRU, 98, 1.3, 26.0, 0.1, 2.0, [['unidade média', 55]]],
  ['maca-fuji', 'Maçã fuji', FRU, 56, 0.3, 15.2, 0, 1.3, [['unidade média', 130]]],
  ['mamao-papaya', 'Mamão papaya', FRU, 40, 0.5, 10.4, 0.1, 1.0, [['meia unidade', 150], ['fatia média', 100]]],
  ['morango', 'Morango', FRU, 30, 0.9, 6.8, 0.3, 1.7, [['unidade', 12], ['xícara', 145]]],
  ['laranja-pera', 'Laranja pera', FRU, 37, 1.0, 8.9, 0.1, 0.8, [['unidade média', 140]]],
  ['melancia', 'Melancia', FRU, 33, 0.9, 8.1, 0, 0.1, [['fatia média', 200]]],
  ['abacaxi', 'Abacaxi', FRU, 48, 0.9, 12.3, 0.1, 1.0, [['fatia média', 75]]],
  ['abacate', 'Abacate', FRU, 96, 1.2, 6.0, 8.4, 6.3, [['colher de sopa', 30]]],

  ['brocolis', 'Brócolis, cozido', HOR, 25, 2.1, 4.4, 0.5, 3.4, [['ramo médio', 20], ['xícara', 90]]],
  ['alface', 'Alface crespa, crua', HOR, 11, 1.3, 1.7, 0.2, 1.8, [['folha média', 10], ['prato de sobremesa', 40]]],
  ['tomate', 'Tomate, cru', HOR, 15, 1.1, 3.1, 0.2, 1.2, [['fatia', 15], ['unidade média', 100]]],
  ['cenoura', 'Cenoura, crua', HOR, 34, 1.3, 7.7, 0.2, 3.2, [['colher de sopa (ralada)', 12], ['unidade média', 80]]],
  ['abobrinha', 'Abobrinha italiana, cozida', HOR, 15, 1.1, 3.0, 0.2, 1.6, [['colher de sopa', 30]]],
  ['couve', 'Couve manteiga, refogada', HOR, 90, 1.7, 8.7, 6.6, 5.7, [['colher de sopa', 20]]],
  ['beterraba', 'Beterraba, cozida', HOR, 32, 1.3, 7.2, 0.1, 1.9, [['colher de sopa', 25]]],
  ['pepino', 'Pepino, cru', HOR, 10, 0.9, 2.0, 0, 1.1, [['fatia', 10]]],

  ['azeite', 'Azeite de oliva, extravirgem', GOR, 884, 0, 0, 100, 0, [['colher de sopa', 8], ['colher de chá', 2]]],
  ['manteiga', 'Manteiga, com sal', GOR, 726, 0.4, 0.1, 82.4, 0, [['ponta de faca', 5], ['colher de chá', 4]], ['lactose', 'leite']],
  ['amendoim', 'Amendoim, torrado', GOR, 606, 22.5, 18.7, 54.0, 7.8, [['colher de sopa', 17]], ['amendoim']],
  ['pasta-amendoim', 'Pasta de amendoim, integral', GOR, 589, 25.0, 20.0, 50.0, 8.0, [['colher de sopa', 15]], ['amendoim'], 'Rótulo'],
  ['castanha-para', 'Castanha-do-pará, crua', GOR, 643, 14.5, 15.1, 63.5, 7.9, [['unidade', 4]], ['castanhas']],
  ['castanha-caju', 'Castanha de caju, torrada', GOR, 570, 18.5, 29.1, 46.3, 3.7, [['unidade', 2.5]], ['castanhas']],
  ['chia', 'Semente de chia', GOR, 486, 16.5, 42.1, 30.7, 34.4, [['colher de sopa', 12]], [], 'Rótulo'],

  ['whey', 'Whey protein concentrado', SUP, 400, 80.0, 8.0, 6.0, 0, [['scoop', 30]], ['lactose', 'leite'], 'Rótulo'],
  ['whey-isolado', 'Whey protein isolado', SUP, 370, 88.0, 3.0, 1.0, 0, [['scoop', 30]], ['leite'], 'Rótulo'],

  ['mel', 'Mel de abelha', ACU, 309, 0, 84.0, 0, 0, [['colher de sopa', 15], ['colher de chá', 7]]],
  ['cafe', 'Café, infusão sem açúcar', ACU, 9, 0.7, 1.5, 0.1, 0, [['xícara de café', 50], ['xícara', 200]]],
];

const slug = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const BASE_FOODS: Food[] = rows.map(([id, name, group, kcal, protein, carb, fat, fiber, measures, allergens = [], source = 'TACO']) => ({
  id,
  name,
  group,
  source,
  kcal,
  protein,
  carb,
  fat,
  fiber,
  allergens,
  measures: measures.map(([label, grams]): HouseholdMeasure => ({ id: slug(label), label, grams })),
}));

export const FOOD_GROUPS: FoodGroup[] = [CER, LEG, CAR, LEI, FRU, HOR, GOR, SUP, ACU];

export const ALLERGEN_LABEL: Record<Allergen, string> = {
  lactose: 'Lactose',
  leite: 'Proteína do leite',
  gluten: 'Glúten',
  ovo: 'Ovo',
  amendoim: 'Amendoim',
  castanhas: 'Castanhas',
  peixe: 'Peixe',
};
