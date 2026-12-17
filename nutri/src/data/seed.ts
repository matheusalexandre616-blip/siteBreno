import type {
  ActivityEvent, Anamnesis, Appointment, AppState, Assessment, EnergySettings, Meal, MealItem, Patient,
} from '../types';
import { addDays, todayISO, uid } from '../lib/format';

// Dados de demonstração. As datas são relativas ao dia em que o app é aberto
// pela primeira vez, para a agenda de "hoje" e os alertas fazerem sentido.

export const STATE_VERSION = 1;

const item = (foodId: string, quantity: number, unit = 'g', substitutes: string[] = []): MealItem => ({
  id: uid(), foodId, quantity, unit, substitutes,
});

const meal = (name: string, time: string, items: MealItem[], notes = ''): Meal => ({ id: uid(), name, time, items, notes });

function series(today: string, weights: number[], fats: number[], height: number, extra: (i: number) => Partial<Assessment> = () => ({})): Assessment[] {
  const n = weights.length;
  return weights.map((w, i) => ({
    id: uid(),
    date: addDays(today, -(n - 1 - i) * 30 - 3),
    weight: w,
    height,
    bodyFatPct: fats[i],
    ...extra(i),
  }));
}

function adherence(today: string, values: number[]) {
  return values.map((pct, i) => ({ week: addDays(today, -(values.length - 1 - i) * 7), pct }));
}

const emptyAnamnesis: Anamnesis = {
  clinical: '', lifestyle: '', sleep: '', bowel: '', eatingHabits: '', medications: '', recall24h: '',
};

const defaultEnergy: EnergySettings = {
  formula: 'mifflin', activityFactor: 1.55, goal: 'manutencao', adjustMode: 'kcal', adjustValue: 0,
  macroPct: { protein: 25, carb: 50, fat: 25 },
};

export function buildSeed(): AppState {
  const t = todayISO();

  const mariana: Patient = {
    id: 'p-mariana',
    name: 'Mariana Costa Ribeiro',
    sex: 'F',
    birthDate: '1992-05-14',
    phone: '5531999990001',
    email: 'mariana.ribeiro@email.com',
    goal: 'Emagrecimento',
    allergies: ['Intolerância à lactose'],
    allergens: ['lactose'],
    createdAt: addDays(t, -150),
    lastCheckin: addDays(t, -1),
    adherence: adherence(t, [72, 78, 81, 76, 84, 88, 85, 90]),
    assessments: series(t, [84.6, 82.9, 81.1, 79.6, 78.4], [36.1, 35.0, 34.1, 33.2, 32.5], 165, (i) => ({
      protocol: 'pollock7',
      circumferences: { cintura: [92, 90, 88.5, 86.5, 85][i], quadril: [112, 111, 109.5, 108, 107][i], braco: [33, 32.5, 32, 31.5, 31][i] },
    })),
    energy: {
      formula: 'mifflin', activityFactor: 1.375, goal: 'deficit', adjustMode: 'kcal', adjustValue: 500,
      macroPct: { protein: 35, carb: 40, fat: 25 },
    },
    plan: {
      title: 'Plano alimentar · Fase 3 (déficit moderado)',
      startDate: addDays(t, -3),
      generalNotes: 'Use temperos naturais (alho, cebola, ervas) e evite molhos prontos. Mastigue devagar e faça as refeições sem telas.',
      meals: [
        meal('Café da manhã', '07:00', [
          item('ovo-cozido', 2, 'unidade'),
          item('pao-forma-integral', 2, 'fatia', ['tapioca', 'cuscuz']),
          item('mamao-papaya', 1, 'fatia-media', ['morango', 'melancia']),
          item('cafe', 1, 'xicara'),
        ], 'Ovos mexidos com fio de água, sem óleo. Café sem açúcar ou com adoçante de stevia.'),
        meal('Lanche da manhã', '10:00', [
          item('morango', 1, 'xicara', ['abacaxi', 'maca-fuji']),
          item('castanha-para', 3, 'unidade', ['castanha-caju']),
        ]),
        meal('Almoço', '12:30', [
          item('alface', 1, 'prato-de-sobremesa'),
          item('tomate', 1, 'unidade-media'),
          item('arroz-integral', 3, 'colher-de-sopa-cheia', ['batata-doce', 'mandioca']),
          item('feijao-carioca', 1, 'concha-media', ['lentilha', 'feijao-preto']),
          item('frango-grelhado', 110, 'g', ['patinho', 'merluza']),
          item('brocolis', 1, 'xicara', ['abobrinha']),
          item('azeite', 1, 'colher-de-sopa'),
        ], 'Monte o prato começando pela salada. Prefira o frango grelhado ou assado.'),
        meal('Lanche da tarde', '16:00', [
          item('whey-isolado', 1, 'scoop'),
          item('banana-prata', 1, 'unidade-media', ['maca-fuji', 'mamao-papaya']),
          item('aveia', 1, 'colher-de-sopa'),
        ], 'Whey isolado é praticamente livre de lactose. Bata com água e gelo.'),
        meal('Jantar', '19:30', [
          item('merluza', 1, 'file-medio', ['frango-grelhado', 'ovo-cozido']),
          item('batata-doce', 120, 'g', ['mandioca', 'arroz-integral']),
          item('abobrinha', 3, 'colher-de-sopa', ['brocolis']),
          item('cenoura', 2, 'colher-de-sopa-ralada'),
          item('azeite', 1, 'colher-de-cha'),
        ]),
        meal('Ceia', '22:00', [
          item('leite-zero-lactose', 1, 'copo-americano'),
          item('chia', 1, 'colher-de-sopa'),
        ], 'Se não sentir fome, pode pular a ceia.'),
      ],
    },
    supplements: [
      { id: uid(), substance: 'Vitamina D3', dose: 2000, unit: 'UI', schedule: '1x ao dia, no almoço', duration: '90 dias', notes: 'Tomar junto da refeição com gordura.' },
      { id: uid(), substance: 'Ômega-3 (EPA+DHA)', dose: 1, unit: 'g', schedule: '1 cápsula no jantar', duration: 'Contínuo', notes: '' },
    ],
    exams: [],
    anamnesis: {
      ...emptyAnamnesis,
      clinical: 'Hipotireoidismo subclínico em acompanhamento. Sem cirurgias.',
      lifestyle: 'Trabalho administrativo, caminhada 3x/semana (40 min).',
      sleep: '6 h por noite, acorda cansada.',
      bristol: 3,
      bowel: 'Evacua 1x ao dia, sem esforço.',
      eatingHabits: 'Belisca à tarde; maior fome à noite.',
      medications: 'Levotiroxina 25 mcg em jejum.',
    },
  };

  const rafael: Patient = {
    id: 'p-rafael',
    name: 'Rafael Almeida Souza',
    sex: 'M',
    birthDate: '1999-03-02',
    phone: '5531999990002',
    email: 'rafael.souza@email.com',
    goal: 'Hipertrofia',
    allergies: ['Alergia a amendoim'],
    allergens: ['amendoim'],
    createdAt: addDays(t, -140),
    lastCheckin: addDays(t, -2),
    adherence: adherence(t, [88, 92, 90, 85, 93, 95, 91, 94]),
    assessments: series(t, [72.0, 73.1, 74.4, 75.3, 76.2], [13.2, 13.6, 14.0, 14.4, 14.8], 180, (i) => ({
      protocol: 'pollock3',
      circumferences: { cintura: [78, 78.5, 79, 79.5, 80][i], braco: [34, 34.8, 35.5, 36.2, 36.8][i], coxa: [55, 56, 56.8, 57.5, 58.3][i] },
    })),
    energy: {
      formula: 'katch', activityFactor: 1.725, goal: 'superavit', adjustMode: 'kcal', adjustValue: 350,
      macroPct: { protein: 25, carb: 50, fat: 25 },
    },
    plan: {
      title: 'Plano alimentar · Hipertrofia (superávit controlado)',
      startDate: addDays(t, -10),
      generalNotes: 'Treino às 17h. Distribua a proteína ao longo do dia e não pule o pré-treino.',
      meals: [
        meal('Café da manhã', '07:00', [
          item('ovo-cozido', 3, 'unidade'),
          item('pao-frances', 2, 'unidade', ['tapioca', 'cuscuz']),
          item('mucarela', 2, 'fatia', ['queijo-minas']),
          item('banana-prata', 2, 'unidade-media', ['mamao-papaya']),
          item('leite-integral', 1, 'copo-americano'),
        ]),
        meal('Lanche da manhã', '10:00', [
          item('iogurte-natural', 1, 'pote'),
          item('aveia', 2, 'colher-de-sopa'),
          item('mel', 1, 'colher-de-sopa'),
          item('castanha-caju', 10, 'unidade', ['castanha-para']),
        ]),
        meal('Almoço', '12:30', [
          item('alface', 1, 'prato-de-sobremesa'),
          item('tomate', 1, 'unidade-media'),
          item('arroz-branco', 8, 'colher-de-sopa-cheia', ['mandioca', 'cuscuz']),
          item('feijao-carioca', 1, 'concha-media', ['feijao-preto', 'lentilha']),
          item('patinho', 120, 'g', ['frango-grelhado', 'lombo-suino']),
          item('azeite', 1, 'colher-de-sopa'),
        ]),
        meal('Pré-treino', '16:00', [
          item('tapioca', 6, 'colher-de-sopa', ['pao-frances', 'batata-doce']),
          item('frango-grelhado', 2, 'colher-de-sopa-desfiado'),
          item('banana-prata', 2, 'unidade-media'),
        ], 'Faça esta refeição de 60 a 90 minutos antes do treino.'),
        meal('Jantar', '19:30', [
          item('arroz-branco', 10, 'colher-de-sopa-cheia', ['batata-doce', 'mandioca']),
          item('feijao-preto', 1, 'concha-media'),
          item('frango-grelhado', 120, 'g', ['salmao', 'patinho']),
          item('brocolis', 1, 'xicara'),
          item('azeite', 1, 'colher-de-sopa'),
        ]),
        meal('Ceia', '22:30', [
          item('leite-integral', 1, 'copo-americano'),
          item('whey', 1, 'scoop', ['whey-isolado']),
          item('aveia', 2, 'colher-de-sopa'),
        ]),
      ],
    },
    supplements: [
      { id: uid(), substance: 'Creatina monoidratada', dose: 5, unit: 'g', schedule: '1x ao dia, qualquer horário', duration: 'Contínuo', notes: 'Diluir em água ou no shake.' },
      { id: uid(), substance: 'Cafeína anidra', dose: 200, unit: 'mg', schedule: '30 min antes do treino', duration: 'Dias de treino', notes: 'Evitar após as 18h.' },
    ],
    exams: [],
    anamnesis: {
      ...emptyAnamnesis,
      clinical: 'Sem doenças diagnosticadas.',
      lifestyle: 'Musculação 5x/semana (17h), futebol aos sábados.',
      sleep: '7h30 por noite, sono reparador.',
      bristol: 4,
      bowel: 'Regular.',
      eatingHabits: 'Dificuldade em bater as calorias nos fins de semana.',
      medications: 'Nenhum.',
    },
  };

  const light = (
    id: string, name: string, sex: 'F' | 'M', birthDate: string, goal: string, allergies: string[],
    allergens: Patient['allergens'], created: number, checkin: number, w: number[], f: number[], h: number, adh: number[],
  ): Patient => ({
    id, name, sex, birthDate, goal, allergies, allergens,
    phone: '', email: '',
    createdAt: addDays(t, -created),
    lastCheckin: addDays(t, -checkin),
    adherence: adherence(t, adh),
    assessments: series(t, w, f, h),
    energy: { ...defaultEnergy },
    plan: { title: 'Plano alimentar', startDate: t, meals: [], generalNotes: '' },
    supplements: [],
    exams: [],
    anamnesis: { ...emptyAnamnesis },
  });

  const patients: Patient[] = [
    mariana,
    rafael,
    light('p-juliana', 'Juliana Prado', 'F', '1988-09-21', 'Saúde intestinal', ['Doença celíaca (glúten)'], ['gluten'], 95, 9, [63.5, 62.8], [27.5, 27.0], 162, [70, 66, 61, 58]),
    light('p-carlos', 'Carlos Menezes', 'M', '1975-01-30', 'Controle glicêmico', [], [], 60, 12, [94.0, 92.6, 91.8], [29.0, 28.2, 27.9], 176, [80, 74, 69, 64]),
    light('p-beatriz', 'Beatriz Lima', 'F', '2001-07-08', 'Performance na corrida', ['Alergia a ovo'], ['ovo'], 6, 3, [56.2], [21.0], 168, [100]),
    light('p-pedro', 'Pedro Henrique Santos', 'M', '1990-11-11', 'Recomposição corporal', [], [], 12, 15, [88.3], [24.5], 183, [60]),
  ];

  const appt = (patientId: string, date: string, time: string, kind: Appointment['kind'], status: Appointment['status']): Appointment => ({
    id: uid(), patientId, date, time, kind, status,
  });

  const appointments: Appointment[] = [
    appt('p-carlos', t, '08:00', 'Retorno', 'concluido'),
    appt('p-mariana', t, '09:30', 'Retorno', 'confirmado'),
    appt('p-rafael', t, '11:00', 'Avaliação física', 'confirmado'),
    appt('p-beatriz', t, '14:00', 'Primeira consulta', 'agendado'),
    appt('p-pedro', t, '15:30', 'Online', 'confirmado'),
    appt('p-juliana', t, '17:00', 'Retorno', 'agendado'),
    appt('p-mariana', addDays(t, 14), '09:30', 'Retorno', 'agendado'),
    appt('p-rafael', addDays(t, 21), '11:00', 'Retorno', 'agendado'),
  ];

  const ago = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
  const act = (patientId: string, minutes: number, kind: ActivityEvent['kind'], text: string): ActivityEvent => ({
    id: uid(), patientId, at: ago(minutes), kind, text,
  });

  const activity: ActivityEvent[] = [
    act('p-mariana', 25, 'refeicao', 'registrou o café da manhã com foto'),
    act('p-rafael', 70, 'agua', 'bateu a meta de água de ontem (3,0 L)'),
    act('p-beatriz', 140, 'mensagem', 'enviou uma dúvida sobre o pré-treino'),
    act('p-mariana', 60 * 20, 'checkin', 'concluiu o check-in semanal (adesão 90%)'),
    act('p-rafael', 60 * 26, 'peso', 'registrou peso de 76,2 kg'),
    act('p-carlos', 60 * 30, 'refeicao', 'registrou o almoço'),
    act('p-rafael', 60 * 46, 'checkin', 'concluiu o check-in semanal (adesão 94%)'),
  ];

  return {
    version: STATE_VERSION,
    professional: { name: 'Breno Freitas', council: 'CRN-9 27422', phone: '5531971694311' },
    patients,
    customFoods: [],
    appointments,
    activity,
    ui: { sidebarCollapsed: false },
  };
}
