/**
 * Brain break quizzes: big English words, quick maths and world history.
 * A round is 5 questions picked at random; the answer choices are shuffled every time.
 */

export type QuizId = 'words' | 'maths' | 'history';
export const QUIZ_IDS: QuizId[] = ['words', 'maths', 'history'];
export const ROUND_SIZE = 5;

export type Question = {
  /** Shown big at the top, e.g. the word or the sum. */
  prompt: string;
  /** Options in display order (already shuffled). */
  options: string[];
  /** Index into options of the right answer. */
  answer: number;
};

/** Fisher–Yates: a fresh random order every call. */
export function shuffle<T>(list: readonly T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Right answer first in the source data; this shuffles and remembers where it went. */
function make(prompt: string, right: string, wrong: string[]): Question {
  const options = shuffle([right, ...wrong]);
  return { prompt, options, answer: options.indexOf(right) };
}

// [word, right meaning, wrong, wrong]
const WORDS: [string, string, string, string][] = [
  ['Ubiquitous', 'Found everywhere', 'Very rare', 'Very old'],
  ['Ephemeral', 'Lasting a very short time', 'Lasting forever', 'Very heavy'],
  ['Benevolent', 'Kind and generous', 'Cruel and selfish', 'Easily scared'],
  ['Gregarious', 'Enjoys being with other people', 'Prefers to be alone', 'Always angry'],
  ['Meticulous', 'Very careful about small details', 'Careless and messy', 'Very fast'],
  ['Candid', 'Honest and direct', 'Sweet and sugary', 'Secretive'],
  ['Resilient', 'Recovers quickly from hard times', 'Gives up easily', 'Very tall'],
  ['Pragmatic', 'Practical and realistic', 'Dreamy and unrealistic', 'Very loud'],
  ['Ambiguous', 'Can be understood in more than one way', 'Perfectly clear', 'Very large'],
  ['Diligent', 'Hardworking and careful', 'Lazy', 'Forgetful'],
  ['Eloquent', 'Speaks clearly and persuasively', 'Cannot speak', 'Speaks too quietly'],
  ['Frugal', 'Careful not to waste money', 'Spends a lot', 'Very hungry'],
  ['Vigilant', 'Watchful and alert to danger', 'Sleepy', 'Very brave'],
  ['Clandestine', 'Done in secret', 'Done in public', 'Done by accident'],
  ['Altruistic', 'Caring about others more than yourself', 'Only caring about yourself', 'Very clever'],
  ['Lethargic', 'Tired and lacking energy', 'Full of energy', 'Very angry'],
  ['Ostentatious', 'Showy, made to impress', 'Plain and simple', 'Shy and quiet'],
  ['Tenacious', 'Does not give up', 'Gives up quickly', 'Very gentle'],
  ['Ominous', 'Suggesting something bad will happen', 'Bringing good luck', 'Very funny'],
  ['Prudent', 'Wise and careful about the future', 'Reckless', 'Very proud'],
  ['Superfluous', 'More than is needed', 'Not enough', 'Very strong'],
  ['Verbose', 'Using too many words', 'Using few words', 'Unable to read'],
  ['Zealous', 'Very passionate about a cause', 'Uninterested', 'Jealous of others'],
  ['Mitigate', 'Make something less severe', 'Make something worse', 'Move to another place'],
  ['Ameliorate', 'Make something better', 'Destroy completely', 'Measure carefully'],
  ['Cacophony', 'A harsh mix of loud sounds', 'A beautiful song', 'Complete silence'],
  ['Serendipity', 'Finding good things by chance', 'Very bad luck', 'Careful planning'],
  ['Inevitable', 'Certain to happen', 'Impossible', 'Easy to avoid'],
  ['Obsolete', 'Out of date, no longer used', 'Brand new', 'Very popular'],
  ['Precarious', 'Dangerously unsteady', 'Very safe', 'Very expensive'],
  ['Reticent', 'Not revealing thoughts easily', 'Talks all the time', 'Very rich'],
  ['Sagacious', 'Wise, with good judgement', 'Foolish', 'Very hungry'],
  ['Impeccable', 'Without any fault', 'Full of mistakes', 'Cannot be eaten'],
  ['Nefarious', 'Wicked or criminal', 'Saintly', 'Very famous'],
  ['Conundrum', 'A confusing, difficult problem', 'A musical drum', 'An easy answer'],
  ['Intrepid', 'Fearless and adventurous', 'Timid', 'Very sleepy'],
  ['Furtive', 'Sneaky, trying not to be noticed', 'Open and obvious', 'Very fertile'],
  ['Perfunctory', 'Done quickly without care', 'Done with great care', 'Done perfectly'],
  ['Quintessential', 'The perfect example of something', 'One of five', 'A poor copy'],
  ['Juxtapose', 'Place side by side to compare', 'Throw away', 'Join together forever'],
  ['Magnanimous', 'Generous and forgiving', 'Very large', 'Holding a grudge'],
  ['Cognizant', 'Aware of something', 'Unaware', 'Asleep'],
  ['Exacerbate', 'Make a problem worse', 'Solve a problem', 'Explain a problem'],
  ['Pernicious', 'Harmful in a quiet, gradual way', 'Helpful', 'Very loud'],
  ['Unscrupulous', 'Without moral principles', 'Very honest', 'Very tidy'],
];

// [question, right answer, wrong, wrong]
const HISTORY: [string, string, string, string][] = [
  ['In which year did World War II end?', '1945', '1939', '1918'],
  ['In which year did World War II begin?', '1939', '1945', '1914'],
  ['Who was the first person to walk on the Moon?', 'Neil Armstrong', 'Yuri Gagarin', 'Buzz Lightyear'],
  ['In which year did humans first land on the Moon?', '1969', '1959', '1979'],
  ['Which ancient wonder of the world is still standing?', 'Great Pyramid of Giza', 'Colossus of Rhodes', 'Hanging Gardens of Babylon'],
  ["Who became South Africa's first democratically elected president in 1994?", 'Nelson Mandela', 'Desmond Tutu', 'Thabo Mbeki'],
  ['In which year did Nigeria gain independence?', '1960', '1957', '1970'],
  ['In which year did the Berlin Wall fall?', '1989', '1961', '1991'],
  ['Who wrote "Romeo and Juliet" and "Hamlet"?', 'William Shakespeare', 'Charles Dickens', 'Jane Austen'],
  ['Which civilisation built Machu Picchu in Peru?', 'The Inca', 'The Aztecs', 'The Romans'],
  ['Who was the first woman to win a Nobel Prize?', 'Marie Curie', 'Mother Teresa', 'Florence Nightingale'],
  ['The Great Wall was built to protect which country?', 'China', 'Japan', 'India'],
  ['Which ship sank on its first voyage in 1912?', 'Titanic', 'Mayflower', 'Lusitania'],
  ["Who led India's non-violent movement for independence?", 'Mahatma Gandhi', 'Jawaharlal Nehru', 'Indira Gandhi'],
  ['In which year was the United Nations founded?', '1945', '1919', '1960'],
  ['Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Pablo Picasso', 'Vincent van Gogh'],
  ['Mansa Musa, one of the richest people in history, ruled which empire?', 'The Mali Empire', 'The Roman Empire', 'The Ottoman Empire'],
  ['Who was the first person to travel into space, in 1961?', 'Yuri Gagarin', 'Neil Armstrong', 'John Glenn'],
  ['The Rosetta Stone helped experts read which writing?', 'Egyptian hieroglyphs', 'Chinese characters', 'Mayan glyphs'],
  ['Which country gave the Statue of Liberty to the United States?', 'France', 'Britain', 'Spain'],
  ['In which city was US President John F. Kennedy assassinated in 1963?', 'Dallas', 'New York', 'Washington, D.C.'],
  ['Who was granted the first patent for the telephone, in 1876?', 'Alexander Graham Bell', 'Thomas Edison', 'Nikola Tesla'],
  ['In which country did the Renaissance begin?', 'Italy', 'England', 'Germany'],
  ['Which African country was never colonised, apart from a brief Italian occupation (1936–41)?', 'Ethiopia', 'Ghana', 'Kenya'],
  ["Who was Britain's first female prime minister?", 'Margaret Thatcher', 'Theresa May', 'Queen Victoria'],
  ['Where did the ancient Olympic Games begin?', 'Greece', 'Italy', 'Egypt'],
  ['Who was the first president of the United States?', 'George Washington', 'Abraham Lincoln', 'Thomas Jefferson'],
  ['Apartheid was a system of racial segregation in which country?', 'South Africa', 'Zimbabwe', 'Namibia'],
  ['Whose expedition was the first to sail all the way around the world (1519–1522)?', 'Ferdinand Magellan', 'Christopher Columbus', 'Vasco da Gama'],
  ['Who discovered penicillin in 1928?', 'Alexander Fleming', 'Louis Pasteur', 'Isaac Newton'],
  ['In which country did the Industrial Revolution begin?', 'Britain', 'France', 'United States'],
  ['Wangari Maathai, the first African woman to win the Nobel Peace Prize, was from which country?', 'Kenya', 'Nigeria', 'Ghana'],
  ['What was the capital of the Byzantine Empire?', 'Constantinople', 'Rome', 'Athens'],
  ['Which empire built the Colosseum?', 'The Roman Empire', 'The Greek Empire', 'The Persian Empire'],
  ['Who was the first emperor of a unified China?', 'Qin Shi Huang', 'Genghis Khan', 'Kublai Khan'],
  ['In which year did Christopher Columbus first reach the Americas?', '1492', '1066', '1607'],
  ['Which country was the first in the world to give women the vote, in 1893?', 'New Zealand', 'United States', 'France'],
  ['Who led the Mongol Empire to become the largest land empire in history?', 'Genghis Khan', 'Alexander the Great', 'Julius Caesar'],
  ['Ghana was the first sub-Saharan African colony to win independence. In which year?', '1957', '1960', '1966'],
  ["Simón Bolívar helped free much of which continent from Spanish rule?", 'South America', 'Africa', 'Asia'],
];

function rand(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** Two wrong answers close to the right one, all different and not negative. */
function nearMisses(right: number, spread: number[]): number[] {
  const out = new Set<number>();
  for (const d of shuffle(spread)) {
    const v = right + d;
    if (v >= 0 && v !== right) out.add(v);
    if (out.size === 2) break;
  }
  let k = 1;
  while (out.size < 2) {
    const v = right + k++;
    if (v !== right) out.add(v);
  }
  return [...out];
}

/** A fresh maths question each time: never the same set twice. */
function mathsQuestion(kind: number): Question {
  switch (kind) {
    case 0: {
      const a = rand(24, 499), b = rand(17, 499);
      const r = a + b;
      return make(`${a} + ${b} = ?`, String(r), nearMisses(r, [-10, 10, -1, 1, -100, 100]).map(String));
    }
    case 1: {
      const a = rand(120, 900), b = rand(15, a - 20);
      const r = a - b;
      return make(`${a} − ${b} = ?`, String(r), nearMisses(r, [-10, 10, -1, 1, 2, -2]).map(String));
    }
    case 2: {
      const a = rand(6, 19), b = rand(4, 15);
      const r = a * b;
      return make(`${a} × ${b} = ?`, String(r), nearMisses(r, [-a, a, -b, b, 10, -10]).map(String));
    }
    case 3: {
      const b = rand(3, 12), r = rand(4, 25);
      return make(`${b * r} ÷ ${b} = ?`, String(r), nearMisses(r, [-1, 1, -2, 2, 3]).map(String));
    }
    case 4: {
      const p = [10, 20, 25, 50, 75, 5][rand(0, 5)];
      const base = [40, 60, 80, 120, 200, 240, 300, 400, 500, 800][rand(0, 9)];
      const r = (p * base) / 100;
      return make(`${p}% of ${base} = ?`, String(r), nearMisses(r, [-5, 5, -10, 10, r, -Math.floor(r / 2)]).map(String));
    }
    default: {
      // Order of operations: multiplication comes before addition.
      const a = rand(2, 20), b = rand(2, 9), c = rand(2, 9);
      const r = a + b * c;
      const wrongOrder = (a + b) * c;
      return make(`${a} + ${b} × ${c} = ?`, String(r), [wrongOrder !== r ? wrongOrder : r + 2, r + (rand(0, 1) ? 1 : -1)].map(String));
    }
  }
}

/** Five new questions for a quiz: random picks, shuffled choices. */
export function newRound(id: QuizId): Question[] {
  if (id === 'maths') return shuffle([0, 1, 2, 3, 4, 5]).slice(0, ROUND_SIZE).map(mathsQuestion);
  const bank = id === 'words' ? WORDS : HISTORY;
  return shuffle(bank)
    .slice(0, ROUND_SIZE)
    .map(([prompt, right, ...wrong]) => make(prompt, right, wrong));
}
